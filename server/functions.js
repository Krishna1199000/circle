/**
 * Runs the Supabase Edge Functions in supabase/functions/* inside this API server, unchanged, until they're
 * deployed to Supabase (`supabase functions deploy`). Same code, same checks: each function authenticates
 * the caller from their JWT itself.
 *
 *   POST /api/fn/<name>     e.g. claim-badge, open-snap, delete-account, memories
 *
 * A tiny Deno shim covers what they use: Deno.serve (captures the handler) and Deno.env.get (mapped onto
 * this server's .env names). TypeScript is transpiled on load with the project's own compiler.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const ROOT = path.join(__dirname, '..', 'supabase', 'functions');
/** Functions the app calls directly. Internal ones (push, media-cleanup) stay database-triggered. */
const PUBLIC = new Set(['claim-badge', 'open-snap', 'delete-account', 'memories', 'sync-venues', 'check-photo']);

const ENV = {
  SUPABASE_URL: () => process.env.EXPO_PUBLIC_SUPABASE_URL,
  SUPABASE_ANON_KEY: () => process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: () => process.env.SUPABASE_SECRET_KEY,
};

// supabase-js sets up Realtime on creation; Node 20 has no global WebSocket
if (!globalThis.WebSocket) {
  try {
    globalThis.WebSocket = require('ws');
  } catch {
    // Node 22+ has one
  }
}

let captured = null;
globalThis.Deno = globalThis.Deno ?? {
  env: { get: (k) => (ENV[k] ? ENV[k]() : process.env[k]) },
  serve: (handler) => {
    captured = handler;
  },
};

const modules = new Map();
function load(file) {
  if (modules.has(file)) return modules.get(file).exports;
  const src = fs.readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: file,
  });
  const module = { exports: {} };
  modules.set(file, module);
  const localRequire = (spec) => {
    if (spec.startsWith('jsr:@supabase/supabase-js') || spec.startsWith('npm:@supabase/supabase-js')) return require('@supabase/supabase-js');
    if (spec.startsWith('.')) return load(path.resolve(path.dirname(file), spec));
    return require(spec);
  };
  new Function('exports', 'require', 'module', '__filename', '__dirname', outputText)(module.exports, localRequire, module, file, path.dirname(file));
  return module.exports;
}

const handlers = new Map();
function handlerFor(name) {
  if (handlers.has(name)) return handlers.get(name);
  const file = path.join(ROOT, name, 'index.ts');
  if (!PUBLIC.has(name) || !fs.existsSync(file)) return null;
  captured = null;
  load(file);
  handlers.set(name, captured);
  return captured;
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });

async function handle(req, res, name) {
  const fn = handlerFor(name);
  if (!fn) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'not_found' }));
  }
  const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  const request = new Request(`http://localhost/functions/v1/${name}`, { method: req.method, headers, body });
  const response = await fn(request);
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(Buffer.from(await response.arrayBuffer()));
}

module.exports = { handle };
