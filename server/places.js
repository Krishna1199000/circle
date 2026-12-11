/**
 * Clubs, food, play and party venues around you, from Google Places API (New).
 *   GOOGLE_PLACES_KEY   Google Cloud key with "Places API (New)" enabled (billing on; there's a monthly free tier)
 *
 * Nightlife and food spots are also saved into the `venues` table (same as the sync-venues edge function),
 * so check-ins, venue mode and the Home scene work on real places. Photos are proxied, so the key never
 * reaches the app.
 */
const { cached, HOUR } = require('./cache');

const API = 'https://places.googleapis.com/v1';
const configured = () => !!process.env.GOOGLE_PLACES_KEY;

// Nearby/Text Search field mask. 'editorialSummary' is deliberately left out: Google bills the
// *whole* search call at its priciest requested field's tier, and editorialSummary is "Enterprise +
// Atmosphere" ($40/1k) while everything else here is plain "Enterprise" ($35/1k) — and list cards
// never show it (only the detail screen's `about` does, via DETAIL_FIELDS below). That's a free
// ~12% cut on every search call.
const LIST_FIELDS = [
  'id',
  'displayName',
  'location',
  'primaryType',
  'primaryTypeDisplayName',
  'types',
  'formattedAddress',
  'shortFormattedAddress',
  'addressComponents',
  'rating',
  'userRatingCount',
  'priceLevel',
  'currentOpeningHours.openNow',
  'regularOpeningHours.weekdayDescriptions',
  'photos',
  'googleMapsUri',
];
// Place Details already needs reviews/liveMusic/goodForGroups (all "Enterprise + Atmosphere"), so
// editorialSummary riding along here costs nothing extra — the call is at that tier regardless.
const DETAIL_FIELDS = [...LIST_FIELDS, 'editorialSummary', 'websiteUri', 'nationalPhoneNumber', 'internationalPhoneNumber', 'reservable', 'reviews', 'liveMusic', 'goodForGroups'];

async function google(pathname, { method = 'GET', fields, body } = {}) {
  const res = await fetch(`${API}${pathname}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': process.env.GOOGLE_PLACES_KEY,
      ...(fields ? { 'X-Goog-FieldMask': fields } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`places: ${json.error?.message ?? res.status}`);
  return json;
}

const listMask = LIST_FIELDS.map((f) => `places.${f}`).join(',');

const nearby = (lat, lng, includedTypes, radius = 8000) =>
  google('/places:searchNearby', {
    method: 'POST',
    fields: listMask,
    body: { includedTypes, maxResultCount: 20, rankPreference: 'POPULARITY', locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } } },
  }).then((r) => r.places ?? []);

const text = (lat, lng, textQuery, radius = 15000) =>
  google('/places:searchText', {
    method: 'POST',
    fields: listMask,
    body: { textQuery, pageSize: 20, locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius } } },
  }).then((r) => r.places ?? []);

// What each Explore section asks Google for
const KINDS = {
  // keep: what the place mainly is (a hotel with a bar isn't a bar)
  clubs: { kind: 'club', load: (lat, lng) => nearby(lat, lng, ['night_club', 'bar']), keep: /night_club|bar|pub|lounge|brewery|club/ },
  dining: { kind: 'restaurant', load: (lat, lng) => nearby(lat, lng, ['restaurant', 'cafe']), keep: /restaurant|cafe|coffee|bakery|food|diner|bistro|dessert|bar_and_grill/ },
  outdoor: {
    kind: 'outdoor',
    load: async (lat, lng) => (await Promise.all(['pickleball court', 'box cricket turf', 'go karting', 'bowling alley'].map((q) => text(lat, lng, q)))).flat(),
  },
  celebrations: {
    kind: 'celebration',
    load: async (lat, lng) => (await Promise.all(['party venue', 'rooftop party venue', 'yacht party'].map((q) => text(lat, lng, q)))).flat(),
  },
};

// Venue categories the database knows (check-ins / venue mode), and their geofence radius
const DB_CATEGORY = { night_club: 'club', bar: 'bar', pub: 'bar', restaurant: 'restaurant', cafe: 'cafe', coffee_shop: 'cafe' };
const DB_RADIUS = { club: 60, bar: 40, restaurant: 35, cafe: 25 };

const PRICE = { PRICE_LEVEL_FREE: 'Free', PRICE_LEVEL_INEXPENSIVE: '₹', PRICE_LEVEL_MODERATE: '₹₹', PRICE_LEVEL_EXPENSIVE: '₹₹₹', PRICE_LEVEL_VERY_EXPENSIVE: '₹₹₹₹' };

const SLOTS = {
  club: ['9:00 PM', '10:00 PM', '11:00 PM', '12:00 AM'],
  restaurant: ['12:30 PM', '1:30 PM', '7:30 PM', '8:00 PM', '8:30 PM', '9:00 PM', '9:30 PM'],
  outdoor: ['6:00 AM', '7:00 AM', '8:00 AM', '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM', '9:00 PM', '10:00 PM'],
  celebration: [],
};

function km(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

const component = (p, type) => p.addressComponents?.find((c) => c.types?.includes(type))?.longText ?? '';

function today(weekdayDescriptions) {
  if (!weekdayDescriptions?.length) return '';
  // Google lists Monday first
  const i = (new Date().getDay() + 6) % 7;
  return (weekdayDescriptions[i] ?? '').replace(/^[^:]+:\s*/, '');
}

function toVenue(p, kind, origin, me) {
  const point = p.location ? { lat: p.location.latitude, lng: p.location.longitude } : null;
  const photo = (name, w = 800) => `${origin}/api/places/photo?name=${encodeURIComponent(name)}&w=${w}`;
  const area = component(p, 'sublocality_level_1') || component(p, 'sublocality') || component(p, 'neighborhood') || (p.shortFormattedAddress ?? '').split(',').slice(-2, -1)[0]?.trim() || '';
  const type = p.primaryTypeDisplayName?.text ?? null;
  return {
    id: `g-${p.id}`,
    place_id: p.id,
    venue_id: null,
    kind,
    name: p.displayName?.text ?? 'Unnamed place',
    area,
    city: component(p, 'locality'),
    address: p.formattedAddress ?? '',
    image: p.photos?.[0] ? photo(p.photos[0].name) : '',
    gallery: (p.photos ?? []).slice(1, 8).map((ph) => photo(ph.name, 1200)),
    distance_km: point && me ? km(me, point) : null,
    point,
    rating: p.rating ?? 0,
    rating_count: p.userRatingCount ?? 0,
    tags: [type, PRICE[p.priceLevel]].filter(Boolean),
    price_label: PRICE[p.priceLevel] ?? '',
    hours: today(p.regularOpeningHours?.weekdayDescriptions) || (p.currentOpeningHours ? '' : 'Hours not listed'),
    week_hours: p.regularOpeningHours?.weekdayDescriptions ?? [],
    open_now: p.currentOpeningHours?.openNow ?? false,
    about: p.editorialSummary?.text ?? '',
    maps_url: p.googleMapsUri ?? null,
    website: p.websiteUri ?? null,
    phone: p.internationalPhoneNumber ?? p.nationalPhoneNumber ?? null,
    reservable: p.reservable ?? null,
    reviews: (p.reviews ?? []).slice(0, 5).map((r) => ({
      author: r.authorAttribution?.displayName ?? 'Google user',
      photo: r.authorAttribution?.photoUri ?? null,
      rating: r.rating ?? null,
      text: r.text?.text ?? r.originalText?.text ?? '',
      when: r.relativePublishTimeDescription ?? '',
    })),
    db_category: [p.primaryType, ...(p.types ?? [])].map((t) => DB_CATEGORY[t]).find(Boolean) ?? null,
    // Nothing invented: no discounts, crowd, verdict or packages for places that aren't on Circle
    discount: null,
    discount_pct: 0,
    verdict: null,
    tonight: null,
    crowd: null,
    vibe: [],
    packages: [],
    slots: SLOTS[kind] ?? [],
    sport: kind === 'outdoor' ? type : null,
    min_spend: null,
    entry: null,
  };
}

/** Upserts nightlife/food places into `venues` and fills in their database ids. */
async function saveVenues(venues) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const rows = venues
    .filter((v) => v.db_category && v.point)
    .map((v) => ({
      place_provider_id: `google:${v.place_id}`,
      name: v.name,
      category: v.db_category,
      geog: `SRID=4326;POINT(${v.point.lng} ${v.point.lat})`,
      radius_m: DB_RADIUS[v.db_category],
      city: v.city || null,
      address: v.address || null,
      updated_at: new Date().toISOString(),
    }));
  if (!url || !key || rows.length === 0) return venues;
  try {
    const res = await fetch(`${url}/rest/v1/venues?on_conflict=place_provider_id&select=id,place_provider_id`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    const ids = new Map((await res.json()).map((r) => [r.place_provider_id, r.id]));
    return venues.map((v) => ({ ...v, venue_id: ids.get(`google:${v.place_id}`) ?? null }));
  } catch (err) {
    console.warn('[places] could not save venues:', err.message);
    return venues;
  }
}

// Everyone in the same square shares one cached answer, and the search is run from the square's
// centre, so the bill grows with how much of a city is covered, not with how many people use the
// app. Clubs and food search 8 km around, so a ~5.5 km square (0.05°) loses nothing; the specialty
// sections (4 + 3 text searches per load) cover a whole metro area at ~22 km (0.2°).
// A ~1 km grid meant ~25x more squares, each re-billing up to 9 searches a week.
const GRID = { clubs: 0.05, dining: 0.05, outdoor: 0.2, celebrations: 0.2, search: 0.05 };
const snap = (n, step) => Math.round(Number(n) / step) * step;
const square = (lat, lng, step) => ({ lat: snap(lat, step), lng: snap(lng, step), key: `${snap(lat, step).toFixed(2)},${snap(lng, step).toFixed(2)}` });

// Place data (rating, hours, price, photos) barely moves day to day, so cache it for a week, not a
// day: same answer for far longer, ~7x fewer billed Google calls for the same coverage. The cache
// is stale-while-revalidate (server/cache.js), so nobody waits on Google when this expires — a
// background refresh fills it in while the old answer still renders instantly.
const PLACE_TTL = 7 * 24 * HOUR;

// Without your location: the same sections, searched by city
const CITY_QUERY = { clubs: 'best night clubs and bars in', dining: 'best restaurants and cafes in', outdoor: 'pickleball box cricket go karting in', celebrations: 'party venues in' };

const cityText = (q) =>
  google('/places:searchText', { method: 'POST', fields: listMask, body: { textQuery: q, pageSize: 20, regionCode: 'IN' } }).then((r) => r.places ?? []);

/** One Explore section: near you (sorted by rating, distance shown), or in your city when location is off. */
async function list(section, lat, lng, origin, city) {
  const def = KINDS[section];
  if (!def) return null;
  const hasFix = Number.isFinite(lat) && Number.isFinite(lng);
  if (!hasFix && !city) return [];
  const sq = hasFix ? square(lat, lng, GRID[section]) : null;
  const raw = sq
    ? await cached(`places:${section}:g${GRID[section]}:${sq.key}`, PLACE_TTL, () => def.load(sq.lat, sq.lng))
    : await cached(`places:${section}:city:${city.toLowerCase()}`, PLACE_TTL, () => cityText(`${CITY_QUERY[section]} ${city}`));
  const seen = new Set();
  const unique = raw
    .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)))
    .filter((p) => !def.keep || !p.primaryType || def.keep.test(p.primaryType));
  const me = hasFix ? { lat, lng } : null;
  // Places without photos still show (the app draws a placeholder)
  const venues = unique.map((p) => toVenue(p, def.kind, origin, me));
  const saved = await saveVenues(venues);
  return saved.sort((a, b) => b.rating * Math.log10(10 + b.rating_count) - a.rating * Math.log10(10 + a.rating_count)).slice(0, 20);
}

async function detail(placeId, lat, lng, origin) {
  const p = await cached(`places:detail:${placeId}`, PLACE_TTL, () => google(`/places/${encodeURIComponent(placeId)}`, { fields: DETAIL_FIELDS.join(',') }));
  const type = [p.primaryType, ...(p.types ?? [])];
  const kind = type.includes('night_club') || type.includes('bar') ? 'club' : type.some((t) => /restaurant|cafe|coffee|bakery|food/.test(t ?? '')) ? 'restaurant' : 'outdoor';
  const [v] = await saveVenues([toVenue(p, kind, origin, Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null)]);
  return v;
}

async function search(q, lat, lng, origin) {
  const sq = square(lat, lng, GRID.search);
  const raw = await cached(`places:q:${q.toLowerCase().trim()}:g${GRID.search}:${sq.key}`, PLACE_TTL, () => text(sq.lat, sq.lng, q, 20000));
  const me = { lat, lng };
  return raw.map((p) => {
    const t = [p.primaryType, ...(p.types ?? [])];
    const kind = t.includes('night_club') || t.includes('bar') ? 'club' : t.some((x) => /restaurant|cafe|food/.test(x ?? '')) ? 'restaurant' : 'outdoor';
    return toVenue(p, kind, origin, me);
  });
}

/** Address suggestions while typing (Host → pick a place). */
async function autocomplete(q, lat, lng) {
  const body = { input: q, includedRegionCodes: ['in'] };
  if (Number.isFinite(lat) && Number.isFinite(lng)) body.locationBias = { circle: { center: { latitude: lat, longitude: lng }, radius: 30000 } };
  const r = await google('/places:autocomplete', { method: 'POST', body });
  return (r.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter(Boolean)
    .map((p) => ({ id: p.placeId, name: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '', address: p.text?.text ?? '' }));
}

/** Redirects to the photo's public URL (Google returns a keyless one when asked to skip the redirect). */
async function photoUrl(name, width) {
  if (!/^places\/[\w-]+\/photos\/[\w-]+$/.test(name)) return null;
  const w = Math.min(Math.max(Number(width) || 800, 200), 1600);
  return cached(`places:photo:${name}:${w}`, 12 * HOUR, async () => {
    const r = await google(`/${name}/media?maxWidthPx=${w}&skipHttpRedirect=true`);
    return r.photoUri ?? null;
  });
}

module.exports = { configured, list, detail, search, autocomplete, photoUrl, KINDS };
