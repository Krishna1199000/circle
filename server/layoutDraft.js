/**
 * POST /api/clubs/layout-draft  { venue, image }  →  { width, height, shapes, tables }
 *
 * A club's staff photograph their floor plan (a fire-exit plan on the wall works well), upload it to the
 * club-media bucket, and Claude turns it into a first draft of the booking map: stage, bar, dance floor,
 * entry, and every table with a label and seat count. Staff then fix it up in the layout editor; nothing
 * is saved here.
 *
 * Needs ANTHROPIC_API_KEY on the server (answers 503 not_configured without it). Only a club's owner or
 * manager may ask (checked with their own Supabase session), at most DAILY_LIMIT times a day each.
 *
 * `@anthropic-ai/sdk` is a server/-only dependency (server/package.json), not a root one. metro.config.js
 * requires server/api.js (for the dev-server /api/* middleware), and the root web build (`expo export`)
 * runs with only the root node_modules — so the require stays lazy, inside claude(), never at module load,
 * or a build that never calls this endpoint still fails to resolve the module.
 */
const W = 1000;
const H = 700;
const DAILY_LIMIT = 15;
const SHAPE_KINDS = ['stage', 'dj', 'dancefloor', 'bar', 'entry', 'wall', 'lounge', 'label'];
const TABLE_KINDS = ['table', 'booth', 'vip', 'bar'];

const configured = () => Boolean(process.env.ANTHROPIC_API_KEY);
let client = null;
const claude = () => (client ??= new (require('@anthropic-ai/sdk').Anthropic)());

const box = {
  x: { type: 'number', description: `left edge, 0–${W}` },
  y: { type: 'number', description: `top edge, 0–${H}` },
  w: { type: 'number', description: 'width' },
  h: { type: 'number', description: 'height' },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['readable', 'shapes', 'tables'],
  properties: {
    readable: { type: 'boolean', description: 'false if the image is not a floor plan or layout of a venue' },
    shapes: {
      type: 'array',
      description: 'Fixed parts of the room that cannot be booked',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'label', 'x', 'y', 'w', 'h'],
        properties: { kind: { type: 'string', enum: SHAPE_KINDS }, label: { type: 'string' }, ...box },
      },
    },
    tables: {
      type: 'array',
      description: 'Every bookable table, booth or VIP area',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['label', 'kind', 'shape', 'seats', 'zone', 'x', 'y', 'w', 'h'],
        properties: {
          label: { type: 'string', description: 'Short label as printed on the plan, else T1, T2…' },
          kind: { type: 'string', enum: TABLE_KINDS },
          shape: { type: 'string', enum: ['rect', 'round'] },
          seats: { type: 'integer', description: 'How many people it seats (best guess)' },
          zone: { type: 'string', description: 'Area name, e.g. "Main floor", "Mezzanine", or ""' },
          ...box,
        },
      },
    },
  },
};

const PROMPT = `This is a photo or drawing of a nightclub, bar or lounge floor plan. Turn it into a top-down map for a table-booking screen.

Canvas: ${W} wide × ${H} tall, origin at the top-left, y grows downward. Fit the whole plan into the canvas keeping its proportions, and keep things where they are relative to each other.

- shapes: the stage or DJ booth, dance floor, bars, entrances/exits, walls worth drawing, and lounge areas. Label each in a few words ("Main bar", "Entry").
- tables: every table, booth and VIP section a guest could book. Use the labels printed on the plan; if there are none, number them T1, T2… left to right, top to bottom. Round tables get shape "round". Estimate seats from the drawing (a booth usually seats 6–8, a small round table 2–4).
- Things must not overlap. A table is usually 40–90 units across.
- If the image isn't a floor plan at all, set readable to false and return empty lists.`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));

function tidyBox(o) {
  const w = clamp(o.w, 12, W);
  const h = clamp(o.h, 12, H);
  return { x: Math.round(clamp(o.x, 0, W - w)), y: Math.round(clamp(o.y, 0, H - h)), w: Math.round(w), h: Math.round(h) };
}

/** Keeps only what the layout editor and club_save_layout accept. */
function tidy(out) {
  const shapes = (out.shapes ?? [])
    .filter((s) => SHAPE_KINDS.includes(s.kind))
    .slice(0, 60)
    .map((s, i) => ({ id: `s${i + 1}`, kind: s.kind, label: String(s.label ?? '').slice(0, 30), ...tidyBox(s) }));
  const seen = new Set();
  const tables = [];
  for (const t of out.tables ?? []) {
    if (tables.length >= 150) break;
    let label = String(t.label ?? '').trim().slice(0, 12) || `T${tables.length + 1}`;
    if (seen.has(label.toUpperCase())) label = `T${tables.length + 1}`;
    if (seen.has(label.toUpperCase())) continue;
    seen.add(label.toUpperCase());
    const seats = Math.round(clamp(t.seats, 1, 50));
    tables.push({
      label,
      kind: TABLE_KINDS.includes(t.kind) ? t.kind : 'table',
      shape: t.shape === 'round' ? 'round' : 'rect',
      zone: String(t.zone ?? '').slice(0, 30),
      seats_min: Math.max(1, Math.min(seats, Math.ceil(seats / 2))),
      seats_max: seats,
      min_spend: 0,
      rotation: 0,
      ...tidyBox(t),
    });
  }
  return { width: W, height: H, shapes, tables };
}

// ── who's asking ─────────────────────────────────────────────
async function rpcAs(token, fn, body) {
  const res = await fetch(`${process.env.EXPO_PUBLIC_SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  return res.ok ? res.json() : null;
}

const uses = new Map(); // `${token-subject}:${day}` → count
function subjectOf(token) {
  try {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub ?? null;
  } catch {
    return null;
  }
}

const readJson = (req, max = 16_384) =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) {
        reject(new Error('too_large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString() || '{}'));
      } catch {
        reject(new Error('bad_json'));
      }
    });
    req.on('error', reject);
  });

/** Returns [status, body]. */
async function handle(req) {
  if (req.method !== 'POST') return [405, { error: 'method_not_allowed' }];
  if (!configured()) return [503, { error: 'not_configured' }];
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  const sub = token && subjectOf(token);
  if (!sub) return [401, { error: 'not_signed_in' }];

  let body;
  try {
    body = await readJson(req);
  } catch (err) {
    return [400, { error: err.message }];
  }
  const venue = String(body.venue ?? '');
  const image = String(body.image ?? '');
  const bucket = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/club-media/${venue}/`;
  if (!/^[0-9a-f-]{36}$/i.test(venue) || !image.startsWith(bucket)) return [400, { error: 'invalid_image' }];

  // Their own session decides: club_home says whether they may edit this club's layout
  const home = await rpcAs(token, 'club_home', { venue });
  if (!home?.can_edit) return [403, { error: 'not_your_club' }];

  const key = `${sub}:${new Date().toISOString().slice(0, 10)}`;
  const used = uses.get(key) ?? 0;
  if (used >= DAILY_LIMIT) return [429, { error: 'rate_limited' }];
  uses.set(key, used + 1);
  if (uses.size > 5000) uses.clear();

  const response = await claude()
    .beta.messages.stream({
      model: 'claude-opus-5-5',
      max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'url', url: image } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    })
    .finalMessage();

  if (response.stop_reason === 'refusal') return [422, { error: 'unreadable' }];
  if (response.stop_reason === 'max_tokens') return [422, { error: 'too_complex' }];
  const text = response.content.find((b) => b.type === 'text')?.text ?? '';
  let out;
  try {
    out = JSON.parse(text);
  } catch {
    return [502, { error: 'upstream_failed' }];
  }
  if (!out.readable) return [422, { error: 'unreadable' }];
  return [200, tidy(out)];
}

module.exports = { handle, configured, tidy };
