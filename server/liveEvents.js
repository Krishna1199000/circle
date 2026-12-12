/**
 * /api/events: real concerts for Explore → Gigs, served by the Expo dev server (see metro.config.js).
 * Keys stay here on the server and are never bundled into the app.
 *
 *   SERPAPI_KEY        Google Events via SerpApi (instant free key, ~250 searches/month). Preferred.
 *   TICKETMASTER_KEY   Ticketmaster Discovery (free key, 5,000 calls/day). Used when SerpApi isn't set.
 *
 * Gigs are ranked by Apple Music's most-played chart in India (server/artists.js, no key needed).
 *
 *   GET /api/events?city=Mumbai   { items: ranked gigs, festivals: big events }
 *   GET /api/events?q=coldplay    every upcoming date for an artist, genre or venue
 *   GET /api/events/<id>          one event (from the cache of earlier results)
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PREFIX = 'live-';
// Long, because the SerpApi free plan is small (3 searches a day keeps Gigs fresh) and restarts are frequent
const TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_FILE = path.join(__dirname, '..', 'node_modules', '.cache', 'circle-live-events.json');

const NO_CROWD = { going: 0, circle_going: 0, faces: [], women_pct: 0, age_bands: [] };

// ── Cache (memory, mirrored to disk) ──

let cache = { lists: {}, events: {} };
try {
  cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
} catch {
  // first run
}

function save() {
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache));
  } catch (err) {
    console.warn('[live-events] could not write cache:', err.message);
  }
}

async function cached(key, load, { events = true, ttl = TTL_MS } = {}) {
  const hit = cache.lists[key];
  if (hit && Date.now() - hit.at < ttl) return hit.items;
  const items = await load();
  cache.lists[key] = { at: Date.now(), items };
  if (events) for (const e of items) cache.events[e.id] = e;
  save();
  return items;
}

const idFor = (...parts) => PREFIX + crypto.createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 16);

const byDate = (a, b) => (a.starts_at < b.starts_at ? -1 : 1);

function dedupe(events, keyOf) {
  const seen = new Set();
  return events.filter((e) => {
    const k = keyOf(e).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// ── SerpApi: Google Events ──

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** "Sat, Dec 7, 8 – 11 PM" / "Sep 10, 8:30 PM" / "10 AM – 2 PM" → hours and minutes of the start */
function startTime(when = '') {
  const range = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*[–-]\s*\d{1,2}(?::\d{2})?\s*(AM|PM)/i.exec(when);
  const single = /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i.exec(when);
  const m = range ?? single;
  if (!m) return { h: 20, min: 0 };
  const meridiem = (m[3] ?? m[4] ?? 'PM').toUpperCase();
  const h = (Number(m[1]) % 12) + (meridiem === 'PM' ? 12 : 0);
  return { h, min: Number(m[2] ?? 0) };
}

/** "8 – 11 PM" / "10 PM – 3 AM": when it ends, after the start (an end before the start is the next morning). */
function endsAt(start, when = '') {
  const m = /[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i.exec(when);
  if (!m) return null;
  const s = new Date(start);
  const h = (Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  const end = new Date(s.getFullYear(), s.getMonth(), s.getDate(), h, Number(m[2] ?? 0));
  if (end.getTime() <= s.getTime()) end.setDate(end.getDate() + 1);
  return end.toISOString();
}

/** Who's playing, from titles like "Techno Fridays ft. DJ Ankytrixx" or "Nucleya Live at Kitty Su". */
function performerFrom(title = '', description = '') {
  const t = `${title} | ${description}`;
  const ft = /\b(?:ft\.?|feat\.?|featuring|with|presents|x)\s+((?:DJ\s+)?[A-Z][\w.'&-]*(?:\s+[A-Z][\w.'&-]*){0,3})/.exec(t);
  if (ft) return ft[1].trim();
  const dj = /\bDJ\s+[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*)?/.exec(t);
  if (dj) return dj[0].trim();
  const live = /^([A-Z][\w.'&-]*(?:\s+[A-Z][\w.'&-]*){0,3})\s+(?:[Ll]ive|LIVE)\b/.exec(title);
  return live ? live[1].trim() : null;
}

/** Google gives "Dec 7" with no year: take the next time that date comes round. */
function startsAt(date = {}) {
  const now = new Date();
  const text = `${date.start_date ?? ''} ${date.when ?? ''}`;
  const md = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\b/i.exec(text);
  const day = /\btomorrow\b/i.test(text) ? new Date(now.getTime() + 86_400_000) : now;
  let month = day.getMonth();
  let dom = day.getDate();
  if (md) {
    month = MONTHS.indexOf(md[1].toLowerCase());
    dom = Number(md[2]);
  }
  const { h, min } = startTime(date.when);
  const d = new Date(now.getFullYear(), month, dom, h, min);
  if (d.getTime() < now.getTime() - 30 * 86_400_000) d.setFullYear(d.getFullYear() + 1);
  return d.toISOString();
}

function fromGoogle(e) {
  const address = e.address ?? [];
  const venueName = e.venue?.name ?? address[0]?.split(',')[0] ?? 'Venue TBA';
  const cityLine = address[address.length - 1] ?? '';
  const tickets = (e.ticket_info ?? []).find((t) => t.link_type === 'tickets') ?? e.ticket_info?.[0];
  const starts = startsAt(e.date);
  return {
    id: idFor(e.title, e.date?.start_date, venueName),
    kind: 'concert',
    title: e.title,
    artist: performerFrom(e.title, e.description),
    genre: e.type ?? 'Live music',
    image: e.image || e.thumbnail || '',
    venue_name: venueName,
    venue_id: null,
    area: address.length > 1 && address[0] !== venueName ? address[0].replace(`${venueName}, `, '') : '',
    city: cityLine,
    starts_at: starts,
    ends_at: endsAt(starts, e.date?.when),
    price_from: 0,
    distance_km: null,
    selling_fast: false,
    crowd: NO_CROWD,
    verdict: null,
    tiers: [],
    about: e.description ?? `${e.title}${e.date?.when ? `, ${e.date.when}` : ''}, at ${venueName}.`,
    ticket_url: tickets?.link ?? e.link ?? e.venue?.link,
  };
}

async function serpapi(q) {
  const qs = new URLSearchParams({ engine: 'google_events', q, hl: 'en', api_key: process.env.SERPAPI_KEY });
  const res = await fetch(`https://serpapi.com/search.json?${qs}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(`serpapi: ${body.error ?? res.status}`);
  return (body.events_results ?? []).map(fromGoogle);
}

const serp = {
  /** Your city, the rest of India, and the big festivals: 3 searches a day. */
  async pool(city) {
    const [local, wider, fests] = await Promise.all([
      cached(`serp:city:${city.toLowerCase()}`, () => serpapi(`concerts in ${city}`)),
      cached('serp:india', () => serpapi('concerts in India')),
      cached('serp:festivals', () => serpapi('music festivals in India')),
    ]);
    return { local, other: dedupe([...wider, ...fests], (e) => e.title) };
  },
  search: (q) => cached(`serp:q:${q.toLowerCase()}`, async () => (await serpapi(q)).sort(byDate)),
};

// ── Ticketmaster Discovery ──

const named = (s) => (s && s !== 'Undefined' ? s : null);

function bestImage(images = []) {
  const real = images.filter((i) => !i.fallback);
  const pool = real.length ? real : images;
  const wide = pool.filter((i) => i.ratio === '16_9');
  return [...(wide.length ? wide : pool)].sort((a, b) => b.width - a.width)[0]?.url ?? '';
}

function fromTicketmaster(e) {
  const venue = e._embedded?.venues?.[0];
  const artist = e._embedded?.attractions?.[0]?.name ?? null;
  const c = e.classifications?.[0];
  const start = e.dates?.start;
  const range = e.priceRanges?.[0];
  const city = venue?.city?.name ?? '';
  const venueName = venue?.name ?? 'Venue TBA';
  return {
    id: `${PREFIX}tm${e.id}`,
    kind: 'concert',
    title: e.name,
    artist,
    genre: named(c?.genre?.name) ?? named(c?.subGenre?.name) ?? 'Live music',
    image: bestImage(e.images),
    venue_name: venueName,
    venue_id: null,
    area: venue?.address?.line1 ?? '',
    city: [city, venue?.country?.name].filter(Boolean).join(', '),
    starts_at: start?.dateTime ?? `${start?.localDate}T${start?.localTime ?? '20:00:00'}`,
    price_from: Math.round(range?.min ?? 0),
    currency: range?.currency,
    distance_km: null,
    selling_fast: false,
    crowd: NO_CROWD,
    verdict: null,
    tiers: [],
    about: e.info ?? e.pleaseNote ?? `${artist ?? e.name} live at ${venueName}${city ? `, ${city}` : ''}.`,
    ticket_url: e.url,
  };
}

async function ticketmaster(params) {
  const qs = new URLSearchParams({ apikey: process.env.TICKETMASTER_KEY, locale: '*', classificationName: 'music', ...params });
  const res = await fetch(`https://app.ticketmaster.com/discovery/v2/events.json?${qs}`);
  if (!res.ok) throw new Error(`ticketmaster: ${res.status}`);
  const body = await res.json();
  return (body._embedded?.events ?? []).filter((e) => e.dates?.status?.code !== 'cancelled').map(fromTicketmaster);
}

const tm = {
  async pool(city) {
    const [local, global] = await Promise.all([
      cached(`tm:city:${city.toLowerCase()}`, () => ticketmaster({ city, sort: 'date,asc', size: '20' })),
      cached('tm:global', () => ticketmaster({ sort: 'relevance,desc', size: '60' })),
    ]);
    // One card per artist, so a 40-date tour doesn't fill the rail
    const perArtist = (e) => e.artist ?? e.title;
    return { local: dedupe(local, perArtist), other: dedupe(global, perArtist) };
  },
  search: (q) => cached(`tm:q:${q.toLowerCase()}`, () => ticketmaster({ keyword: q, sort: 'date,asc', size: '40' })),
};

// ── Ranking: Gen Z charts (Last.fm) + big festivals ──

// Big = a known festival brand, or a show at a stadium-size venue. Not every event with "festival" in its name.
const BIG_BRAND =
  /lollapalooza|sunburn|nh7|weekender|zomaland|supersonic|magnetic fields|rolling loud|tomorrowland|\bedc\b|ultra (music|india)|echoes of earth|\bhusn\b|bacardi|mood indigo|ziro festival|hornbill|india cocktail week|vh1/i;
const BIG_VENUE = /stadium|race ?course|\bgrounds?\b|arena|\bdome\b|jio world garden|nesco|\bktpo\b/i;
const isBig = (e) => BIG_BRAND.test(e.title) || BIG_VENUE.test(e.venue_name);
// The artist isn't actually playing
const NOT_THE_ARTIST = /tribute|candlelight|\bvs\.?\b|cover|karaoke|night of/i;

/** Who's most played in India right now (Apple Music chart, free, no key). Empty if it can't be reached. */
async function chart() {
  try {
    return await require('./artists').chartNames();
  } catch (err) {
    console.warn('[live-events] chart unavailable:', err.message);
    return [];
  }
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Highest-charting artist named in the title ("Sonuverse - Sonu Nigam Live" → Sonu Nigam). */
function chartMatch(e, artists) {
  if (NOT_THE_ARTIST.test(e.title)) return null;
  const text = `${e.artist ?? ''} ${e.title}`;
  for (let i = 0; i < artists.length; i++) {
    const name = artists[i];
    if (name.length >= 3 && new RegExp(`(^|[^\\p{L}])${escape(name)}($|[^\\p{L}])`, 'iu').test(text)) {
      return { rank: i + 1, artist: name };
    }
  }
  return null;
}

// A city and the places around it that people treat as the same night out
const METRO = {
  mumbai: ['mumbai', 'bombay', 'navi mumbai', 'thane', 'panvel', 'kalyan', 'vasai', 'mira road', 'kharghar'],
  delhi: ['delhi', 'new delhi', 'gurugram', 'gurgaon', 'noida', 'greater noida', 'faridabad', 'ghaziabad'],
  bengaluru: ['bengaluru', 'bangalore', 'karahalli'],
  pune: ['pune', 'pimpri', 'chinchwad', 'lonavala', 'kalote mokashi'],
  hyderabad: ['hyderabad', 'secunderabad'],
  goa: ['goa', 'vagator', 'anjuna', 'panaji', 'panjim', 'calangute', 'baga', 'morjim', 'assagao', 'querim', 'arambol', 'mandrem'],
  udaipur: ['udaipur', 'iswal'],
  mysuru: ['mysuru', 'mysore', 'hutagalli'],
  chennai: ['chennai', 'madras'],
  kolkata: ['kolkata', 'calcutta'],
};
const metroOf = (city) => {
  const c = city.toLowerCase().trim();
  return Object.values(METRO).find((names) => names.includes(c)) ?? [c];
};
const inCity = (e, names) => {
  const text = `${e.city} ${e.area} ${e.venue_name}`.toLowerCase();
  return names.some((n) => new RegExp(`(^|[^a-z])${escape(n)}($|[^a-z])`).test(text));
};
/** "Mumbai, India" → "Mumbai"; nearby towns go under their metro ("Panvel" → "Mumbai") */
const cityLabel = (e) => {
  const raw = (e.city ?? '').split(',')[0].trim();
  const metro = Object.entries(METRO).find(([, names]) => inCity(e, names));
  if (!metro) return raw || 'India';
  const [key] = metro;
  return key === 'delhi' ? 'Delhi NCR' : key[0].toUpperCase() + key.slice(1);
};

/** Google's event thumbnails are ~200 px; a charting artist's own 1000 px photo looks far better. */
const thumbnail = (url) => !url || /encrypted-tbn\d?\.gstatic\.com/.test(url);

/**
 * Your city first: festivals and gigs there, ranked by chart position then date. Everything else goes to
 * `elsewhere`, labelled with its city, for the "Other cities" tab.
 */
async function ranked({ local, other }, city) {
  const artists = await chart();
  const photos = new Map();
  try {
    for (const a of await require('./artists').trending()) photos.set(a.name.toLowerCase(), a.image);
  } catch {
    // photos are a nice-to-have
  }
  const names = metroOf(city);
  const localIds = new Set(local.map((e) => e.id));
  const all = dedupe([...local, ...other], (e) => e.title).map((e) => {
    const hit = chartMatch(e, artists);
    const artist = e.artist ?? hit?.artist ?? null;
    const photo = artist ? photos.get(artist.toLowerCase()) : null;
    return {
      ...e,
      artist,
      rank: hit?.rank ?? null,
      area: e.area === e.venue_name ? '' : e.area,
      image: thumbnail(e.image) && photo ? photo : e.image,
      city_label: cityLabel(e),
    };
  });
  for (const e of all) cache.events[e.id] = e;

  const isLocal = (e) => inCity(e, names) || (localIds.has(e.id) && !e.city);
  const here = all.filter(isLocal);
  const elsewhere = all.filter((e) => !isLocal(e));

  const order = (a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || byDate(a, b);

  // One card per charting artist (their show in your city wins); their other dates go to the end of Gigs
  const seen = new Set();
  const repeats = [];
  const firstPerArtist = (list) =>
    list.filter((e) => {
      if (!e.rank) return true;
      if (seen.has(e.rank)) {
        repeats.push(e);
        return false;
      }
      seen.add(e.rank);
      return true;
    });

  const brands = here.filter((e) => BIG_BRAND.test(e.title)).sort(byDate);
  const bigShows = firstPerArtist(here.filter((e) => !BIG_BRAND.test(e.title) && isBig(e)).sort(order));
  const gigs = firstPerArtist(here.filter((e) => !isBig(e)).sort(order));
  // Other cities: big brands first, then by chart and date; grouped by city in the app
  const away = [...elsewhere.filter((e) => BIG_BRAND.test(e.title)).sort(byDate), ...elsewhere.filter((e) => !BIG_BRAND.test(e.title)).sort(order)];
  return { city: cityLabel({ city, area: '', venue_name: '' }), items: [...gigs, ...repeats.sort(byDate)], festivals: [...brands, ...bigShows], elsewhere: away };
}

// ── HTTP ──

const provider = () => (process.env.SERPAPI_KEY ? serp : process.env.TICKETMASTER_KEY ? tm : null);

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(JSON.stringify(body));
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = provider();
  if (!p) return send(res, 503, { error: 'not_configured' });
  try {
    const one = /^\/api\/events\/([\w-]+)$/.exec(url.pathname);
    if (one) {
      const e = cache.events[one[1]];
      return e ? send(res, 200, e) : send(res, 404, { error: 'not_found' });
    }
    const q = (url.searchParams.get('q') ?? '').trim();
    const city = (url.searchParams.get('city') ?? '').trim();
    if (q) return send(res, 200, { items: await p.search(q) });
    if (city) return send(res, 200, await ranked(await p.pool(city), city));
    return send(res, 400, { error: 'city_or_q_required' });
  } catch (err) {
    console.warn('[live-events]', err.message);
    return send(res, 502, { error: 'upstream_failed' });
  }
}

// Club and DJ nights change week to week: looked up per city every 2 days, only when someone opens a
// bar or club page there, and never out of the searches kept back for Gigs.
const NIGHT_TTL = 2 * TTL_MS;

async function nightsIn(city) {
  const name = String(city ?? '').split(',')[0].trim();
  if (!process.env.SERPAPI_KEY || !name) return [];
  const key = `serp:nights:${name.toLowerCase()}`;
  const hit = cache.lists[key];
  if (hit && Date.now() - hit.at < NIGHT_TTL) return hit.items;
  if (!(await require('./serpMaps').hasBudget())) return hit?.items ?? [];
  return cached(key, async () => (await serpapi(`DJ nights and club parties in ${name}`)).map((e) => ({ ...e, kind: 'club_night' })), { ttl: NIGHT_TTL });
}

/** Every event seen so far (from earlier searches), for matching an artist's upcoming shows without spending quota. */
const knownEvents = () => Object.values(cache.events);

module.exports = { handle, PREFIX, configured: () => !!provider(), knownEvents, nightsIn };
