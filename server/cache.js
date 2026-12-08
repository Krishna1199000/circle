/**
 * Small key → value cache for the dev-server API: in memory, mirrored to node_modules/.cache, and
 * (for `cached()`, the one external paid APIs use) backed by Supabase so it survives what the local
 * disk doesn't: a Render redeploy, or — on the free plan — the service going to sleep from
 * inactivity and a request waking it back up fresh. Without that, every such reset would force the
 * next request for anything to re-fetch (and for Google Places, re-bill) from scratch.
 */
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'node_modules', '.cache', 'circle-api.json');

let store = {};
try {
  store = JSON.parse(fs.readFileSync(FILE, 'utf8'));
} catch {
  // first run
}

let saveTimer = null;
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(path.dirname(FILE), { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(store));
    } catch (err) {
      console.warn('[api] could not write cache:', err.message);
    }
  }, 500);
}

const inflight = new Map();

// ── the durable (Postgres) layer ─────────────────────────────────
// Service-role REST calls to Supabase, same pattern as places.js's saveVenues. Never throws: a
// durable-cache miss or error just falls through to re-fetching, same as before this existed.
const SUPA_URL = process.env.EXPO_PUBLIC_SUPABASE_URL;
const SUPA_KEY = process.env.SUPABASE_SECRET_KEY;
const durable = () => Boolean(SUPA_URL && SUPA_KEY);

async function dbRead(key, ttlMs) {
  if (!durable()) return null;
  try {
    const res = await fetch(`${SUPA_URL}/rest/v1/api_cache?key=eq.${encodeURIComponent(key)}&select=value,updated_at`, {
      headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}` },
    });
    if (!res.ok) return null;
    const [row] = await res.json();
    if (!row) return null;
    const at = new Date(row.updated_at).getTime();
    if (!Number.isFinite(at) || Date.now() - at >= ttlMs) return null;
    return { at, value: row.value };
  } catch {
    return null;
  }
}

/** Fire-and-forget: never slows down or fails the request that triggered it. */
function dbWrite(key, value) {
  if (!durable()) return;
  fetch(`${SUPA_URL}/rest/v1/api_cache?on_conflict=key`, {
    method: 'POST',
    headers: { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }),
  }).catch((err) => console.warn('[api] durable cache write failed:', key, err.message));
}

/**
 * Returns the cached value for `key` if younger than `ttlMs`, else loads (once, even if asked twice).
 * Stale-while-revalidate: an expired value is still returned straight away while a fresh one loads in
 * the background, so nobody waits on a slow upstream once something has been cached.
 *
 * Checks memory first (fast), then — only on a cold miss, e.g. right after a redeploy or a free-tier
 * wake-up — the durable store, before paying to call `load()` again.
 */
async function cached(key, ttlMs, load) {
  const hit = store[key];
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  if (hit && hit.value !== undefined && hit.value !== null) {
    if (!inflight.has(key)) refresh(key, load).catch((err) => console.warn('[api] refresh failed:', key, err.message));
    return hit.value;
  }
  const remote = await dbRead(key, ttlMs);
  if (remote) {
    store[key] = remote;
    save();
    return remote.value;
  }
  return refresh(key, load);
}

function refresh(key, load) {
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    try {
      const value = await load();
      store[key] = { at: Date.now(), value };
      save();
      dbWrite(key, value);
      return value;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, p);
  return p;
}

function peek(key) {
  return store[key]?.value;
}

/** Store a value as-is (no loader), e.g. "tried this already". */
function remember(key, value) {
  store[key] = { at: Date.now(), value };
  save();
}

/** A value stored within the last `ttlMs`, else undefined. */
function recall(key, ttlMs) {
  const hit = store[key];
  return hit && Date.now() - hit.at < ttlMs ? hit.value : undefined;
}

const HOUR = 60 * 60 * 1000;

module.exports = { cached, peek, remember, recall, HOUR };
