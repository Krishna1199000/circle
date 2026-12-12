/**
 * Clubs, food, play and party venues around you, from Google Places API (New).
 *   GOOGLE_PLACES_KEY   Google Cloud key with "Places API (New)" enabled (billing on; there's a monthly free tier)
 *
 * Nightlife and food spots are also saved into the `venues` table (same as the sync-venues edge function),
 * so check-ins, venue mode and the Home scene work on real places. Photos are proxied, so the key never
 * reaches the app.
 */
const { cached, recall, remember, HOUR } = require('./cache');
const serpMaps = require('./serpMaps');
const siteMenu = require('./siteMenu');
const { lovedDishes } = require('./dishes');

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
  let area = component(p, 'sublocality_level_1') || component(p, 'sublocality') || component(p, 'neighborhood') || (p.shortFormattedAddress ?? '').split(',').slice(-2, -1)[0]?.trim() || '';
  const type = p.primaryTypeDisplayName?.text ?? null;
  area = area.replace(/\s*\([^)]*$/, '');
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

// place id → venues row id, so a place is written to the database once per server run, not on
// every request that lists it (that upsert used to sit on the path of every Explore load)
const savedIds = new Map();

/** Upserts nightlife/food places into `venues` and fills in their database ids. */
async function saveVenues(venues) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const known = (list) => list.map((v) => (savedIds.has(v.place_id) ? { ...v, venue_id: savedIds.get(v.place_id) } : v));
  const rows = venues
    .filter((v) => v.db_category && v.point && !savedIds.has(v.place_id))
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
  if (!url || !key || rows.length === 0) return known(venues);
  try {
    const res = await fetch(`${url}/rest/v1/venues?on_conflict=place_provider_id&select=id,place_provider_id`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(rows),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    for (const r of await res.json()) savedIds.set(r.place_provider_id.replace(/^google:/, ''), r.id);
    return known(venues);
  } catch (err) {
    console.warn('[places] could not save venues:', err.message);
    return known(venues);
  }
}

// ── Trending first ───────────────────────────────────────────────
// What's busy on Circle right now: plans and check-ins at each place over the last two weeks
// (one small query, shared by everyone for 15 minutes).
async function circleHeat() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key || recall('places:heat:down', 15 * 60 * 1000)) return {};
  try {
    return await cached('places:heat', 15 * 60 * 1000, async () => {
      const res = await fetch(`${url}/rest/v1/rpc/place_heat`, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!res.ok) throw new Error(`${res.status}`);
      return (await res.json()) ?? {};
    });
  } catch {
    // Not migrated yet, or the database is busy: rank without it for a while
    remember('places:heat:down', true);
    return {};
  }
}

// Names and kinds of place a young crowd goes out to
const GENZ =
  /rooftop|roof top|sky ?bar|terrace|lounge|social|brew|taproom|tap room|speakeasy|cocktail|gastro ?pub|techno|club|disco|house of|kitty su|toy room|dragonfly|bastian|antisocial|hammered|aer\b|lord of the drinks|imperfecto|playboy|xora|monkey bar|bombay canteen|soho|cafe|coffee|bakehouse|matcha|boba|bubble tea|pickleball|karting|bowling|arcade|trampoline/i;
const LATE = /(1[0-2]|[1-5])(:\d\d)?\s*AM/i;

/** Popular, well rated, young and busy on Circle beats merely close. */
function trendScore(v, heat) {
  const n = v.rating_count ?? 0;
  let s = (v.rating || 3.5) * Math.log10(10 + n);
  if (n >= 1000) s += 1.5;
  if (n >= 5000) s += 1.5;
  if (v.rating && v.rating < 3.8) s -= 3;
  if (GENZ.test(`${v.name} ${v.tags.join(' ')}`)) s += 2.5;
  if (v.kind === 'club' && LATE.test((v.week_hours ?? []).join(' ') || v.hours)) s += 1;
  s += Math.min(6, (heat[v.place_id] ?? 0) * 0.75);
  if (!v.image) s -= 2;
  return s;
}

function rank(venues, heat) {
  const scored = venues.map((v) => ({ v, s: trendScore(v, heat), genz: GENZ.test(`${v.name} ${v.tags.join(' ')}`) }));
  scored.sort((a, b) => b.s - a.s);
  // The top of the list, when it's genuinely popular, is marked "Trending"
  return scored.map(({ v, s, genz }, i) => ({ ...v, trending: i < 6 && s >= 14, genz, circle_heat: heat[v.place_id] ?? 0 }));
}

// ── Photos without Google billing (SerpApi Maps) ─────────────────
const SERP_QUERY = {
  clubs: 'night clubs lounges and bars',
  dining: 'trending restaurants and cafes',
  outdoor: 'pickleball box cricket go karting',
  celebrations: 'party venues',
};
const SERP_GRID = 0.2;
const SERP_KIND = { clubs: 'club', dining: 'restaurant', outdoor: 'outdoor', celebrations: 'celebration' };
const SERP_KEEP = { clubs: /club|bar|pub|lounge|brew|disco/i, dining: /restaurant|cafe|café|coffee|bakery|bistro|diner|food|kitchen|dessert|patisserie/i };
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function serpCategory(type = '') {
  const t = type.toLowerCase();
  if (/night ?club|disco/.test(t)) return 'club';
  if (/bar|pub|lounge|brew/.test(t)) return 'bar';
  if (/cafe|café|coffee/.test(t)) return 'cafe';
  if (/restaurant|diner|bistro|kitchen|food/.test(t)) return 'restaurant';
  return null;
}

/** A Maps result as an Explore venue (same shape as toVenue). */
function fromSerp(r, kind, me, city) {
  const parts = r.address.split(',').map((s) => s.trim()).filter(Boolean);
  const hasPin = /\d{6}$/.test(parts[parts.length - 1] ?? '');
  const cityPart = parts[parts.length - (hasPin ? 2 : 1)] ?? '';
  const area = parts[parts.length - (hasPin ? 3 : 2)] ?? '';
  const week = r.hours ? [1, 2, 3, 4, 5, 6, 0].map((d) => `${DAYS[d][0].toUpperCase()}${DAYS[d].slice(1)}: ${r.hours[DAYS[d]] ?? 'Closed'}`) : [];
  const todayHours = r.hours?.[DAYS[new Date().getDay()]] ?? '';
  const price = r.price && r.price.length <= 16 ? r.price : '';
  return {
    id: `g-${r.place_id}`,
    place_id: r.place_id,
    venue_id: null,
    kind,
    name: r.name,
    area: area === cityPart ? '' : area,
    city: cityPart || city || '',
    address: r.address,
    image: r.image,
    gallery: [],
    distance_km: r.point && me ? km(me, r.point) : null,
    point: r.point,
    rating: r.rating,
    rating_count: r.rating_count,
    tags: [r.type, price].filter(Boolean),
    price_label: price,
    hours: todayHours,
    week_hours: week,
    open_now: /^open/i.test(r.open_state),
    about: '',
    maps_url: `https://www.google.com/maps/place/?q=place_id:${r.place_id}`,
    website: r.website,
    phone: r.phone,
    reservable: null,
    reviews: [],
    db_category: serpCategory(r.type),
    discount: null,
    discount_pct: 0,
    verdict: null,
    tonight: null,
    crowd: null,
    vibe: [],
    packages: [],
    slots: SLOTS[kind] ?? [],
    sport: kind === 'outdoor' ? r.type : null,
    min_spend: null,
    entry: null,
  };
}

/** Photos (and extra places) for a section from Maps; waits at most 2.5 s, then carries on in the background. */
function serpSection(section, lat, lng, city) {
  if (!serpMaps.configured() || !SERP_QUERY[section]) return Promise.resolve([]);
  const hasFix = Number.isFinite(lat) && Number.isFinite(lng);
  const where = hasFix ? square(lat, lng, SERP_GRID) : city ? { city } : null;
  if (!where) return Promise.resolve([]);
  return serpMaps.within(serpMaps.area(SERP_QUERY[section], where), 2500, []);
}

// Every photo seen in a Maps search, by place id: lets a venue page show a picture without a lookup
const photoIndex = new Map();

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

/**
 * One Explore section, trending first: near you (distance shown), or in your city when location is off.
 * Google gives the places; Maps (SerpApi) fills in photos and adds popular places Google missed.
 */
async function list(section, lat, lng, origin, city) {
  const def = KINDS[section];
  if (!def) return null;
  const hasFix = Number.isFinite(lat) && Number.isFinite(lng);
  if (!hasFix && !city) return [];
  const sq = hasFix ? square(lat, lng, GRID[section]) : null;
  const fromGoogle = (
    sq
      ? cached(`places:${section}:g${GRID[section]}:${sq.key}`, PLACE_TTL, () => def.load(sq.lat, sq.lng))
      : cached(`places:${section}:city:${city.toLowerCase()}`, PLACE_TTL, () => cityText(`${CITY_QUERY[section]} ${city}`))
  ).then(
    (places) => ({ places, error: null }),
    (error) => ({ places: [], error }),
  );
  const [{ places: raw, error }, maps, heat] = await Promise.all([fromGoogle, serpSection(section, lat, lng, city), circleHeat()]);
  if (error && maps.length === 0) throw error;
  if (error) console.warn('[places] google unavailable, using Maps only:', error.message);

  for (const m of maps) if (m.image) photoIndex.set(m.place_id, m.image);
  const seen = new Set();
  const unique = raw
    .filter((p) => (seen.has(p.id) ? false : seen.add(p.id)))
    .filter((p) => !def.keep || !p.primaryType || def.keep.test(p.primaryType));
  const me = hasFix ? { lat, lng } : null;
  // Places without any photo still show (the app draws a placeholder), just lower down
  const venues = unique.map((p) => toVenue(p, def.kind, origin, me)).map((v) => (v.image ? v : { ...v, image: photoIndex.get(v.place_id) ?? '' }));
  const keepMaps = SERP_KEEP[section];
  const extra = maps
    .filter((m) => !seen.has(m.place_id) && (!keepMaps || keepMaps.test(`${m.type ?? ''} ${(m.types ?? []).join(' ')}`)))
    .map((m) => fromSerp(m, def.kind, me, city))
    .filter((v) => v.distance_km === null || v.distance_km <= 25);
  const saved = await saveVenues([...venues, ...extra]);
  const ranked = rank(saved, heat).slice(0, 30);

  // The most popular places still without a photo get one Maps lookup each (kept 30 days). Ones
  // already looked up answer from cache straight away; new ones fill in for the next load.
  const missing = ranked.filter((v) => !v.image && (v.rating_count ?? 0) >= 300).slice(0, 3);
  if (missing.length && serpMaps.configured()) {
    await serpMaps.within(
      Promise.all(missing.map((v) => serpMaps.place(v.place_id).then((p) => p.image && photoIndex.set(v.place_id, p.image)))),
      600,
      null,
    );
  }
  return ranked.map((v) => (v.image ? v : { ...v, image: photoIndex.get(v.place_id) ?? '' }));
}

/** Merges two review lists, one per author, longest first. */
function mergeReviews(a = [], b = []) {
  const seen = new Set();
  return [...a, ...b]
    .filter((r) => r.text && !seen.has(r.author) && seen.add(r.author))
    .slice(0, 8);
}

/** Gigs already known (from Explore → Gigs searches) happening at this place. Costs nothing. */
function upcomingAt(name, city) {
  const STOP = /\b(the|bar|club|lounge|restaurant|cafe|and|kitchen|social|by|at|pvt|ltd|mumbai|delhi|bengaluru|bangalore|pune|goa|hyderabad|gurugram|gurgaon|noida|chennai|kolkata)\b/g;
  const core = (s) => String(s ?? '').toLowerCase().replace(/&/g, ' ').replace(STOP, ' ').replace(/[^a-z0-9]+/g, '');
  const mine = core(name);
  if (mine.length < 4) return [];
  const now = Date.now();
  let known = [];
  try {
    known = require('./liveEvents').knownEvents();
  } catch {
    return [];
  }
  const cityWord = String(city ?? '').toLowerCase().split(/[ ,]/)[0];
  return known
    // Still on (started, not over) or still to come
    .filter((e) => Date.parse(e.ends_at ?? e.starts_at) + (e.ends_at ? 0 : 4 * HOUR) > now)
    .filter((e) => {
      const theirs = core(e.venue_name);
      if (theirs.length < 4) return false;
      const same = theirs.includes(mine) || mine.includes(theirs);
      return same && (!cityWord || `${e.city} ${e.city_label ?? ''} ${e.area}`.toLowerCase().includes(cityWord) || !e.city);
    })
    .sort((x, y) => (x.starts_at < y.starts_at ? -1 : 1))
    .slice(0, 6)
    .map((e) => ({
      id: e.id,
      title: e.title,
      artist: e.artist ?? null,
      genre: e.genre ?? null,
      image: e.image ?? '',
      starts_at: e.starts_at,
      ends_at: e.ends_at ?? null,
      ticket_url: e.ticket_url ?? null,
    }));
}

// What a place is mainly for decides the page: a water park that also sells snacks is still a day out
const NOT_FOOD = /amusement|water_park|theme_park|zoo|aquarium|park$|stadium|sports|gym|fitness|bowling|golf|go_kart|museum|gallery|theater|cinema|movie|tourist|playground|skating|arena|event_venue|banquet|wedding/;

function kindOf(p) {
  const primary = p.primaryType ?? '';
  const type = [primary, ...(p.types ?? [])];
  if (primary && NOT_FOOD.test(primary)) return 'outdoor';
  if (type.includes('night_club') || type.includes('bar') || /pub|lounge|brewery|wine_bar/.test(primary)) return 'club';
  if (type.some((t) => /restaurant|cafe|coffee|bakery|food|dessert|ice_cream|juice|tea_house|meal/.test(t ?? ''))) return 'restaurant';
  return 'outdoor';
}

const servesFood = (kind) => kind === 'club' || kind === 'restaurant';

/**
 * Photos of the printed menu, for a bar or restaurant page (asked for when the menu is opened):
 * from the venue's own website (free) and from Google Maps (SerpApi, while the month's searches
 * last). Photos people add on Circle come straight from the database, not from here.
 */
async function menuPhotos(placeId, { maps: useMaps = true } = {}) {
  const place = await cached(`places:detail:${placeId}`, PLACE_TTL, () => google(`/places/${encodeURIComponent(placeId)}`, { fields: DETAIL_FIELDS.join(',') })).catch(() => null);
  if (place && !servesFood(kindOf(place))) return { photos: [], pdfs: [] };
  const [site, maps] = await Promise.all([
    place?.websiteUri ? serpMaps.within(siteMenu.fromWebsite(place.websiteUri), 9000, { photos: [], pdfs: [] }) : { photos: [], pdfs: [] },
    useMaps && serpMaps.configured() ? serpMaps.within(serpMaps.menuPhotos(placeId), 8000, []) : [],
  ]);
  return { photos: [...new Set([...maps, ...site.photos])], pdfs: site.pdfs };
}

async function detail(placeId, lat, lng, origin) {
  const p = await cached(`places:detail:${placeId}`, PLACE_TTL, () => google(`/places/${encodeURIComponent(placeId)}`, { fields: DETAIL_FIELDS.join(',') }));
  const kind = kindOf(p);
  let v = toVenue(p, kind, origin, Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);

  // Popular places (the ones people actually open) get one Maps lookup a month: photos, review
  // pictures for the gallery, more reviews. Everywhere else uses the photo from a section search.
  const popular = (v.rating_count ?? 0) >= 300;
  const maps = popular && (!v.image || v.gallery.length < 3) ? await serpMaps.within(serpMaps.place(placeId), 4000, null) : null;
  v = {
    ...v,
    image: v.image || maps?.image || photoIndex.get(placeId) || '',
    gallery: v.gallery.length ? v.gallery : (maps?.gallery ?? []),
    about: v.about || maps?.about || '',
    reviews: mergeReviews(v.reviews, maps?.reviews),
    booking_url: maps?.booking_url ?? null,
    // Menus only where people eat or drink: no "menu" on an amusement park or a turf
    menu_url: servesFood(kind) ? (maps?.menu_url ?? null) : null,
    menu_photos: servesFood(kind) ? (maps?.menu_photos ?? []) : [],
  };
  v.loved = servesFood(kind) ? lovedDishes([...v.reviews.map((r) => r.text), ...(maps?.highlights ?? [])], { kind }) : [];
  // Bars and clubs: this week's DJ nights in the city first (cached 2 days), so the lineup is current
  if (kind === 'club') await serpMaps.within(require('./liveEvents').nightsIn(v.city), 2500, []);
  v.upcoming = upcomingAt(v.name, v.city);
  const [saved] = await saveVenues([v]);
  return saved;
}

async function search(q, lat, lng, origin) {
  const sq = square(lat, lng, GRID.search);
  const raw = await cached(`places:q:${q.toLowerCase().trim()}:g${GRID.search}:${sq.key}`, PLACE_TTL, () => text(sq.lat, sq.lng, q, 20000));
  const me = { lat, lng };
  return raw.map((p) => {
    const v = toVenue(p, kindOf(p), origin, me);
    return v.image ? v : { ...v, image: photoIndex.get(v.place_id) ?? '' };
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

module.exports = { configured, list, detail, menuPhotos, search, autocomplete, photoUrl, KINDS };
