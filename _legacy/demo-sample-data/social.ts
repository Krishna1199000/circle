/* eslint-disable @typescript-eslint/no-explicit-any -- demo RPC payloads mirror untyped PostgREST arguments */
/**
 * Demo server functions for the social layer: invites you host (guest lists), icebreakers,
 * memes, campus communities and Circle Presents. Same seam as features.ts.
 */
import type { BadgeData } from '@/ui/Badge';
import type { HouseParty } from '@/types/explore';
import type {
  Campus,
  CampusGroup,
  CampusHome,
  CircleEvent,
  CircleEventStatus,
  Fest,
  Guest,
  GuestStatus,
  GroupMessage,
  HostedInvite,
  Icebreakers,
  Meme,
  MemeComment,
  MemeTemplate,
  PersonCard,
} from '@/types/social';
import { GAMES } from '@/features/chat/icebreakers';
import * as seed from './seed';
import type { DemoContext, FeatureState, Result } from './features';

type Row = Record<string, any>;
const ok = (data: unknown): Result => ({ data, error: null });
const fail = (message: string): Result => ({ data: null, error: { message } });
const PEOPLE = new Map(seed.PEOPLE.map((p) => [p.id, p]));
const img = seed.img;
const ago = seed.minutesAgo;
let seq = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}`;
const now = () => new Date().toISOString();
const inDays = (d: number, h = 20, m = 0) => {
  const t = new Date();
  t.setDate(t.getDate() + d);
  t.setHours(h, m, 0, 0);
  return t.toISOString();
};
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

// ─────────────────────────────────────────────────────────────
// Catalog
// ─────────────────────────────────────────────────────────────
export const MEME_TEMPLATES: MemeTemplate[] = [
  { id: 't-dog', name: 'Dog in shades', image: img('1517849845537-4d257902454a', 900), tags: ['cool', 'flex', 'rich', 'drip', 'outfit', 'vip', 'entry'] },
  { id: 't-cat', name: 'Judging cat', image: img('1514888286974-6c03e2ca1dba', 900), tags: ['judge', 'ex', 'text', 'reply', 'seen', 'exam', 'professor', 'attendance'] },
  { id: 't-crowd', name: 'Concert crowd', image: img('1470229722913-7c0e2dbbafd3', 900), tags: ['concert', 'gig', 'drop', 'dj', 'song', 'festival', 'fest', 'coldplay'] },
  { id: 't-monkey', name: 'Thinking monkey', image: img('1540573133985-87b6da6d54a9', 900), tags: ['think', 'plan', 'budget', 'money', 'broke', 'salary', 'idea'] },
  { id: 't-club', name: 'Empty dance floor', image: img('1516450360452-9312f5e86fc7', 900), tags: ['club', 'early', 'dance', 'nobody', 'empty', 'party', 'techno'] },
  { id: 't-friends', name: 'The squad', image: img('1529156069898-49953e39b3ac', 900), tags: ['friends', 'squad', 'group', 'gang', 'plan', 'cancel', 'trip'] },
  { id: 't-parrot', name: 'Loud parrot', image: img('1552728089-57bdde30beb3', 900), tags: ['loud', 'shout', 'gossip', 'tea', 'spill', 'drunk', 'call'] },
  { id: 't-food', name: 'Late-night food', image: img('1504674900247-0877df9cc836', 900), tags: ['food', 'hungry', 'biryani', 'pizza', 'maggi', 'after', '3am', 'diet'] },
];

interface MemeSeed {
  id: string;
  template: string;
  top: string;
  bottom: string;
  by: string;
  laughs: number;
  shares: number;
  min: number;
  tag: string;
}

const MEMES: MemeSeed[] = [
  { id: 'm-1', template: 't-club', top: 'me reaching the club at 10:30', bottom: 'the bouncer + 3 aunties', by: 'p-kabir', laughs: 2412, shares: 380, min: 40, tag: 'nightlife' },
  { id: 'm-2', template: 't-cat', top: 'when he replies "hmm"', bottom: 'after my 4 paragraph text', by: 'p-zara', laughs: 5120, shares: 912, min: 95, tag: 'situationships' },
  { id: 'm-3', template: 't-dog', top: 'couple entry? no', bottom: 'stag entry with confidence', by: 'p-urmil', laughs: 3304, shares: 610, min: 180, tag: 'nightlife' },
  { id: 'm-4', template: 't-monkey', top: '₹2000 cover charge', bottom: 'me with ₹340 in my account', by: 'c-trove9-2', laughs: 7810, shares: 1430, min: 300, tag: 'broke' },
  { id: 'm-5', template: 't-crowd', top: 'DJ: one more song', bottom: 'the song: 47 minutes long', by: 'p-maya', laughs: 1880, shares: 205, min: 420, tag: 'gigs' },
  { id: 'm-6', template: 't-food', top: '3 AM after the club', bottom: 'this is my roman empire', by: 'c-soho-2', laughs: 4210, shares: 720, min: 600, tag: 'food' },
  { id: 'm-7', template: 't-friends', top: 'group chat at 6 PM: we going out?', bottom: 'group chat at 9 PM: 👻', by: 'p-ira', laughs: 6650, shares: 1980, min: 900, tag: 'squad' },
  { id: 'm-8', template: 't-parrot', top: 'my friend after 2 drinks', bottom: '"guys I have to tell you something"', by: 'c-funplay-3', laughs: 2970, shares: 455, min: 1300, tag: 'squad' },
];

const CAMPUSES: Campus[] = [
  { id: 'cmp-nmims', name: 'NMIMS', short: 'NMIMS', area: 'Vile Parle West', domain: 'nmims.edu.in', image: img('1541339907198-e08756dedf3f', 1200), on_circle: 3840 },
  { id: 'cmp-xaviers', name: "St. Xavier's College", short: "Xavier's", area: 'Fort', domain: 'xaviers.edu.in', image: img('1562774053-701939374585', 1200), on_circle: 2910 },
  { id: 'cmp-iitb', name: 'IIT Bombay', short: 'IITB', area: 'Powai', domain: 'iitb.ac.in', image: img('1606761568499-6d2451b23c66', 1200), on_circle: 5120 },
  { id: 'cmp-mithibai', name: 'Mithibai College', short: 'Mithibai', area: 'Vile Parle West', domain: 'mithibai.ac.in', image: img('1498243691581-b145c3f54a5a', 1200), on_circle: 4270 },
];

interface GroupSeed extends Omit<CampusGroup, 'joined' | 'last_message' | 'last_at'> {
  chat: [string, string, number][];
}

const GROUPS: GroupSeed[] = [
  { id: 'g-nm-official', campus_id: 'cmp-nmims', name: 'NMIMS on Circle', kind: 'official', about: 'The whole campus. Announcements, lost & found, who’s going where.', members: 3840, image: img('1541339907198-e08756dedf3f', 400), chat: [['p-ananya', 'anyone going to Trove9 tonight??', 22], ['c-soho-3', 'yes pls, 4 of us from MBA', 18], ['p-arjun', 'box cricket at Funplay after lectures, need 2', 9]] },
  { id: 'g-nm-music', campus_id: 'cmp-nmims', name: 'Music Society', kind: 'interest', about: 'Jams every Thursday. Bring your guitar or just your vibe.', members: 412, image: img('1511379938547-c1f69419868d', 400), chat: [['c-trove9-4', 'jam room booked for 5', 60], ['p-leah', 'I’ll bring the cajon', 52]] },
  { id: 'g-nm-fest', campus_id: 'cmp-nmims', name: 'Umang 2026 squad', kind: 'fest_squad', about: 'Planning the fest: passes, outfits, pro-night.', members: 38, image: img('1533174072545-7a4b6ad7a6c3', 400), chat: [['p-tara', 'pro-night passes drop at 8 PM, be ready', 120], ['c-house-1', 'outfit theme = all black?', 95]] },
  { id: 'g-nm-mba', campus_id: 'cmp-nmims', name: 'MBA ’27 Div B', kind: 'class', about: 'Notes, deadlines, and pretending to understand finance.', members: 64, image: null, chat: [['c-bastian-1', 'who has the case study pdf', 240]] },
  { id: 'g-nm-run', campus_id: 'cmp-nmims', name: 'Sunrise Run Club', kind: 'interest', about: '6 AM runs at Juhu beach, chai after.', members: 156, image: img('1552674605-db6ffd4facb5', 400), chat: [['p-dev', 'tomorrow 6 sharp, Juhu circle', 300]] },
];

const FESTS: Omit<Fest, 'i_am_going' | 'my_pass' | 'faces'>[] = [
  {
    id: 'fest-umang', campus_id: 'cmp-nmims', campus: 'NMIMS', name: 'Umang 2026', tagline: 'Three days. One campus. Zero sleep.',
    image: img('1533174072545-7a4b6ad7a6c3', 1400), starts_at: inDays(9, 11), ends_at: inDays(11, 23),
    lineup: [{ name: 'Prateek Kuhad', slot: 'Pro-night · Day 3' }, { name: 'When Chai Met Toast', slot: 'Main stage · Day 2' }, { name: 'DJ Kiara', slot: 'EDM night · Day 1' }],
    passes: [{ id: 'p-day', name: 'Day pass', price: 299, perks: 'All events, one day' }, { id: 'p-full', name: 'Full fest', price: 699, perks: 'All 3 days + merch' }, { id: 'p-pro', name: 'Pro-night', price: 999, perks: 'Front zone for Prateek Kuhad' }],
    going: 2140, squads: 86, pro_night: 'Prateek Kuhad',
  },
  {
    id: 'fest-moodi', campus_id: 'cmp-iitb', campus: 'IIT Bombay', name: 'Mood Indigo', tagline: 'Asia’s largest college culture fest.',
    image: img('1459749411175-04bf5292ceea', 1400), starts_at: inDays(24, 10), ends_at: inDays(27, 23),
    lineup: [{ name: 'Nucleya', slot: 'Pro-night · Day 4' }, { name: 'The Local Train', slot: 'Main stage · Day 2' }],
    passes: [{ id: 'p-day', name: 'Day pass', price: 0, perks: 'Free with college ID' }, { id: 'p-pro', name: 'Pro-night', price: 1499, perks: 'Nucleya, fan pit' }],
    going: 18400, squads: 610, pro_night: 'Nucleya',
  },
  {
    id: 'fest-malhar', campus_id: 'cmp-xaviers', campus: "St. Xavier's", name: 'Malhar', tagline: 'The OG Mumbai fest, since 1979.',
    image: img('1506157786151-b8491531f063', 1400), starts_at: inDays(15, 10), ends_at: inDays(17, 22),
    lineup: [{ name: 'Ritviz', slot: 'Pro-night · Day 3' }],
    passes: [{ id: 'p-full', name: 'Full fest', price: 499, perks: 'All 3 days' }, { id: 'p-pro', name: 'Pro-night', price: 899, perks: 'Ritviz live' }],
    going: 6200, squads: 240, pro_night: 'Ritviz',
  },
];

interface CircleEventSeed extends Omit<CircleEvent, 'status' | 'pass_code' | 'attendees' | 'my_sparks' | 'venue'> {
  secret_venue: string;
  attendee_ids: string[];
  initial: CircleEventStatus;
}

const CIRCLE_EVENTS: CircleEventSeed[] = [
  {
    id: 'ce-supper', series: 'Circle Supper Club', title: 'Dinner with 11 strangers', tagline: 'One long table. Matched on vibe, seated by Circle.',
    image: img('1414235077428-338989a2e8c0', 1400), starts_at: inDays(2, 20, 30), area: 'Bandra West', secret_venue: 'Bastian at the Top, private terrace',
    price: 1499, capacity: 12, applied: 186, ratio: { women: 6, men: 6 },
    how: ['Apply in 10 seconds, your badges do the talking', 'Circle balances the table: even ratio, similar vibe', 'Confirmed? The venue unlocks 24 h before', 'Check in with your QR, earn the Circle Original badge', 'Next morning, pick who you clicked with. Mutual = connected'],
    dress: 'Smart casual', badge: 'Circle Original · Supper Club', sparks_open: false, attendee_ids: [], initial: 'open',
  },
  {
    id: 'ce-mixer', series: 'Circle Socials', title: 'Rooftop Mixer', tagline: 'Sunset, a DJ, and 80 people who all passed the vibe check.',
    image: img('1566737236500-c8ac43014a67', 1400), starts_at: inDays(4, 18, 30), area: 'Juhu', secret_venue: 'Soho House, rooftop',
    price: 0, capacity: 80, applied: 1240, ratio: { women: 40, men: 40 }, how: [], dress: 'All white', badge: 'Circle Original · Rooftop Mixer', sparks_open: false, attendee_ids: [], initial: 'open',
  },
  {
    id: 'ce-run', series: 'Circle Run Club', title: 'Marine Drive 5K', tagline: 'Run at sunrise, chai and croissants after. Singles welcome.',
    image: img('1552674605-db6ffd4facb5', 1400), starts_at: inDays(5, 6), area: 'Marine Drive', secret_venue: 'NCPA steps, Nariman Point',
    price: 0, capacity: 60, applied: 310, ratio: { women: 30, men: 30 }, how: [], dress: null, badge: 'Circle Original · Run Club', sparks_open: false, attendee_ids: [], initial: 'open',
  },
  {
    id: 'ce-sundowner', series: 'Circle Socials', title: 'Sundowner Social', tagline: 'Last Friday. You were there. Who did you click with?',
    image: img('1519671482749-fd09be7ccebf', 1400), starts_at: inDays(-6, 18), area: 'Worli', secret_venue: 'Asilo, St. Regis rooftop',
    price: 0, capacity: 60, applied: 900, ratio: { women: 30, men: 30 }, how: [], dress: null, badge: 'Circle Original · Sundowner',
    sparks_open: true, attendee_ids: ['p-ananya', 'p-noor', 'p-leah', 'c-trove9-0', 'c-soho-1', 'p-vikram', 'c-funplay-6', 'c-levelup-5', 'p-sana', 'c-bastian-4'], initial: 'attended',
  },
];

const DEFAULT_HOW = ['Apply with one tap, your badges do the talking', 'Circle balances the list: even ratio, matched vibes', 'Confirmed? The exact spot unlocks 24 h before', 'Scan your QR at the door, earn the Circle Original badge', 'After: pick who you clicked with. Mutual picks connect'];

// ─────────────────────────────────────────────────────────────
// State (one per demo world)
// ─────────────────────────────────────────────────────────────
const COMMENT_LINES = [
  'LMAOOO this is so me 💀',
  'why is this literally my friday',
  'sending this to the gc rn',
  'the accuracy is scary',
  'not me screenshotting this',
  'bro called me out',
  '😭😭😭',
  'this one sent me',
  'tag someone who does this 👀',
  'I feel attacked',
  'main character behaviour fr',
  'no because WHY is this true',
];

/** Comments already on a meme: deterministic, so the demo looks the same every time */
function seededComments(ctx: DemoContext, memeId: string): MemeComment[] {
  const n = memeId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const count = 4 + (n % 5);
  const pool = seed.PEOPLE.filter((x) => x.age <= 29);
  return Array.from({ length: count }, (_, i) => {
    const p = pool[(n * 7 + i * 11) % pool.length];
    const connected = ctx.connected(p.id);
    return {
      id: `${memeId}-c${i}`,
      author: { id: p.id, name: connected ? p.first_name : `${p.first_name.charAt(0)}.`, photo: p.photos[0], is_me: false },
      body: COMMENT_LINES[(n + i * 5) % COMMENT_LINES.length],
      likes: ((n * (i + 3)) % 140) + (i === 0 ? 220 : 2),
      liked: false,
      created_at: ago(8 + i * 17 + (n % 30)),
    };
  });
}

interface SocialState {
  guests: Record<string, Guest[]>;
  partyKind: Record<string, 'house' | 'club'>;
  seeded: boolean;
  memes: Meme[];
  laughed: Set<string>;
  saved: Set<string>;
  memeComments: Record<string, MemeComment[]>;
  commentLikes: Set<string>;
  campus: { id: string | null; verified: boolean; email: string | null };
  joined: Set<string>;
  groupChats: Record<string, GroupMessage[]>;
  myGroups: CampusGroup[];
  festPass: Record<string, string>;
  eventStatus: Record<string, CircleEventStatus>;
  sparks: Record<string, string[]>;
}

const states = new WeakMap<FeatureState, SocialState>();

function social(ctx: DemoContext): SocialState {
  const fs = ctx.state();
  let s = states.get(fs);
  if (!s) {
    const member = !!ctx.me().onboarding_completed;
    const woman = ctx.me().gender === 'woman';
    s = {
      guests: {},
      partyKind: {},
      seeded: false,
      memes: MEMES.map((m) => toMeme(ctx, m)),
      laughed: new Set(),
      saved: new Set(),
      memeComments: {},
      commentLikes: new Set(),
      campus: member && woman ? { id: 'cmp-nmims', verified: true, email: 'myra.desai@nmims.edu.in' } : { id: null, verified: false, email: null },
      joined: new Set(member && woman ? ['g-nm-official', 'g-nm-fest', 'g-nm-mba'] : []),
      groupChats: {},
      myGroups: [],
      festPass: {},
      eventStatus: Object.fromEntries(CIRCLE_EVENTS.map((e) => [e.id, e.initial])),
      sparks: {},
    };
    states.set(fs, s);
  }
  return s;
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function card(ctx: DemoContext, id: string): PersonCard {
  const p = PEOPLE.get(id);
  const connected = ctx.connected(id);
  return {
    user_id: id,
    initial: (p?.first_name ?? '?').charAt(0).toUpperCase(),
    first_name: connected ? p?.first_name ?? null : null,
    photo: p?.photos[0] ?? null,
    age: p?.age ?? null,
    compatibility: p?.compatibility ?? 70,
    badges: (p?.badges ?? []).slice(0, 3),
    connected,
  };
}

const oppositeFirst = (ctx: DemoContext) => {
  const g = ctx.me().gender;
  const first = g === 'man' ? 'woman' : g === 'woman' ? 'man' : null;
  return (a: string, b: string) => {
    const ga = PEOPLE.get(a)?.gender;
    const gb = PEOPLE.get(b)?.gender;
    return first ? Number(gb === first) - Number(ga === first) : 0;
  };
};

function toMeme(ctx: DemoContext, m: MemeSeed): Meme {
  const t = MEME_TEMPLATES.find((x) => x.id === m.template)!;
  const p = PEOPLE.get(m.by);
  const connected = ctx.connected(m.by);
  return {
    id: m.id,
    image: t.image,
    top: m.top,
    bottom: m.bottom,
    template_id: t.id,
    author: { id: m.by, name: connected ? p?.first_name ?? 'Someone' : `${(p?.first_name ?? 'S').charAt(0)}.`, photo: p?.photos[0] ?? null, is_me: false },
    laughs: m.laughs,
    laughed: false,
    shares: m.shares,
    comment_count: 0,
    saved: false,
    created_at: ago(m.min),
    tag: m.tag,
  };
}

/** Pre-built hosting for a member: a house party with a live guest list, and a club night */
function seedHosting(ctx: DemoContext) {
  const s = social(ctx);
  if (s.seeded || !ctx.me().onboarding_completed) return;
  s.seeded = true;
  const me = ctx.me();
  const host = { id: seed.ME, name: me.first_name ?? 'You', photo: ctx.myPhoto(), username: me.username ?? 'you' };
  const base = (over: Partial<HouseParty>): HouseParty => ({
    id: newId('hp'), title: '', host, photos: [], image: '', host_note: '', place: null, links: [], ends_at: null, maybe: 0, album: [],
    area: 'Bandra West', city: 'Mumbai', starts_at: inDays(1, 22), capacity: 30, going: 1, vibe: [], entry: 0, byob: true, approval: true,
    about: '', faces: [], hosted_by_me: true, my_status: 'going', ...over,
  });
  const house = base({
    id: 'hp-mine-rooftop',
    title: 'Friday Rooftop Rager',
    photos: [img('1530103862676-de8c9debad1d', 1200), img('1533174072545-7a4b6ad7a6c3', 1200)],
    image: img('1530103862676-de8c9debad1d', 1200),
    host_note: 'Rooftop, fairy lights, a speaker that slaps. Bring a drink and one good song request.',
    about: 'Rooftop, fairy lights, a speaker that slaps.',
    place: { name: 'My rooftop', address: '16th Road, Bandra West, Mumbai 400050', lat: 19.0641, lng: 72.8316, exact: true },
    vibe: ['House', 'BYOB', 'Rooftop'],
    starts_at: inDays(1, 21, 30),
    capacity: 35,
  });
  const club = base({
    id: 'hp-mine-trove9',
    title: 'Trove9 takeover: my birthday',
    photos: [img('1514933651103-005eec06c04b', 1200)],
    image: img('1514933651103-005eec06c04b', 1200),
    host_note: 'Booked the mezzanine at Trove9. Free entry on my list till 11, hip-hop all night.',
    about: 'Booked the mezzanine at Trove9.',
    place: { name: 'Trove9', address: 'Linking Road, Bandra West, Mumbai 400050', lat: 19.0606, lng: 72.8347, exact: true },
    vibe: ['Hip-hop', 'Birthday', 'Club'],
    starts_at: inDays(6, 22),
    capacity: 50,
    byob: false,
    entry: 0,
  });
  ctx.state().myParties.unshift(house, club);
  s.partyKind[house.id] = 'house';
  s.partyKind[club.id] = 'club';
  const entry = (id: string, status: GuestStatus, min: number, note: string | null = null): Guest => ({ ...card(ctx, id), status, at: ago(min), note });
  s.guests[house.id] = [
    entry('c-soho-0', 'requested', 12, 'heard the speaker slaps, can I bring one friend?'),
    entry('c-trove9-7', 'requested', 26),
    entry('p-noor', 'requested', 40, 'bringing vinyl 🫡'),
    entry('p-maya', 'going', 300),
    entry('p-kabir', 'going', 280),
    entry('p-zara', 'maybe', 200),
    entry('c-house-0', 'going', 150),
    entry('c-house-4', 'going', 120),
    entry('p-urmil', 'invited', 90),
    entry('p-ira', 'invited', 90),
  ];
  s.guests[club.id] = [
    entry('p-maya', 'going', 1000),
    entry('p-tara', 'requested', 60, 'happy early bday!! can I come 🥹'),
    entry('c-trove9-3', 'going', 400),
    entry('c-trove9-9', 'maybe', 380),
    entry('p-kabir', 'invited', 900),
  ];
}

function counts(list: Guest[]): Record<GuestStatus, number> {
  const c: Record<GuestStatus, number> = { requested: 0, going: 0, maybe: 0, invited: 0, declined: 0 };
  list.forEach((g) => (c[g.status] += 1));
  return c;
}

/** A new party gets its first requests a few seconds after it goes live */
function trickle(ctx: DemoContext, partyId: string) {
  const s = social(ctx);
  const startedWith = ctx.state();
  const pool = seed.PEOPLE.filter((p) => p.id.startsWith('c-') && !ctx.connected(p.id)).sort((a, b) => oppositeFirst(ctx)(a.id, b.id));
  [0, 1, 2].forEach((i) => {
    setTimeout(() => {
      if (ctx.state() !== startedWith) return;
      const p = pool[(i * 5 + 3) % pool.length];
      const list = (s.guests[partyId] ??= []);
      if (list.some((g) => g.user_id === p.id)) return;
      list.unshift({ ...card(ctx, p.id), status: 'requested', at: now(), note: i === 0 ? 'this looks fun, can I pull up?' : null });
    }, 4000 + i * 3500);
  });
}

// ── Icebreakers ──


export function gameById(id: string) {
  return GAMES.find((g) => g.id === id) ?? null;
}

function icebreakers(ctx: DemoContext, otherId: string, myBadges: BadgeData[]): Icebreakers {
  const p = PEOPLE.get(otherId);
  if (!p) return { common: [], openers: ["okay I'll go first: what's your go-to Friday?"], games: GAMES.slice(0, 3), quick: ['👋', 'hiii', 'we matched, so… hi?'] };
  const mine = new Set(myBadges.filter((b) => b.status === 'verified').map((b) => b.name));
  const shared = p.badges.filter((b) => mine.has(b.name)).map((b) => b.name);
  const place = p.place ? seed.PLACES.find((x) => x.id === p.place) : undefined;
  const common = [...shared.map((n) => `you both have ${n}`), ...(place ? [`they're at ${place.name} rn`] : [])];
  const top = p.badges[0]?.name;
  const openers = [
    shared[0] ? `wait you were at ${shared[0]} too?? which moment broke you` : null,
    place ? `how's ${place.name} tonight, worth pulling up?` : null,
    top ? `ok the ${top} badge is a flex. story time?` : null,
    'rate your weekend so far: 1 to Coldplay',
    'quick, your most controversial food opinion',
    'what song is stuck in your head rn',
  ].filter((x): x is string => !!x);
  const start = (otherId.length + p.age) % GAMES.length;
  const games = [0, 1, 2].map((i) => GAMES[(start + i) % GAMES.length]);
  return { common, openers: openers.slice(0, 4), games, quick: ['👋', `hey ${p.first_name}!`, 'no idea what to say so here’s a wave 🫶'] };
}

// ── Memes: an idea becomes three captions ──
function memeIdeas(idea: string): { template_id: string; top: string; bottom: string }[] {
  const text = idea.trim().replace(/\s+/g, ' ');
  const lower = text.toLowerCase();
  const scored = MEME_TEMPLATES.map((t) => ({ t, score: t.tags.filter((k) => lower.includes(k)).length })).sort((a, b) => b.score - a.score);
  const best = scored[0].score ? scored[0].t : MEME_TEMPLATES[(text.length * 7) % MEME_TEMPLATES.length];
  const second = scored[1].t.id !== best.id ? scored[1].t : scored[2].t;
  const third = MEME_TEMPLATES.find((t) => t.id !== best.id && t.id !== second.id)!;
  const clip = (s: string, n = 64) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const stripped = clip(lower.replace(/^(when|me when|pov:?)\s+/, ''));
  return [
    { template_id: best.id, top: `when ${stripped}`, bottom: 'and it’s only tuesday 💀' },
    { template_id: second.id, top: `pov: ${stripped}`, bottom: 'me acting normal:' },
    { template_id: third.id, top: 'nobody:', bottom: `me: ${stripped}` },
  ];
}

// ── Campus ──
function campusGroups(ctx: DemoContext, campusId: string | null): CampusGroup[] {
  const s = social(ctx);
  const seeded = GROUPS.filter((g) => !campusId || g.campus_id === campusId).map((g) => {
    const chat = present(ctx, s.groupChats[g.id] ?? groupSeedChat(g));
    const last = chat[chat.length - 1];
    const { chat: _c, ...rest } = g;
    return { ...rest, joined: s.joined.has(g.id), last_message: last ? `${last.sender.is_me ? 'You' : last.sender.name}: ${last.body}` : null, last_at: last?.created_at ?? null };
  });
  const mine = s.myGroups.filter((g) => !campusId || g.campus_id === campusId).map((g) => {
    const chat = present(ctx, s.groupChats[g.id] ?? []);
    const last = chat[chat.length - 1];
    return { ...g, last_message: last ? `${last.sender.is_me ? 'You' : last.sender.name}: ${last.body}` : g.last_message, last_at: last?.created_at ?? g.last_at };
  });
  return [...mine, ...seeded].sort((a, b) => Number(b.joined) - Number(a.joined));
}

/** Same privacy rule as everywhere: first letter only until you're connected */
function present(ctx: DemoContext, msgs: GroupMessage[]): GroupMessage[] {
  return msgs.map((m) => {
    if (m.sender.is_me || ctx.connected(m.sender.id)) return m;
    return { ...m, sender: { ...m.sender, name: `${m.sender.initial}.` } };
  });
}

function groupSeedChat(g: GroupSeed): GroupMessage[] {
  return g.chat.map(([id, body, min], i) => {
    const p = PEOPLE.get(id);
    const name = p?.first_name ?? 'Someone';
    return { id: `${g.id}-${i}`, group_id: g.id, sender: { id, name, initial: name.charAt(0), photo: p?.photos[0] ?? null, is_me: false }, body, created_at: ago(min) };
  });
}

function festFor(ctx: DemoContext, f: (typeof FESTS)[number]): Fest {
  const s = social(ctx);
  const ids = seed.PEOPLE.filter((p) => p.age <= 26).map((p) => p.id).slice(0, 14).sort(oppositeFirst(ctx));
  return { ...f, i_am_going: !!s.festPass[f.id], my_pass: s.festPass[f.id] ?? null, faces: ids.slice(0, 8).map((id) => card(ctx, id)) };
}

// ── Circle Presents ──
function circleEvent(ctx: DemoContext, e: CircleEventSeed): CircleEvent {
  const s = social(ctx);
  const status = s.eventStatus[e.id] ?? 'open';
  const confirmed = status === 'confirmed' || status === 'attended';
  const { secret_venue, attendee_ids, initial: _i, ...rest } = e;
  return {
    ...rest,
    how: e.how.length ? e.how : DEFAULT_HOW,
    venue: confirmed ? secret_venue : null,
    status,
    pass_code: confirmed ? `CIRCLE-${e.id.slice(3, 6).toUpperCase()}-${(ctx.me().first_name ?? 'YOU').slice(0, 3).toUpperCase()}` : null,
    attendees: attendee_ids.filter((id) => !ctx.blocked(id)).sort(oppositeFirst(ctx)).map((id) => card(ctx, id)),
    my_sparks: s.sparks[e.id] ?? [],
  };
}

// ─────────────────────────────────────────────────────────────
// RPCs
// ─────────────────────────────────────────────────────────────
export function socialRpcs(ctx: DemoContext, myBadges: () => BadgeData[]): Record<string, (args: Row) => Result> {
  const allComments = (memeId: string): MemeComment[] => {
    const s = social(ctx);
    const seeded = social(ctx).memes.find((m) => m.id === memeId)?.author.is_me ? [] : seededComments(ctx, memeId);
    return [...seeded, ...(s.memeComments[memeId] ?? [])]
      .sort((x, y) => (x.created_at < y.created_at ? -1 : 1))
      .map((c) => ({
        ...c,
        liked: s.commentLikes.has(c.id),
        likes: c.likes + (s.commentLikes.has(c.id) ? 1 : 0),
      }));
  };
  /** A meme with this viewer's laugh / save state and the live comment count */
  const live = (m: Meme): Meme => {
    const s = social(ctx);
    return {
      ...m,
      laughed: s.laughed.has(m.id),
      laughs: m.laughs + (s.laughed.has(m.id) ? 1 : 0),
      saved: s.saved.has(m.id),
      comment_count: allComments(m.id).length,
    };
  };

  return {
    // ── Invites you host ──
    my_invites: () => {
      seedHosting(ctx);
      const s = social(ctx);
      const hosting: HostedInvite[] = ctx.state().myParties.map((party) => {
        if (!s.guests[party.id]) {
          s.guests[party.id] = [];
          trickle(ctx, party.id);
        }
        const list = s.guests[party.id].filter((g) => !ctx.blocked(g.user_id)).map((g) => ({ ...g, ...card(ctx, g.user_id) }));
        const going = list.filter((g) => g.status === 'going').length;
        return {
          party: { ...party, going: going + 1, maybe: list.filter((g) => g.status === 'maybe').length },
          kind: s.partyKind[party.id] ?? party.kind ?? 'house',
          counts: counts(list),
          guests: list.sort((a, b) => (a.at < b.at ? 1 : -1)),
        };
      });
      return ok({ hosting, invited: [] });
    },
    respond_guest: ({ party_id, user_id, approve }) => {
      const list = social(ctx).guests[party_id];
      const g = list?.find((x) => x.user_id === user_id);
      if (!g) return fail('not_found');
      g.status = approve ? 'going' : 'declined';
      g.at = now();
      return ok(g.status);
    },
    invite_people: ({ party_id, user_ids }) => {
      const s = social(ctx);
      const list = (s.guests[party_id] ??= []);
      const startedWith = ctx.state();
      for (const id of user_ids as string[]) {
        if (list.some((g) => g.user_id === id)) continue;
        const g: Guest = { ...card(ctx, id), status: 'invited', at: now(), note: null };
        list.unshift(g);
        // Friends answer quickly in the demo
        setTimeout(() => {
          if (ctx.state() === startedWith && g.status === 'invited') g.status = Math.random() > 0.3 ? 'going' : 'maybe';
        }, 5000 + Math.random() * 6000);
      }
      return ok(list.length);
    },

    // ── Icebreakers ──
    icebreakers: ({ other }) => ok(icebreakers(ctx, String(other), myBadges())),

    // ── Memes ──
    meme_templates: () => ok(MEME_TEMPLATES),
    memes_feed: ({ tag }) => {
      const s = social(ctx);
      const list = s.memes.map((m) => live(m));
      return ok(tag && tag !== 'all' ? list.filter((m) => m.tag === tag || m.author.is_me) : list);
    },
    meme_detail: ({ id }) => {
      const s = social(ctx);
      const m = s.memes.find((x) => x.id === id);
      return m ? ok(live(m)) : fail('not_found');
    },
    laugh_meme: ({ id }) => {
      const s = social(ctx);
      if (s.laughed.has(id)) s.laughed.delete(id);
      else s.laughed.add(id);
      return ok(s.laughed.has(id));
    },
    meme_ideas: ({ idea }) => ok(memeIdeas(String(idea ?? ''))),
    create_meme: ({ image, top, bottom, template_id }) => {
      const s = social(ctx);
      const me = ctx.me();
      const meme: Meme = {
        id: newId('m'),
        image: ctx.resolveFile(String(image)),
        top: String(top ?? '').trim(),
        bottom: String(bottom ?? '').trim(),
        template_id: (template_id as string) ?? null,
        author: { id: seed.ME, name: me.first_name ?? 'You', photo: ctx.myPhoto(), is_me: true },
        laughs: 0,
        laughed: false,
        shares: 0,
        comment_count: 0,
        saved: false,
        created_at: now(),
        tag: null,
      };
      s.memes.unshift(meme);
      return ok(meme);
    },
    save_meme: ({ id }) => {
      const s = social(ctx);
      if (s.saved.has(id)) s.saved.delete(id);
      else s.saved.add(id);
      return ok(s.saved.has(id));
    },
    meme_comments: ({ id }) => ok(allComments(String(id))),
    add_meme_comment: ({ id, body }) => {
      const s = social(ctx);
      const text = String(body ?? '').trim();
      if (!text) return fail('empty');
      const me = ctx.me();
      const c: MemeComment = { id: newId('mc'), author: { id: seed.ME, name: me.first_name ?? 'You', photo: ctx.myPhoto(), is_me: true }, body: text.slice(0, 300), likes: 0, liked: false, created_at: now() };
      (s.memeComments[id] ??= []).push(c);
      // Someone replies a few seconds later in the demo
      const startedWith = ctx.state();
      setTimeout(() => {
        if (ctx.state() !== startedWith) return;
        const p = pick(seed.PEOPLE.filter((x) => x.age <= 27));
        const connected = ctx.connected(p.id);
        (s.memeComments[id] ??= []).push({
          id: newId('mc'),
          author: { id: p.id, name: connected ? p.first_name : `${p.first_name.charAt(0)}.`, photo: p.photos[0], is_me: false },
          body: pick([`@${me.username ?? 'you'} real 😭`, `@${me.username ?? 'you'} stoppp 💀`, `@${me.username ?? 'you'} you're so right`]),
          likes: 1,
          liked: false,
          created_at: now(),
        });
      }, 3500);
      return ok(c);
    },
    like_meme_comment: ({ id }) => {
      const s = social(ctx);
      if (s.commentLikes.has(id)) s.commentLikes.delete(id);
      else s.commentLikes.add(id);
      return ok(s.commentLikes.has(id));
    },
    share_meme: ({ id }) => {
      const m = social(ctx).memes.find((x) => x.id === id);
      if (m) m.shares += 1;
      return ok(null);
    },

    // ── Campus ──
    campus_home: () => {
      const s = social(ctx);
      const campus = CAMPUSES.find((c) => c.id === s.campus.id) ?? null;
      const home: CampusHome = {
        me: { campus, verified: s.campus.verified, email: s.campus.email },
        campuses: CAMPUSES,
        groups: s.campus.verified ? campusGroups(ctx, s.campus.id) : [],
        fests: FESTS.map((f) => festFor(ctx, f)).sort((a, b) => Number(b.campus_id === s.campus.id) - Number(a.campus_id === s.campus.id) || (a.starts_at < b.starts_at ? -1 : 1)),
        people: s.campus.verified
          ? seed.PEOPLE.filter((p) => p.age <= 25 && !ctx.blocked(p.id)).map((p) => p.id).sort(oppositeFirst(ctx)).slice(0, 12).map((id) => card(ctx, id))
          : [],
      };
      return ok(home);
    },
    verify_campus: ({ campus_id, email }) => {
      const c = CAMPUSES.find((x) => x.id === campus_id);
      if (!c) return fail('not_found');
      const e = String(email ?? '').trim().toLowerCase();
      if (!e.endsWith(`@${c.domain}`)) return fail('wrong_domain');
      const s = social(ctx);
      s.campus = { id: c.id, verified: true, email: e };
      GROUPS.filter((g) => g.campus_id === c.id && g.kind === 'official').forEach((g) => s.joined.add(g.id));
      return ok(true);
    },
    join_group: ({ id, join }) => {
      const s = social(ctx);
      if (join) s.joined.add(id);
      else s.joined.delete(id);
      const mine = s.myGroups.find((g) => g.id === id);
      if (mine) mine.joined = !!join;
      return ok(!!join);
    },
    create_group: ({ name, kind, about }) => {
      const s = social(ctx);
      if (!s.campus.verified || !s.campus.id) return fail('campus_not_verified');
      const g: CampusGroup = {
        id: newId('g'),
        campus_id: s.campus.id,
        name: String(name).trim(),
        kind: (kind as CampusGroup['kind']) ?? 'interest',
        about: String(about ?? '').trim(),
        members: 1,
        joined: true,
        last_message: null,
        last_at: null,
        image: null,
      };
      s.myGroups.unshift(g);
      s.joined.add(g.id);
      s.groupChats[g.id] = [];
      return ok(g);
    },
    group_detail: ({ id }) => {
      const s = social(ctx);
      const g = campusGroups(ctx, null).find((x) => x.id === id);
      if (!g) return fail('not_found');
      const seedGroup = GROUPS.find((x) => x.id === id);
      s.groupChats[id] ??= seedGroup ? groupSeedChat(seedGroup) : [];
      return ok({ group: g, messages: present(ctx, s.groupChats[id]) });
    },
    send_group_message: ({ id, body }) => {
      const s = social(ctx);
      const me = ctx.me();
      const chat = (s.groupChats[id] ??= []);
      const name = me.first_name ?? 'You';
      chat.push({ id: newId('gm'), group_id: id, sender: { id: seed.ME, name, initial: name.charAt(0), photo: ctx.myPhoto(), is_me: true }, body: String(body).trim(), created_at: now() });
      // Someone in the group answers
      const startedWith = ctx.state();
      setTimeout(() => {
        if (ctx.state() !== startedWith) return;
        const p = pick(seed.PEOPLE.filter((x) => x.age <= 26));
        chat.push({ id: newId('gm'), group_id: id, sender: { id: p.id, name: p.first_name, initial: p.first_name.charAt(0), photo: p.photos[0], is_me: false }, body: pick(['same 😭', 'count me in', 'wait fr?', 'ok this is the plan', 'who’s bringing snacks', 'lmaoo']), created_at: now() });
      }, 2500);
      return ok(null);
    },
    fest_detail: ({ id }) => {
      const f = FESTS.find((x) => x.id === id);
      return f ? ok(festFor(ctx, f)) : fail('not_found');
    },
    get_fest_pass: ({ id, pass_id }) => {
      const f = FESTS.find((x) => x.id === id);
      if (!f || !f.passes.some((p) => p.id === pass_id)) return fail('not_found');
      social(ctx).festPass[id] = String(pass_id);
      return ok(true);
    },
    create_fest_squad: ({ id }) => {
      const s = social(ctx);
      const f = FESTS.find((x) => x.id === id);
      if (!f) return fail('not_found');
      const g: CampusGroup = {
        id: newId('g'),
        campus_id: s.campus.id ?? f.campus_id,
        name: `${f.name} squad`,
        kind: 'fest_squad',
        about: `Planning ${f.name}: passes, outfits, the pro-night.`,
        members: 1,
        joined: true,
        last_message: null,
        last_at: null,
        image: f.image,
      };
      s.myGroups.unshift(g);
      s.joined.add(g.id);
      s.groupChats[g.id] = [];
      return ok(g.id);
    },

    // ── Circle Presents ──
    circle_events: () => ok(CIRCLE_EVENTS.map((e) => circleEvent(ctx, e))),
    circle_event: ({ id }) => {
      const e = CIRCLE_EVENTS.find((x) => x.id === id);
      return e ? ok(circleEvent(ctx, e)) : fail('not_found');
    },
    apply_circle_event: ({ id }) => {
      const s = social(ctx);
      const e = CIRCLE_EVENTS.find((x) => x.id === id);
      if (!e) return fail('not_found');
      if (s.eventStatus[id] !== 'open') return ok(s.eventStatus[id]);
      s.eventStatus[id] = 'applied';
      // Circle curates in a few seconds in the demo: most people get in, some are waitlisted
      const startedWith = ctx.state();
      setTimeout(() => {
        if (ctx.state() !== startedWith || s.eventStatus[id] !== 'applied') return;
        s.eventStatus[id] = myBadges().filter((b) => b.status === 'verified').length >= 2 ? 'confirmed' : 'waitlist';
      }, 5000);
      return ok('applied');
    },
    send_sparks: ({ id, user_ids }) => {
      const s = social(ctx);
      const ids = (user_ids as string[]) ?? [];
      s.sparks[id] = ids;
      // Mutual when they'd vibe with you too
      const mutual = ids.filter((uid) => (PEOPLE.get(uid)?.compatibility ?? 0) >= 78);
      mutual.forEach((uid) => ctx.connect(uid));
      return ok(mutual.map((uid) => ({ user_id: uid, first_name: PEOPLE.get(uid)?.first_name ?? '' })));
    },
  };
}
