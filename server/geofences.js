/**
 * Real outlines for venues, so "who's here" follows the building instead of a 60 m circle that spills
 * into the street and the bar next door. Source: OpenStreetMap building footprints via the Overpass API
 * (free, no key). For each venue still on a circle, the building that contains its point (or the nearest
 * one within 20 m) becomes its geofence, buffered 8 m for GPS error at the walls. Huge buildings (malls,
 * hotels) are skipped: their outline would be looser than the circle.
 *
 * Runs on server start and every 6 hours, a venue at a time (Overpass asks for gentle use).
 */
const { recall, remember, HOUR } = require('./cache');

// Public Overpass servers, tried in order (the main one is often overloaded)
const MIRRORS = ['https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const MIN_AREA = 60; // m²
const MAX_AREA = 6000; // m², about 75 × 80 m
const NEAREST_M = 20;
const PAUSE_MS = 1500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Metres east/north of (lat0, lng0): good enough at building scale. */
function local(lat0, lng0) {
  const k = Math.cos((lat0 * Math.PI) / 180) * 111320;
  return (p) => [(p.lon - lng0) * k, (p.lat - lat0) * 111320];
}

function area(pts) {
  let s = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) s += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  return Math.abs(s / 2);
}

function contains(pts, [x, y]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function edgeDistance(pts, [x, y]) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[j];
    const [bx, by] = pts[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

/** The building outline for a point, as a GeoJSON Polygon, or null. */
async function outlineFor(lat, lng) {
  const query = `[out:json][timeout:20];way(around:${NEAREST_M + 15},${lat},${lng})["building"];out geom;`;
  let body = null;
  for (const mirror of MIRRORS) {
    try {
      const res = await fetch(mirror, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'circle-app' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) continue;
      const json = await res.json().catch(() => null);
      if (json && Array.isArray(json.elements)) {
        body = json;
        break;
      }
    } catch {
      // next mirror
    }
  }
  if (!body) throw new Error('overpass busy');
  const toLocal = local(lat, lng);
  const candidates = (body.elements ?? [])
    .filter((e) => Array.isArray(e.geometry) && e.geometry.length >= 4)
    .map((e) => {
      const ring = e.geometry;
      const pts = ring.map(toLocal);
      const a = area(pts);
      const inside = contains(pts, [0, 0]);
      return { ring, a, inside, d: inside ? 0 : edgeDistance(pts, [0, 0]) };
    })
    .filter((c) => c.a >= MIN_AREA && c.d <= NEAREST_M)
    .sort((x, y) => Number(y.inside) - Number(x.inside) || x.d - y.d || x.a - y.a);
  const pick = candidates[0];
  if (!pick || pick.a > MAX_AREA) return null;
  const coords = pick.ring.map((p) => [p.lon, p.lat]);
  const [f, l] = [coords[0], coords[coords.length - 1]];
  if (f[0] !== l[0] || f[1] !== l[1]) coords.push(f);
  return { type: 'Polygon', coordinates: [coords] };
}

async function supa(path, body) {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const res = await fetch(`${url}/rest/v1/rpc/${path}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} ${res.status}: ${await res.text()}`);
  return res.json();
}

let running = false;

/** Outline every venue still on a circle (each venue is tried once a week). Returns counts. */
async function run(limit = 200) {
  if (running || !process.env.EXPO_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return null;
  running = true;
  const stats = { checked: 0, outlined: 0, none: 0 };
  try {
    const venues = await supa('venues_needing_outline', { max_rows: limit });
    for (const v of venues) {
      // A venue with no usable building isn't asked again for a week
      if (recall(`geofence:none:${v.id}`, 7 * 24 * HOUR)) continue;
      stats.checked++;
      try {
        const shape = await outlineFor(v.lat, v.lng);
        if (shape && (await supa('set_venue_geofence', { venue: v.id, geojson: JSON.stringify(shape), buffer_m: 8, src: 'osm' }))) {
          stats.outlined++;
        } else {
          stats.none++;
          remember(`geofence:none:${v.id}`, true);
        }
      } catch (err) {
        if (/busy/.test(err.message)) await sleep(15_000);
        else console.warn('[geofences]', v.name, err.message);
      }
      await sleep(PAUSE_MS);
    }
  } finally {
    running = false;
  }
  return stats;
}

setTimeout(() => run().then((s) => s && console.log('[geofences]', s)).catch((e) => console.warn('[geofences]', e.message)), 20_000).unref?.();
setInterval(() => run().catch((e) => console.warn('[geofences]', e.message)), 6 * HOUR).unref?.();

module.exports = { run, outlineFor };
