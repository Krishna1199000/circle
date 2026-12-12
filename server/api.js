/**
 * The app's live-data API, served by the Expo dev server (metro.config.js). Keys stay here, never in the app.
 *
 *   GET /api/status                          which sources are configured
 *   GET /api/events…                         gigs & festivals (server/liveEvents.js)
 *   GET /api/artists?chart=india|global      Spotify top artists in India or worldwide
 *   GET /api/artists/<id>                    one artist: chart songs, top tracks, upcoming shows we know of
 *   GET /api/movies                          in theatres now + coming soon (TMDB)
 *   GET /api/movies/<id>                     one movie: cast, trailer, where to watch
 *   GET /api/movies?q=                       movie search
 *   GET /api/places?section=&lat=&lng=       clubs | dining | outdoor | celebrations near you (Google)
 *   GET /api/places?section=&city=           the same, by city (when location is off)
 *   GET /api/places/<placeId>?lat=&lng=      one place
 *   GET /api/places/<placeId>/menu?maps=0    { photos, pdfs } of its printed menu (bars and restaurants);
 *                                            maps=0 skips Google Maps (uses quota) and reads only their website
 *   GET /api/places/search?q=&lat=&lng=      place search
 *   GET /api/places/autocomplete?q=          address suggestions
 *   GET /api/places/photo?name=&w=           place photo (redirect)
 *   GET /api/meme-templates                  classic meme templates (Imgflip, no key)
 *   GET /api/memes/trending                  ready-made memes for the feed (meme-api.com, no key)
 *   POST /api/clubs/layout-draft             floor-plan photo → draft booking map (Claude; club staff only)
 *   POST /api/fn/<name>                      Supabase Edge Functions run here until deployed (server/functions.js)
 *
 * A source without its key answers 503 { error: 'not_configured' }; the app then hides that section.
 */
const liveEvents = require('./liveEvents');
const artists = require('./artists');
const movies = require('./movies');
const places = require('./places');
const memes = require('./memes');
const layoutDraft = require('./layoutDraft');
require('./geofences'); // outlines venues from OpenStreetMap in the background
const functions = require('./functions');
const { cached, HOUR } = require('./cache');

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

/** Where the app reached us from (tunnel, LAN or localhost), for absolute photo URLs. */
function originOf(req) {
  const proto = (req.headers['x-forwarded-proto'] ?? '').split(',')[0] || (req.socket.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] ?? req.headers.host;
  return `${proto}://${host}`;
}

const num = (v) => (v === null || v === '' ? NaN : Number(v));

const memeTemplates = () =>
  cached('imgflip:templates', 7 * 24 * HOUR, async () => {
    const res = await fetch('https://api.imgflip.com/get_memes');
    const body = await res.json();
    if (!body.success) throw new Error('imgflip: failed');
    return body.data.memes
      .filter((m) => m.box_count <= 2)
      .map((m) => ({
        id: `imgflip-${m.id}`,
        name: m.name,
        image: m.url,
        tags: m.name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2),
      }));
  });

async function route(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname.replace(/\/+$/, '');
  const q = (url.searchParams.get('q') ?? '').trim();
  const lat = num(url.searchParams.get('lat'));
  const lng = num(url.searchParams.get('lng'));
  const origin = originOf(req);

  if (p === '/api/status') {
    return send(res, 200, { events: liveEvents.configured(), artists: true, movies: movies.configured(), places: places.configured(), memes: true, layoutDraft: layoutDraft.configured() });
  }

  if (p === '/api/clubs/layout-draft') {
    if (req.method === 'OPTIONS') {
      return send(res, 204, {}, { 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'authorization, content-type' });
    }
    const [status, body] = await layoutDraft.handle(req);
    return send(res, status, body);
  }

  const fn = /^\/api\/fn\/([\w-]+)$/.exec(p);
  if (fn) return functions.handle(req, res, fn[1]);

  if (p.startsWith('/api/events')) return liveEvents.handle(req, res);

  const board = url.searchParams.get('chart') === 'global' ? 'global' : 'india';
  if (p === '/api/artists') return send(res, 200, { chart: board, items: await artists.trending(board) });
  const artist = /^\/api\/artists\/([\w-]+)$/.exec(p);
  if (artist) {
    const a = await artists.detail(artist[1], board);
    if (!a) return send(res, 404, { error: 'not_found' });
    const name = new RegExp(`(^|[^\\p{L}])${a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'iu');
    const now = Date.now();
    const shows = liveEvents
      .knownEvents()
      .filter((e) => Date.parse(e.starts_at) > now && !/tribute|cover|karaoke/i.test(e.title) && name.test(`${e.artist ?? ''} ${e.title}`))
      .sort((x, y) => (x.starts_at < y.starts_at ? -1 : 1));
    return send(res, 200, { ...a, shows });
  }

  if (p.startsWith('/api/movies')) {
    if (!movies.configured()) return send(res, 503, { error: 'not_configured' });
    const one = /^\/api\/movies\/(tmdb-\d+)$/.exec(p);
    if (one) {
      const m = await movies.detail(one[1]);
      return m ? send(res, 200, m) : send(res, 404, { error: 'not_found' });
    }
    if (q) return send(res, 200, { items: await movies.search(q) });
    return send(res, 200, await movies.home());
  }

  if (p === '/api/places/photo') {
    if (!places.configured()) return send(res, 503, { error: 'not_configured' });
    const to = await places.photoUrl(url.searchParams.get('name') ?? '', url.searchParams.get('w'));
    if (!to) return send(res, 404, { error: 'not_found' });
    res.statusCode = 302;
    res.setHeader('Location', to);
    res.setHeader('Cache-Control', 'public, max-age=43200');
    return res.end();
  }

  if (p.startsWith('/api/places')) {
    if (!places.configured()) return send(res, 503, { error: 'not_configured' });
    if (p === '/api/places/autocomplete') return send(res, 200, { items: q.length >= 2 ? await places.autocomplete(q, lat, lng) : [] });
    if (p === '/api/places/search') {
      if (!q || !Number.isFinite(lat) || !Number.isFinite(lng)) return send(res, 400, { error: 'q_lat_lng_required' });
      return send(res, 200, { items: await places.search(q, lat, lng, origin) });
    }
    const menu = /^\/api\/places\/([\w-]+)\/menu$/.exec(p);
    if (menu) return send(res, 200, await places.menuPhotos(menu[1], { maps: url.searchParams.get('maps') !== '0' }));
    const one = /^\/api\/places\/([\w-]+)$/.exec(p);
    if (one) return send(res, 200, await places.detail(one[1], lat, lng, origin));
    const section = url.searchParams.get('section') ?? '';
    const city = (url.searchParams.get('city') ?? '').trim();
    if (!places.KINDS[section]) return send(res, 400, { error: 'unknown_section' });
    return send(res, 200, { items: await places.list(section, lat, lng, origin, city) });
  }

  if (p === '/api/meme-templates') return send(res, 200, { items: await memeTemplates() });
  if (p === '/api/memes/trending') return send(res, 200, { items: await memes.trending() });

  return send(res, 404, { error: 'not_found' });
}

async function handle(req, res) {
  try {
    await route(req, res);
  } catch (err) {
    console.warn('[api]', req.url, err.message);
    if (!res.headersSent) send(res, 502, { error: 'upstream_failed' });
  }
}

module.exports = { handle };
