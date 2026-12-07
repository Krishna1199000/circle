/** Small key → value cache for the dev-server API: in memory, mirrored to node_modules/.cache. */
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

/**
 * Returns the cached value for `key` if younger than `ttlMs`, else loads (once, even if asked twice).
 * Stale-while-revalidate: an expired value is still returned straight away while a fresh one loads in
 * the background, so nobody waits on a slow upstream once something has been cached.
 */
async function cached(key, ttlMs, load) {
  const hit = store[key];
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  if (hit && hit.value !== undefined && hit.value !== null) {
    if (!inflight.has(key)) refresh(key, load).catch((err) => console.warn('[api] refresh failed:', key, err.message));
    return hit.value;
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
