/**
 * Circle's API as a standalone server, for the installed app (APK / App Store builds), which has no Expo
 * dev server to talk to. Same routes as in development (server/api.js): live data and server functions.
 *
 *   Local:   node --env-file=.env server/index.js          (or: npm run api)
 *   Hosted:  set the variables from .env.example on the host, start with `node server/index.js`
 *
 * The app finds it through EXPO_PUBLIC_API_URL (set in eas.json for builds).
 *
 * Built to stay up on launch day: one bad upstream answer never takes the process down, slow clients
 * can't hold sockets forever, and a per-address limit stops a runaway loop (or someone scripting the
 * search endpoint, which bills Google per new query) from starving everyone else.
 */
const http = require('http');
const api = require('./api');

const PORT = Number(process.env.PORT) || 8787;

// ── Per-address rate limit (in memory; one instance) ──────────────
// Generous on purpose: Indian mobile networks put many phones behind one address (carrier NAT).
const WINDOW_MS = 60_000;
const LIMITS = { default: 900, search: 60 };
const hits = new Map();

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}

function limited(req) {
  const bucket = /^\/api\/(places\/(search|autocomplete)|events\?q=)/.test(req.url) || /[?&]q=/.test(req.url) ? 'search' : 'default';
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.start > WINDOW_MS) {
    hits.set(key, { start: now, n: 1 });
    return false;
  }
  h.n += 1;
  return h.n > LIMITS[bucket];
}

// Forget old windows so the map can't grow without bound
setInterval(() => {
  const now = Date.now();
  for (const [k, h] of hits) if (now - h.start > WINDOW_MS) hits.delete(k);
}, WINDOW_MS).unref();

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    return res.end();
  }
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, service: 'circle-api' }));
  }
  if (req.url.startsWith('/api/')) {
    if (limited(req)) {
      res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '30', 'Access-Control-Allow-Origin': '*' });
      return res.end(JSON.stringify({ error: 'rate_limited' }));
    }
    return api.handle(req, res);
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

// Render's proxy keeps connections open for a while: stay open a little longer than it does, so it
// never sends a request down a socket we just closed (that shows up as random 502s under load)
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
// A request that hasn't finished in 45 s is dropped instead of holding a socket
server.requestTimeout = 45_000;

server.listen(PORT, () => console.log(`[circle-api] listening on :${PORT}`));

// A background refresh that fails must never crash the server for everyone
process.on('unhandledRejection', (err) => {
  console.warn('[circle-api] unhandled rejection:', err instanceof Error ? err.message : err);
});
process.on('uncaughtException', (err) => {
  // State may be broken: log, finish what's in flight, and let the host restart us
  console.error('[circle-api] uncaught exception:', err);
  server.close(() => process.exit(1));
  setTimeout(() => process.exit(1), 5_000).unref();
});

// Deploys send SIGTERM: stop taking new requests, finish the open ones
process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 8_000).unref();
});
