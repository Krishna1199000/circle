/* eslint-disable @typescript-eslint/no-explicit-any -- the demo backend stands in for untyped PostgREST rows and RPC payloads */
/**
 * In-memory stand-in for the Supabase client, used in demo mode (no EXPO_PUBLIC_SUPABASE_URL).
 * It implements only the calls the app makes, returning the same shapes as the real SQL functions,
 * so every screen works unchanged. Nothing is persisted.
 */
import type { Session } from '@supabase/supabase-js';
import type { BadgeData } from '@/ui/Badge';
import * as seed from './seed';
import { CREATORS, GAME_CHAT, LIVE_CHAT_POOL, LIVE_HOST_REPLIES } from './catalog';
import { featureRpcs, freshFeatureState, verifyCheckIn, type DemoContext, type FeatureState } from './features';
import { gameById, socialRpcs } from './social';

type Row = Record<string, any>;
type Result = { data: any; error: { message: string; status?: number } | null };

const ME = seed.ME;
const PEOPLE = new Map(seed.PEOPLE.map((p) => [p.id, p]));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const now = () => new Date().toISOString();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const latency = () => wait(120 + Math.random() * 180);
let seq = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${(seq++).toString(36)}`;
const ok = (data: unknown): Result => ({ data, error: null });
const fail = (message: string): Result => ({ data: null, error: { message } });

// ─────────────────────────────────────────────────────────────
// World state
// ─────────────────────────────────────────────────────────────
interface World {
  tables: Record<string, Row[]>;
  connections: Set<string>;
  outgoing: Set<string>;
  blocked: Set<string>;
  incoming: Row[];
  stories: Row[];
  storyViews: Set<string>;
  snaps: Row[];
  myBadges: BadgeData[];
  features: FeatureState;
  /** When each outgoing request was sent */
  sentAt: Map<string, string>;
  /** Requests you sent that were accepted (id → when) */
  acceptedSent: Map<string, string>;
}

const localFiles = new Map<string, string>();

function buildWorld(mode: 'member' | 'new', email: string, personaKey: seed.PersonaKey = 'aarav'): World {
  const member = mode === 'member';
  const persona = seed.PERSONAS[personaKey];
  const P = persona.profile;
  const me: Row = {
    id: ME,
    email,
    first_name: member ? P.first_name : null,
    full_name: member ? P.full_name : null,
    dob: member ? P.dob : null,
    gender: member ? P.gender : null,
    interested_in: member ? P.interested_in : [],
    city: member ? P.city : null,
    bio: member ? P.bio : null,
    ghost_mode: false,
    show_at_venues: true,
    username: member ? P.username : null,
    instagram_handle: member ? P.instagram_handle : null,
    onboarding_completed: member,
    plan: 'free',
  };

  const conversations: Row[] = [];
  const messages: Row[] = [];
  const reactions: Row[] = [];
  for (const chat of seed.CHATS) {
    const convId = `conv-${chat.with}`;
    conversations.push({ id: convId, user_id: chat.with, created_at: seed.minutesAgo(60 * 48) });
    for (const m of chat.messages) {
      const id = newId('msg');
      const created = seed.minutesAgo(m.ago);
      messages.push({
        id,
        conversation_id: convId,
        sender_id: m.from === 'me' ? ME : chat.with,
        type: m.share ? 'share' : 'text',
        body: m.share ?? m.body ?? null,
        media_path: null,
        created_at: created,
        read_at: m.read ? created : null,
      });
      if (m.reaction) reactions.push({ message_id: id, user_id: chat.with, emoji: m.reaction, created_at: created });
    }
  }

  for (const a of persona.accepted) {
    if (!conversations.some((c) => c.user_id === a.to)) conversations.push({ id: `conv-${a.to}`, user_id: a.to, created_at: seed.minutesAgo(a.ago) });
  }

  return {
    tables: {
      profiles: [me],
      profile_photos: member
        ? P.photos.map((p, i) => ({ id: newId('photo'), user_id: ME, storage_path: p, position: i }))
        : [],
      onboarding_questions: seed.QUESTIONS.map((q) => ({ ...q, active: true })),
      user_answers: [],
      conversations,
      messages,
      message_reactions: reactions,
    },
    connections: new Set([...seed.CONNECTED, ...persona.accepted.map((a) => a.to)]),
    outgoing: new Set(persona.sent.map((r) => r.to)),
    blocked: new Set(),
    incoming: clone(persona.incoming),
    stories: clone(seed.STORIES),
    storyViews: new Set(),
    snaps: clone(seed.SNAPS),
    myBadges: member ? clone(P.badges) : [],
    features: freshFeatureState(member),
    sentAt: new Map(persona.sent.map((r) => [r.to, seed.minutesAgo(r.ago)])),
    acceptedSent: new Map(persona.accepted.map((r) => [r.to, seed.minutesAgo(r.ago)])),
  };
}

let world: World = buildWorld('new', '');

const me = () => world.tables.profiles[0];
const myPhotos = () =>
  world.tables.profile_photos.filter((p) => p.user_id === ME).sort((a, b) => a.position - b.position);

// ─────────────────────────────────────────────────────────────
// Realtime
// ─────────────────────────────────────────────────────────────
interface Listener {
  kind: 'postgres_changes' | 'broadcast';
  table?: string;
  event?: string;
  filter?: [string, string];
  cb: (payload: any) => void;
}

class DemoChannel {
  listeners: Listener[] = [];
  constructor(readonly topic: string) {}

  on(kind: 'postgres_changes' | 'broadcast', opts: Row, cb: (payload: any) => void) {
    const match = typeof opts.filter === 'string' ? /^(\w+)=eq\.(.+)$/.exec(opts.filter) : null;
    this.listeners.push({
      kind,
      table: opts.table,
      event: opts.event,
      filter: match ? [match[1], match[2]] : undefined,
      cb,
    });
    return this;
  }

  subscribe() {
    channels.add(this);
    if (this.topic.startsWith('live:')) startLiveChat(this);
    if (this.topic.startsWith('game:')) later(this, 1500, 'chat', { body: pick(GAME_CHAT.greet) });
    return this;
  }

  /** The other side of the conversation is simulated: the streamer, or your game opponent, answers. */
  async send(message: Row) {
    const payload = (message.payload ?? {}) as Row;
    if (this.topic.startsWith('live:') && message.event === 'chat') {
      const who = String(payload.name ?? 'you');
      const reply = pick(LIVE_HOST_REPLIES).replace('{name}', who.startsWith('@') ? who : `@${who}`);
      later(this, 1800 + Math.random() * 1500, 'chat', { name: 'Host', body: reply, host: true });
    }
    if (this.topic.startsWith('game:')) {
      if (message.event === 'chat') later(this, 1200 + Math.random() * 1400, 'chat', { body: pick(GAME_CHAT.reply) });
      if (message.event === 'result') {
        const line = payload.winner === 'you' ? pick(GAME_CHAT.win) : payload.winner === 'them' ? pick(GAME_CHAT.lose) : 'close one 😅';
        later(this, 900, 'chat', { body: line });
      }
    }
    return 'ok';
  }
}

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
let simId = 0;

/** Deliver a simulated message to this channel's listeners after a short, human delay. */
function later(ch: DemoChannel, ms: number, event: string, payload: Row) {
  setTimeout(() => {
    if (!channels.has(ch)) return;
    for (const l of ch.listeners) {
      if (l.kind === 'broadcast' && l.event === event) l.cb({ payload: { id: `sim-${++simId}`, ...payload } });
    }
  }, ms);
}

const channels = new Set<DemoChannel>();

// Live streams: viewers chat at a steady, slightly irregular pace while you watch
const liveTimers = new Map<DemoChannel, ReturnType<typeof setTimeout>>();
let liveMsgId = 0;

function startLiveChat(ch: DemoChannel) {
  let i = Math.floor(Math.random() * LIVE_CHAT_POOL.length);
  const tick = () => {
    const [username, body] = LIVE_CHAT_POOL[i++ % LIVE_CHAT_POOL.length];
    const person = seed.PEOPLE.find((p) => p.username === username);
    const connected = !!person && world.connections.has(person.id);
    const name = connected && person ? person.first_name : `${username.charAt(0).toUpperCase()}.`;
    for (const l of ch.listeners) {
      if (l.kind === 'broadcast' && l.event === 'chat') l.cb({ payload: { id: `lc-${++liveMsgId}`, name, body } });
    }
    liveTimers.set(ch, setTimeout(tick, 1400 + Math.random() * 2200));
  };
  liveTimers.set(ch, setTimeout(tick, 600));
}

function stopLiveChat(ch: DemoChannel) {
  const t = liveTimers.get(ch);
  if (t) clearTimeout(t);
  liveTimers.delete(ch);
}

function emitChange(table: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE', row: Row) {
  for (const ch of channels) {
    for (const l of ch.listeners) {
      if (l.kind !== 'postgres_changes' || l.table !== table) continue;
      if (l.event !== '*' && l.event !== eventType) continue;
      if (l.filter && String(row[l.filter[0]]) !== l.filter[1]) continue;
      l.cb({ eventType, new: eventType === 'DELETE' ? {} : { ...row }, old: eventType === 'DELETE' ? { ...row } : {} });
    }
  }
}

function emitBroadcast(topic: string, event: string, payload: Row) {
  for (const ch of channels) {
    if (ch.topic !== topic) continue;
    for (const l of ch.listeners) {
      if (l.kind === 'broadcast' && l.event === event) l.cb({ payload });
    }
  }
}

// The other person "reads" and answers a moment after you write to them
const replying = new Set<string>();
const replyCount = new Map<string, number>();

function scheduleReply(conversationId: string) {
  const conv = world.tables.conversations.find((c) => c.id === conversationId);
  const person = conv ? PEOPLE.get(conv.user_id) : undefined;
  if (!conv || !person || replying.has(conversationId)) return;
  replying.add(conversationId);

  setTimeout(() => {
    for (const m of world.tables.messages) {
      if (m.conversation_id === conversationId && m.sender_id === ME && !m.read_at) {
        m.read_at = now();
        emitChange('messages', 'UPDATE', m);
      }
    }
    emitBroadcast(`chat:${conversationId}`, 'typing', { userId: person.id });
  }, 1400);

  setTimeout(() => {
    const n = replyCount.get(conversationId) ?? 0;
    replyCount.set(conversationId, n + 1);
    const lastMine = world.tables.messages
      .filter((m) => m.conversation_id === conversationId && m.sender_id === ME)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    const row: Row = {
      id: newId('msg'),
      conversation_id: conversationId,
      sender_id: person.id,
      type: 'text',
      body: icebreakerReply(lastMine) ?? person.replies[n % person.replies.length],
      media_path: null,
      created_at: now(),
      read_at: null,
    };
    world.tables.messages.push(row);
    emitChange('messages', 'INSERT', row);
    replying.delete(conversationId);
  }, 4200);
}

/** When you open with an icebreaker, they play along */
function icebreakerReply(m: Row | undefined): string | null {
  if (!m || m.type !== 'share' || typeof m.body !== 'string') return null;
  if (m.body === 'wave') return pick(['👋 hiii', 'omg hi 🫶', 'wave back 👋 so… what’s the move tonight?']);
  if (m.body.startsWith('tot:')) {
    const g = gameById(m.body.slice(4));
    if (!g) return null;
    const choice = Math.random() > 0.5 ? g.a : g.b;
    return pick([`${choice}, no contest 😤 you?`, `easy. ${choice}. defend your answer`, `${choice} every single time`]);
  }
  if (m.body.startsWith('meme:')) return pick(['LMAOOO 💀', 'this is literally me', 'sending this to everyone 😭']);
  return null;
}

// ─────────────────────────────────────────────────────────────
// Table queries (the subset of PostgREST the app uses)
// ─────────────────────────────────────────────────────────────
class Query implements PromiseLike<Result> {
  private filters: ((r: Row) => boolean)[] = [];
  private op: 'select' | 'insert' | 'update' | 'delete' | 'upsert' = 'select';
  private rows: Row[] = [];
  private patch: Row = {};
  private sort?: { col: string; asc: boolean };
  private max?: number;
  private mode: 'many' | 'single' | 'maybe' = 'many';
  private conflict: string[] = [];

  constructor(private readonly table: string) {}

  select(_columns?: string) {
    return this;
  }
  eq(col: string, value: unknown) {
    this.filters.push((r) => r[col] === value);
    return this;
  }
  neq(col: string, value: unknown) {
    this.filters.push((r) => r[col] !== value);
    return this;
  }
  in(col: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[col]));
    return this;
  }
  lt(col: string, value: string) {
    this.filters.push((r) => String(r[col]) < value);
    return this;
  }
  is(col: string, value: null) {
    this.filters.push((r) => (r[col] ?? null) === value);
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.sort = { col, asc: opts?.ascending ?? true };
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  single() {
    this.mode = 'single';
    return this;
  }
  maybeSingle() {
    this.mode = 'maybe';
    return this;
  }
  insert(rows: Row | Row[]) {
    this.op = 'insert';
    this.rows = Array.isArray(rows) ? rows : [rows];
    return this;
  }
  update(patch: Row) {
    this.op = 'update';
    this.patch = patch;
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  upsert(rows: Row | Row[], opts?: { onConflict?: string }) {
    this.op = 'upsert';
    this.rows = Array.isArray(rows) ? rows : [rows];
    this.conflict = opts?.onConflict?.split(',') ?? ['id'];
    return this;
  }

  then<T1 = Result, T2 = never>(
    onfulfilled?: ((value: Result) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return latency()
      .then(() => this.run())
      .then(onfulfilled, onrejected);
  }

  private table_(): Row[] {
    world.tables[this.table] ??= [];
    return world.tables[this.table];
  }

  private matches(r: Row) {
    return this.filters.every((f) => f(r));
  }

  private decorate(r: Row): Row {
    if (this.table === 'messages') {
      return {
        ...r,
        message_reactions: world.tables.message_reactions
          .filter((x) => x.message_id === r.id)
          .map((x) => ({ user_id: x.user_id, emoji: x.emoji })),
      };
    }
    return { ...r };
  }

  private shape(rows: Row[]): Result {
    if (this.mode === 'single') return rows.length === 1 ? ok(rows[0]) : fail('not_found');
    if (this.mode === 'maybe') return ok(rows[0] ?? null);
    return ok(rows);
  }

  private add(row: Row): Row {
    const full: Row = { id: newId(this.table), created_at: now(), ...row };
    this.table_().push(full);
    emitChange(this.table, 'INSERT', full);
    if (this.table === 'messages' && full.sender_id === ME) scheduleReply(full.conversation_id);
    return full;
  }

  private run(): Result {
    const table = this.table_();

    if (this.op === 'insert') {
      const added = this.rows.map((r) => this.add(r));
      return this.shape(added.map((r) => this.decorate(r)));
    }

    if (this.op === 'upsert') {
      const out = this.rows.map((r) => {
        const existing = table.find((t) => this.conflict.every((c) => t[c] === r[c]));
        if (existing) {
          Object.assign(existing, r);
          emitChange(this.table, 'UPDATE', existing);
          return existing;
        }
        return this.add(r);
      });
      return this.shape(out);
    }

    const matched = table.filter((r) => this.matches(r));

    if (this.op === 'update') {
      for (const r of matched) {
        Object.assign(r, this.patch);
        emitChange(this.table, 'UPDATE', r);
      }
      return this.shape(matched);
    }

    if (this.op === 'delete') {
      world.tables[this.table] = table.filter((r) => !matched.includes(r));
      for (const r of matched) emitChange(this.table, 'DELETE', r);
      return ok(null);
    }

    let rows = matched;
    if (this.sort) {
      const { col, asc } = this.sort;
      rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
    }
    if (this.max !== undefined) rows = rows.slice(0, this.max);
    return this.shape(rows.map((r) => this.decorate(r)));
  }
}

// ─────────────────────────────────────────────────────────────
// Server functions (same shapes as supabase/migrations)
// ─────────────────────────────────────────────────────────────
const band = (m: number) => (m < 1000 ? '< 1 km' : m < 3000 ? '1–3 km' : m < 5000 ? '3–5 km' : '5+ km');
const initial = (name: string) => name.charAt(0).toUpperCase();
const ageOf = (dob: string | null) => {
  if (!dob) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const t = new Date();
  let a = t.getFullYear() - y;
  if (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d)) a -= 1;
  return a;
};

const requestState = (id: string) =>
  world.outgoing.has(id) ? 'sent' : world.incoming.some((r) => r.from === id) ? 'received' : null;

const nameOf = (userId: string) => (userId === ME ? me().first_name ?? 'You' : PEOPLE.get(userId)?.first_name ?? 'Someone');
const avatarOf = (userId: string) => (userId === ME ? myPhotos()[0]?.storage_path ?? null : PEOPLE.get(userId)?.photos[0] ?? null);
const canSee = (userId: string) => userId === ME || world.connections.has(userId);

function ensureConversation(personId: string) {
  let conv = world.tables.conversations.find((c) => c.user_id === personId);
  if (!conv) {
    conv = { id: `conv-${personId}`, user_id: personId, created_at: now() };
    world.tables.conversations.push(conv);
  }
  return conv.id as string;
}

/** Demo: people you'd vibe with tend to say yes a few seconds later, so "accepted → chat" can be shown. */
function scheduleAccept(personId: string) {
  const p = PEOPLE.get(personId);
  if (!p || p.compatibility < 80) return;
  const startedWith = world;
  setTimeout(() => {
    if (world !== startedWith || !world.outgoing.has(personId)) return;
    connect(personId);
    world.acceptedSent.set(personId, now());
    emitChange('connections', 'INSERT', { user_a: ME, user_b: personId, first_name: p.first_name });
  }, 6000 + Math.random() * 3000);
}

function connect(personId: string) {
  world.connections.add(personId);
  world.outgoing.delete(personId);
  world.incoming = world.incoming.filter((r) => r.from !== personId);
  return ensureConversation(personId);
}

const rpcs: Record<string, (args: Row) => Result> = {
  // ── Onboarding ──
  save_answer: ({ question_key, value }) => {
    const q = world.tables.onboarding_questions.find((x) => x.key === question_key);
    if (!q) return fail('unknown_question');
    let answer = value;
    const field = q.meta?.profile_field as string | undefined;
    if (field === 'dob' && (ageOf(String(value)) ?? 0) < 18) return fail('under_18');
    if (field === 'username') {
      answer = String(value).trim().replace(/^@/, '').toLowerCase();
      const check = extraRpcs().check_username({ username: answer });
      if (!check.data?.available) return fail('username_taken');
      me().username = answer;
    } else if (field === 'instagram_handle') {
      answer = String(value).trim().replace(/^@/, '').toLowerCase();
      if (answer && !/^[a-z0-9._]{1,30}$/.test(answer)) return fail('invalid_handle');
      me().instagram_handle = answer || null;
    } else if (field) {
      me()[field] = typeof value === 'string' ? value.trim() : value;
    }
    const existing = world.tables.user_answers.find((a) => a.question_id === q.id);
    if (existing) existing.answer = answer;
    else world.tables.user_answers.push({ user_id: ME, question_id: q.id, answer });
    return ok(null);
  },
  complete_onboarding: () => {
    if (myPhotos().length < 2) return fail('photos_required');
    me().onboarding_completed = true;
    return ok(null);
  },

  // ── Discovery ──
  nearby_people: ({ radius_m }) =>
    ok(
      seed.PEOPLE.filter(
        (p) => !world.connections.has(p.id) && !world.blocked.has(p.id) && p.distance_m <= (radius_m ?? 5000),
      )
        .sort((a, b) => b.compatibility - a.compatibility || a.distance_m - b.distance_m)
        .map((p) => ({
          user_id: p.id,
          initial: initial(p.first_name),
          age: p.age,
          badges: p.badges.slice(0, 3),
          compatibility: p.compatibility,
          distance_band: band(p.distance_m),
          active_now: p.active,
          request_state: requestState(p.id),
          photo_path: p.photos[0],
        })),
    ),
  current_venue: () =>
    ok([
      {
        ...seed.VENUE,
        people_here: seed.PEOPLE.filter((p) => p.at_venue && !world.blocked.has(p.id)).length,
      },
    ]),
  venue_people: () =>
    ok(
      seed.PEOPLE.filter((p) => p.at_venue && !world.blocked.has(p.id)).map((p) => ({
        user_id: p.id,
        first_name: p.first_name,
        age: p.age,
        badges: p.badges.slice(0, 3),
        compatibility: p.compatibility,
        connected: world.connections.has(p.id),
        request_state: requestState(p.id),
        photo_path: p.photos[0],
      })),
    ),

  // ── The scene: places nearby with verified check-ins, and who's there ──
  scene_places: ({ radius_m }) => {
    const mine = me().gender;
    const first = mine === 'man' ? 'woman' : mine === 'woman' ? 'man' : null;
    return ok(
      seed.PLACES.filter((pl) => pl.distance_m <= (radius_m ?? 5000)).map((pl) => {
        const here = seed.PEOPLE.filter((p) => p.place === pl.id && !world.blocked.has(p.id));
        const people = here
          .map((p) => {
            const connected = world.connections.has(p.id);
            return {
              user_id: p.id,
              initial: initial(p.first_name),
              first_name: connected ? p.first_name : null,
              photo: p.photos[0],
              age: p.age,
              gender: p.gender,
              compatibility: p.compatibility,
              badges: p.badges.slice(0, 2),
              here_min: p.here_min,
              connected,
              request_state: requestState(p.id),
              incoming_request_id: world.incoming.find((r) => r.from === p.id)?.id ?? null,
            };
          })
          .sort(
            (a, b) =>
              Number(b.connected) - Number(a.connected) ||
              (first ? Number(b.gender === first) - Number(a.gender === first) : 0) ||
              b.compatibility - a.compatibility,
          );
        return {
          id: pl.id,
          name: pl.name,
          kind: pl.kind,
          area: pl.area,
          image: pl.image,
          distance_m: pl.distance_m,
          vibe: pl.vibe,
          open_until: pl.open_until,
          here: people.length,
          women: people.filter((p) => p.gender === 'woman').length,
          men: people.filter((p) => p.gender === 'man').length,
          squad_here: people.filter((p) => p.connected).length,
          first_gender: first,
          people,
        };
      }),
    );
  },
  squad_radar: () => {
    const places = new Map(seed.PLACES.map((pl) => [pl.id, pl]));
    return ok(
      [...world.connections]
        .filter((id) => !world.blocked.has(id))
        .map((id) => {
          const p = PEOPLE.get(id)!;
          const pl = p.place ? places.get(p.place) : undefined;
          const spot = seed.SQUAD_SPOTS[id];
          return {
            user_id: id,
            first_name: p.first_name,
            photo: p.photos[0],
            place_id: pl?.id ?? null,
            place_name: pl?.name ?? spot?.name ?? null,
            kind: pl?.kind ?? spot?.kind ?? null,
            area: pl?.area ?? spot?.area ?? null,
            image: pl?.image ?? null,
            distance_m: pl?.distance_m ?? spot?.distance_m ?? null,
            min: pl ? p.here_min : spot?.min ?? null,
            live: !!pl || !!spot?.live,
            crowd: pl ? seed.PEOPLE.filter((x) => x.place === pl.id).length : null,
          };
        })
        .sort((a, b) => Number(b.live) - Number(a.live) || (a.min ?? 9999) - (b.min ?? 9999)),
    );
  },
  requests_overview: () => {
    const places = new Map(seed.PLACES.map((pl) => [pl.id, pl.name]));
    const card = (id: string) => {
      const p = PEOPLE.get(id)!;
      const connected = world.connections.has(id);
      return {
        user_id: id,
        initial: initial(p.first_name),
        first_name: connected ? p.first_name : null,
        photo: p.photos[0],
        age: p.age,
        badges: p.badges.slice(0, 3),
        compatibility: p.compatibility,
        place_name: p.place ? places.get(p.place) ?? null : null,
      };
    };
    const incoming = world.incoming
      .filter((r) => !world.blocked.has(r.from))
      .map((r) => ({ ...card(r.from), id: r.id, note: r.note, created_at: r.created_at }))
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const sent = [
      ...[...world.outgoing].map((id) => ({ ...card(id), status: 'pending' as const, at: world.sentAt.get(id) ?? now(), conversation_id: null })),
      ...[...world.acceptedSent.entries()]
        .filter(([id]) => world.connections.has(id))
        .map(([id, at]) => ({ ...card(id), status: 'accepted' as const, at, conversation_id: ensureConversation(id) })),
    ].sort((a, b) => (a.at < b.at ? 1 : -1));
    return ok({ incoming, sent });
  },
  cancel_request: ({ target_user }) => {
    world.outgoing.delete(target_user);
    world.sentAt.delete(target_user);
    return ok(null);
  },

  // ── Profiles ──
  get_user_view: ({ target }) => {
    if (target === ME) {
      const m = me();
      return ok({
        view: 'full',
        id: ME,
        first_name: m.first_name ?? '',
        full_name: m.full_name,
        age: ageOf(m.dob),
        city: m.city,
        bio: m.bio,
        username: m.username,
        instagram_handle: m.instagram_handle,
        photos: myPhotos().map((p) => p.storage_path),
        badges: world.myBadges,
        is_self: true,
        connected: false,
      });
    }
    const p = PEOPLE.get(target);
    if (!p) {
      // Vlog creators who aren't in the sample neighbourhood: same limited view, first letter only
      const c = Object.values(CREATORS).find((x) => x.id === target);
      if (!c || world.blocked.has(target)) return fail('not_found');
      return ok({
        view: 'limited',
        id: c.id,
        display_name: initial(c.name),
        is_initial: true,
        photos: [c.photo],
        age: null,
        badges: [],
        compatibility: 72,
        distance_band: null,
        request_state: requestState(c.id),
        incoming_request_id: null,
        at_same_venue: false,
      });
    }
    if (world.blocked.has(target)) return fail('not_found');
    if (world.connections.has(target)) {
      return ok({
        view: 'full',
        id: p.id,
        first_name: p.first_name,
        full_name: p.full_name,
        age: p.age,
        city: p.city,
        bio: p.bio || null,
        username: p.username,
        instagram_handle: p.instagram,
        photos: p.photos,
        badges: p.badges,
        is_self: false,
        connected: true,
      });
    }
    return ok({
      view: 'limited',
      id: p.id,
      display_name: p.at_venue ? p.first_name : initial(p.first_name),
      is_initial: !p.at_venue,
      photos: p.photos,
      age: p.age,
      badges: p.badges,
      compatibility: p.compatibility,
      distance_band: band(p.distance_m),
      request_state: requestState(p.id),
      incoming_request_id: world.incoming.find((r) => r.from === p.id)?.id ?? null,
      at_same_venue: p.at_venue,
    });
  },

  // ── Requests & Circle ──
  send_request: ({ target_user }) => {
    if (world.incoming.some((r) => r.from === target_user)) {
      connect(target_user);
      return ok('connected');
    }
    world.outgoing.add(target_user);
    world.sentAt.set(target_user, now());
    scheduleAccept(target_user);
    return ok('sent');
  },
  respond_request: ({ request_id, accept }) => {
    const req = world.incoming.find((r) => r.id === request_id);
    if (!req) return fail('request_closed');
    world.incoming = world.incoming.filter((r) => r.id !== request_id);
    return ok(accept ? connect(req.from) : null);
  },
  incoming_requests: () =>
    ok(
      world.incoming
        .filter((r) => !world.blocked.has(r.from))
        .map((r) => {
          const p = PEOPLE.get(r.from)!;
          return {
            id: r.id,
            from_user: p.id,
            display_name: r.venue ? p.first_name : initial(p.first_name),
            is_initial: !r.venue,
            age: p.age,
            badges: p.badges.slice(0, 3),
            compatibility: p.compatibility,
            note: r.note,
            created_at: r.created_at,
            photo_path: p.photos[0],
          };
        }),
    ),
  circle_people: () =>
    ok(
      [...world.connections].map((id) => {
        const p = PEOPLE.get(id)!;
        return { user_id: id, first_name: p.first_name, full_name: p.full_name, photo_path: p.photos[0], connected_at: now() };
      }),
    ),
  my_conversations: () =>
    ok(
      world.tables.conversations
        .filter((c) => world.connections.has(c.user_id))
        .map((c) => {
          const p = PEOPLE.get(c.user_id)!;
          const msgs = world.tables.messages
            .filter((m) => m.conversation_id === c.id)
            .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
          const last = msgs[0];
          return {
            conversation_id: c.id,
            user_id: p.id,
            first_name: p.first_name,
            photo_path: p.photos[0],
            last_body: last?.body ?? null,
            last_type: last?.type ?? null,
            last_sender: last?.sender_id ?? null,
            last_at: last?.created_at ?? c.created_at,
            unread: msgs.filter((m) => m.sender_id !== ME && !m.read_at).length,
          };
        })
        .sort((a, b) => (a.last_at < b.last_at ? 1 : -1)),
    ),
  conversation_with: ({ other }) =>
    ok(world.connections.has(other) ? ensureConversation(other) : null),
  mark_read: ({ conversation }) => {
    for (const m of world.tables.messages) {
      if (m.conversation_id === conversation && m.sender_id !== ME && !m.read_at) m.read_at = now();
    }
    return ok(null);
  },

  // ── Safety ──
  remove_from_circle: ({ other }) => {
    world.connections.delete(other);
    return ok(null);
  },
  block_user: ({ other }) => {
    world.blocked.add(other);
    world.connections.delete(other);
    world.incoming = world.incoming.filter((r) => r.from !== other);
    return ok(null);
  },
  unblock_user: ({ other }) => {
    world.blocked.delete(other);
    return ok(null);
  },
  blocked_users: () =>
    ok([...world.blocked].map((id) => ({ user_id: id, first_name: PEOPLE.get(id)?.first_name ?? '', blocked_at: now() }))),
  report_user: () => ok(null),

  // ── Snaps & stories ──
  snap_inbox: () =>
    ok(
      world.snaps.map((s) => ({
        snap_id: s.snap_id,
        sender_id: s.sender_id,
        first_name: nameOf(s.sender_id),
        photo_path: avatarOf(s.sender_id),
        media_type: s.media_type,
        created_at: s.created_at,
      })),
    ),
  circle_stories: () => {
    const byUser = new Map<string, Row[]>();
    for (const s of world.stories) {
      if (!canSee(s.user_id)) continue;
      byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);
    }
    const groups = [...byUser.entries()].map(([userId, stories]) => ({
      user_id: userId,
      first_name: nameOf(userId),
      photo_path: avatarOf(userId),
      is_self: userId === ME,
      all_viewed: userId === ME || stories.every((s) => world.storyViews.has(s.id)),
      stories: stories
        .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
        .map((s) => ({ id: s.id, media_key: s.media_key, media_type: s.media_type, created_at: s.created_at })),
    }));
    return ok(
      groups.sort((a, b) => Number(b.is_self) - Number(a.is_self) || Number(a.all_viewed) - Number(b.all_viewed)),
    );
  },
  mark_story_viewed: ({ story }) => {
    world.storyViews.add(story);
    return ok(null);
  },
  send_snap: () => ok(newId('snap')),
  post_story: ({ media_key, story_media_type }) => {
    const id = newId('story');
    world.stories.push({ id, user_id: ME, media_key, media_type: story_media_type, created_at: now() });
    return ok(id);
  },
  report_snap_screenshot: () => ok(null),

  // ── Badges ──
  claimable_places: () => ok(seed.CLAIMABLE),

  // ── Device / location ──
  update_location: () => ok(null),
  register_push_token: () => ok(null),
  unregister_push_token: () => ok(null),
};

// Explore, bookings, parties, games, usernames, check-ins, highlights and vlogs
const ctx: DemoContext = {
  state: () => world.features,
  connected: (id) => world.connections.has(id),
  blocked: (id) => world.blocked.has(id),
  me: () => me(),
  myPhoto: () => myPhotos()[0]?.storage_path ?? null,
  resolveFile: (path) => resolveFile(path),
  addBadge: (badge) => {
    world.myBadges = [badge as BadgeData, ...world.myBadges.filter((b) => b.name !== badge.name)];
  },
  connect: (id) => {
    connect(id);
  },
};
let extra: ReturnType<typeof featureRpcs> | null = null;
const extraRpcs = () => (extra ??= { ...featureRpcs(ctx), ...socialRpcs(ctx, () => world.myBadges) });

const edgeFunctions: Record<string, (body: Row) => Result> = {
  'open-snap': ({ snap_id }) => {
    const snap = world.snaps.find((s) => s.snap_id === snap_id);
    if (!snap) return fail('snap_gone');
    world.snaps = world.snaps.filter((s) => s.snap_id !== snap_id);
    return ok({ url: resolveFile(snap.media_key), media_type: snap.media_type });
  },
  // Check-in verification: within 3 m of the venue's check-in point, venue code, live photo
  'claim-badge': (body) => verifyCheckIn(ctx, body),
  'sync-venues': () => ok({ synced: 0 }),
  'delete-account': () => {
    void auth.signOut();
    return ok({ deleted: true });
  },
};

// ─────────────────────────────────────────────────────────────
// Storage
// ─────────────────────────────────────────────────────────────
/** Demo "uploads" keep the local file and serve it back. */
export function registerDemoFile(path: string, uri: string) {
  localFiles.set(path, uri);
}

function resolveFile(path: string): string {
  return path.startsWith('http') ? path : localFiles.get(path) ?? path;
}

const storageBucket = {
  upload: async (path: string) => {
    await latency();
    return ok({ path });
  },
  createSignedUrl: async (path: string) => ok({ signedUrl: resolveFile(path) }),
  getPublicUrl: (path: string) => ({ data: { publicUrl: resolveFile(path) } }),
  remove: async () => ok([]),
  download: async () => fail('not_available_in_demo'),
  list: async () => ok([]),
};

// ─────────────────────────────────────────────────────────────
// Auth: any email, any 6-digit code
// ─────────────────────────────────────────────────────────────
let session: Session | null = null;
const authListeners = new Set<(event: string, session: Session | null) => void>();

function startSession(mode: 'member' | 'new', email: string, persona: seed.PersonaKey = 'aarav') {
  world = buildWorld(mode, email, persona);
  replyCount.clear();
  session = {
    access_token: 'demo',
    refresh_token: 'demo',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: ME, email, aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: now() },
  } as unknown as Session;
  authListeners.forEach((cb) => cb('SIGNED_IN', session));
}

const auth = {
  getSession: async () => ({ data: { session }, error: null }),
  onAuthStateChange: (cb: (event: string, session: Session | null) => void) => {
    authListeners.add(cb);
    return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } };
  },
  signInWithOtp: async (_args: Row) => {
    await latency();
    return { data: {}, error: null };
  },
  verifyOtp: async ({ email, token }: Row) => {
    await latency();
    if (!/^\d{6}$/.test(String(token))) return { data: { session: null }, error: { message: 'invalid_code', status: 400 } };
    startSession('new', String(email));
    return { data: { session }, error: null };
  },
  signOut: async () => {
    session = null;
    authListeners.forEach((cb) => cb('SIGNED_OUT', null));
    return { error: null };
  },
  startAutoRefresh: () => undefined,
  stopAutoRefresh: () => undefined,
};

/** Profile picker sign-in: straight in as a finished member profile. */
export function demoSignInAsMember(persona: seed.PersonaKey = 'aarav') {
  startSession('member', `${persona}@circle.demo`, persona);
}

// ─────────────────────────────────────────────────────────────
// The client
// ─────────────────────────────────────────────────────────────
export const demoClient = {
  auth,
  from: (table: string) => new Query(table),
  rpc: async (name: string, args?: Row) => {
    await latency();
    const handler = rpcs[name] ?? extraRpcs()[name];
    return handler ? handler(args ?? {}) : fail(`demo: ${name} not implemented`);
  },
  functions: {
    invoke: async (name: string, opts?: { body?: Row }) => {
      await latency();
      const handler = edgeFunctions[name];
      return handler ? handler(opts?.body ?? {}) : fail(`demo: ${name} not implemented`);
    },
  },
  storage: {
    from: (_bucket: string) => storageBucket,
  },
  channel: (topic: string) => new DemoChannel(topic),
  removeChannel: async (ch: DemoChannel) => {
    stopLiveChat(ch);
    channels.delete(ch);
    return 'ok';
  },
};
