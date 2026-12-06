/**
 * Circle's API as a standalone server, for the installed app (APK / App Store builds), which has no Expo
 * dev server to talk to. Same routes as in development (server/api.js): live data and server functions.
 *
 *   Local:   node --env-file=.env server/index.js          (or: npm run api)
 *   Hosted:  set the variables from .env.example on the host, start with `node server/index.js`
 *
 * The app finds it through EXPO_PUBLIC_API_URL (set in eas.json for builds).
 */
const http = require('http');
const api = require('./api');

const PORT = Number(process.env.PORT) || 8787;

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
  if (req.url.startsWith('/api/')) return api.handle(req, res);
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'not_found' }));
});

server.listen(PORT, () => console.log(`[circle-api] listening on :${PORT}`));
