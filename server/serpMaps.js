/**
 * Venue photos and extra detail from Google Maps through SerpApi (SERPAPI_KEY, the same key Gigs uses).
 *
 * Why: Google Places (New) only returns photos on a billed project, so without billing every card
 * was a placeholder. One SerpApi Maps search returns ~20 places, each with a public 1000 px photo and
 * the same place id Google uses, so one search fills a whole Explore section.
 *
 * The free plan is small (250 searches a month, shared with Gigs), so:
 *   - a section is searched once per ~22 km square (or city) and kept for 30 days
 *   - a single place is looked up only when it is popular, also kept for 30 days
 *   - nothing is spent once the month's searches left drop to RESERVE (Gigs keeps the rest)
 */
const { cached, recall, remember, HOUR } = require('./cache');

const TTL = 30 * 24 * HOUR;
const RESERVE = 50;

const configured = () => !!process.env.SERPAPI_KEY;

/** Searches left this month. account.json is free (it doesn't count as a search). */
async function searchesLeft() {
  try {
    return await cached('serp:account', HOUR, async () => {
      const res = await fetch(`https://serpapi.com/account.json?api_key=${process.env.SERPAPI_KEY}`);
      const body = await res.json().catch(() => ({}));
      return Number(body.plan_searches_left ?? body.total_searches_left ?? 0);
    });
  } catch {
    return 0;
  }
}

/** True while there are searches to spare beyond what Gigs keeps back. */
const hasBudget = async () => configured() && (await searchesLeft()) > RESERVE;

async function search(params) {
  if (!configured()) throw new Error('serp: not configured');
  if ((await searchesLeft()) <= RESERVE) throw new Error('serp: monthly budget kept for Gigs');
  const qs = new URLSearchParams({ engine: 'google_maps', hl: 'en', gl: 'in', ...params, api_key: process.env.SERPAPI_KEY });
  const res = await fetch(`https://serpapi.com/search.json?${qs}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(`serp: ${body.error ?? res.status}`);
  return body;
}

/** A Google photo link at the size asked for ("…=w1000-h1000-c-n" → "…=w800-h600-k-no"). */
function sized(url, w = 800) {
  if (!url || !/googleusercontent\.com\//.test(url)) return url || '';
  return url.replace(/=[^=/]*$/, '') + `=w${w}-h${Math.round(w * 0.75)}-k-no`;
}

/** A Google photo with its longest side at `px`, uncropped: menus are tall and must stay readable. */
function whole(url, px = 1600) {
  if (!url || !/googleusercontent\.com\//.test(url)) return url || '';
  return url.replace(/=[^=/]*$/, '') + `=s${px}`;
}

const pick = (r) => ({
  place_id: r.place_id ?? null,
  name: r.title ?? '',
  type: r.type ?? null,
  types: r.types ?? [],
  rating: r.rating ?? 0,
  rating_count: r.reviews ?? 0,
  price: r.price ?? null,
  address: r.address ?? '',
  point: r.gps_coordinates ? { lat: r.gps_coordinates.latitude, lng: r.gps_coordinates.longitude } : null,
  hours: r.operating_hours ?? null,
  open_state: r.open_state ?? '',
  phone: r.phone ?? null,
  website: r.website ?? null,
  image: sized(r.thumbnail),
});

/**
 * One Explore section's places from Maps. `where` is either {lat, lng, key} (a ~22 km square) or
 * {city}. Throws when it can't (no key, budget kept, upstream down): nothing gets cached then.
 */
function area(query, where) {
  const key = where.city ? `serp:maps:v1:${query}:city:${where.city.toLowerCase()}` : `serp:maps:v1:${query}:${where.key}`;
  return cached(key, TTL, async () => {
    const params = where.city ? { type: 'search', q: `${query} in ${where.city}` } : { type: 'search', q: query, ll: `@${where.lat},${where.lng},13z` };
    const body = await search(params);
    return (body.local_results ?? []).filter((r) => r.place_id).map(pick);
  });
}

/** One place: a big photo, review photos for the gallery, recent reviews and the booking link. */
function place(placeId) {
  // A place Maps couldn't find isn't asked about again for a week
  if (recall(`serp:place:miss:${placeId}`, 7 * 24 * HOUR)) return Promise.reject(new Error('serp: no maps result (remembered)'));
  return cached(`serp:place:v1:${placeId}`, TTL, async () => {
    const body = await search({ type: 'place', place_id: placeId }).catch((err) => {
      if (/retrieve|no results/i.test(err.message)) remember(`serp:place:miss:${placeId}`, true);
      throw err;
    });
    const p = body.place_results ?? {};
    const reviews = p.user_reviews?.most_relevant ?? [];
    return {
      data_id: p.data_id ?? null,
      menu_photos: (p.images ?? []).filter((i) => /menu/i.test(i.title ?? '')).map((i) => whole(i.thumbnail)).filter(Boolean),
      image: sized(p.thumbnail, 1200),
      gallery: [...new Set(reviews.flatMap((r) => (r.images ?? []).map((i) => sized(i.thumbnail, 1200))))].slice(0, 12),
      about: p.description ?? '',
      booking_url: p.reservation?.link ?? p.booking_link ?? null,
      menu_url: p.menu?.link ?? null,
      highlights: (p.user_reviews?.summary ?? []).map((s) => String(s.snippet ?? '').replace(/^"|"$/g, '')).filter(Boolean),
      reviews: reviews.slice(0, 6).map((r) => ({
        author: r.username ?? 'Google user',
        photo: r.user_thumbnail ?? null,
        rating: r.rating ?? null,
        text: r.description ?? r.snippet ?? '',
        when: r.date ?? '',
      })),
    };
  });
}

// Google files a place's menu photos under one category; this is its usual id (checked on every answer)
const MENU_CATEGORY = 'CgIYIQ';

/** The Maps data id a photo search needs. From the place lookup, or one small search when that's older. */
async function dataId(placeId) {
  const known = await place(placeId).catch(() => null);
  if (known?.data_id) return known.data_id;
  return cached(`serp:dataid:${placeId}`, TTL, async () => {
    const body = await search({ type: 'place', place_id: placeId });
    const id = body.place_results?.data_id;
    if (!id) throw new Error('serp: no data id');
    return id;
  });
}

/**
 * Photos of a place's printed menu (what restaurants and bars upload to Google Maps), up to 12.
 * Only asked for when someone opens the menu, kept 30 days, and a place with none is remembered.
 */
function menuPhotos(placeId) {
  if (recall(`serp:menu:miss:${placeId}`, TTL)) return Promise.resolve([]);
  return cached(`serp:menu:v1:${placeId}`, TTL, async () => {
    const data_id = await dataId(placeId);
    const ask = (category_id) => search({ engine: 'google_maps_photos', data_id, category_id });
    let body = await ask(MENU_CATEGORY);
    const menu = (body.categories ?? []).find((c) => /menu/i.test(c.title ?? ''));
    if (!menu) {
      remember(`serp:menu:miss:${placeId}`, true);
      return [];
    }
    if (menu.id !== MENU_CATEGORY) body = await ask(menu.id);
    const photos = (body.photos ?? []).map((ph) => whole(ph.image || ph.thumbnail)).filter(Boolean);
    const unique = [...new Set(photos)].slice(0, 12);
    if (!unique.length) remember(`serp:menu:miss:${placeId}`, true);
    return unique;
  });
}

/** Waits at most `ms` for a value; the work carries on (and gets cached) either way. */
async function within(promise, ms, fallback) {
  let timer;
  const safe = promise.catch((err) => {
    if (!/budget|not configured|remembered/.test(err.message)) console.warn('[serp]', err.message);
    return fallback;
  });
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  const value = await Promise.race([safe, late]);
  clearTimeout(timer);
  return value;
}

module.exports = { configured, hasBudget, area, place, menuPhotos, within, sized };
