/**
 * Demo content: fills Home (Circle tonight, My circle) and the Explore feed while there aren't
 * enough real people, places and posts yet. Everything here is made up (venue names, people) and
 * every id starts with "demo-", so actions on it never reach the server.
 *
 * Turn it all off with SHOW_DEMO = false once the app has real activity.
 *
 * Photos are from Unsplash (free to use, Unsplash License). People show only their first letter,
 * the same rule as for real strangers, so no stock faces pose as members.
 */
import type { Meme } from '@/types/social';
import type { ScenePerson, ScenePlace, SquadMember } from '@/types/scene';
import type { BadgeData } from '@/ui/Badge';
import { toast } from '@/ui';

export const SHOW_DEMO = true;

export const isDemo = (id: string | null | undefined) => !!id && id.startsWith('demo-');

/** What a tap on demo content says instead of doing anything. */
export const demoNotice = () => toast('This is a preview. Real people and posts show up here as Circle fills up.');

export const unsplash = (id: string, w = 800) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

// ─────────────────────────────────────────────────────────────
// Home: Circle tonight (places lit up, who's there) and My circle
// ─────────────────────────────────────────────────────────────
const BADGES: BadgeData[] = [
  { id: 'demo-b1', name: 'Regular at Basement 21', icon_key: 'music', status: 'verified', tier: 'regular' },
  { id: 'demo-b2', name: 'Riverside Fest 2026', icon_key: 'ticket', status: 'verified' },
  { id: 'demo-b3', name: '10 rooftop bars', icon_key: 'drink', status: 'verified' },
  { id: 'demo-b4', name: 'Front row club', icon_key: 'star', status: 'verified' },
];

const INITIALS = 'AKRSMNTPIVDYJHG';

function people(placeKey: string, n: number, women: number): ScenePerson[] {
  return Array.from({ length: n }, (_, i) => ({
    user_id: `demo-${placeKey}-p${i}`,
    initial: INITIALS[(i * 7 + placeKey.length) % INITIALS.length],
    first_name: null,
    photo: null,
    age: 21 + ((i * 3 + placeKey.length) % 8),
    gender: i < women ? 'woman' : 'man',
    compatibility: 92 - ((i * 7) % 30),
    badges: [BADGES[i % BADGES.length], BADGES[(i + 1) % BADGES.length]].slice(0, 1 + (i % 2)),
    here_min: 8 + ((i * 13) % 90),
    connected: false,
    request_state: null,
    incoming_request_id: null,
  }));
}

export const DEMO_SCENE: ScenePlace[] = [
  {
    id: 'demo-place-luna',
    name: 'Luna Rooftop',
    kind: 'bar',
    area: 'Bandra West',
    image: unsplash('1566737236500-c8ac43014a67', 1000),
    distance_m: 1200,
    vibe: 'House & disco on the terrace',
    open_until: '1:30 AM',
    here: 14,
    women: 8,
    men: 6,
    squad_here: 2,
    first_gender: 'woman',
    people: people('luna', 9, 5),
  },
  {
    id: 'demo-place-b21',
    name: 'Basement 21',
    kind: 'club',
    area: 'Lower Parel',
    image: unsplash('1470225620780-dba8ba36b745', 1000),
    distance_m: 4300,
    vibe: 'Techno till late',
    open_until: '3 AM',
    here: 23,
    women: 11,
    men: 12,
    squad_here: 1,
    first_gender: 'woman',
    people: people('b21', 9, 4),
  },
  {
    id: 'demo-place-saffron',
    name: 'Saffron & Smoke',
    kind: 'restaurant',
    area: 'Khar',
    image: unsplash('1414235077428-338989a2e8c0', 1000),
    distance_m: 2100,
    vibe: 'Small plates, cocktails, candles',
    open_until: '12:30 AM',
    here: 6,
    women: 3,
    men: 3,
    squad_here: 0,
    first_gender: null,
    people: people('saffron', 6, 3),
  },
];

export const DEMO_SQUAD: SquadMember[] = [
  { user_id: 'demo-sq-aanya', first_name: 'Aanya', photo: null, place_id: 'demo-place-luna', place_name: 'Luna Rooftop', kind: 'bar', area: 'Bandra West', image: unsplash('1566737236500-c8ac43014a67', 400), distance_m: 1200, min: 42, live: true, crowd: 14 },
  { user_id: 'demo-sq-kabir', first_name: 'Kabir', photo: null, place_id: 'demo-place-b21', place_name: 'Basement 21', kind: 'club', area: 'Lower Parel', image: unsplash('1470225620780-dba8ba36b745', 400), distance_m: 4300, min: 18, live: true, crowd: 23 },
  { user_id: 'demo-sq-meera', first_name: 'Meera', photo: null, place_id: null, place_name: null, kind: null, area: 'Andheri', image: null, distance_m: null, min: 95, live: false, crowd: null },
  { user_id: 'demo-sq-rohan', first_name: 'Rohan', photo: null, place_id: null, place_name: null, kind: null, area: 'Powai', image: null, distance_m: null, min: 240, live: false, crowd: null },
];

// ─────────────────────────────────────────────────────────────
// Explore: your circle's posts up top, everyone else's in the grid
// ─────────────────────────────────────────────────────────────
export type FeedKind = 'reel' | 'vlog' | 'post';

export interface FeedItem {
  id: string;
  kind: FeedKind;
  /** Cover photo (also what plays when there's no video) */
  image: string;
  /** MP4/HLS when it's a real clip */
  video?: string | null;
  author: { id: string; name: string; photo: string | null; connected: boolean };
  caption: string;
  place: string | null;
  likes: number;
  comments: number;
  created_at: string;
  /** A real vlog: opens and likes go to it */
  vlogId?: string;
}

type Seed = [id: string, kind: FeedKind, name: string, caption: string, place: string | null, likes: number];

const post = (prefix: string, connected: boolean) => ([photo, kind, name, caption, place, likes]: Seed, i: number): FeedItem => ({
  id: `demo-${prefix}-${i}`,
  kind,
  image: unsplash(photo, 1080),
  author: { id: `demo-${prefix}-u${i}`, name, photo: null, connected },
  caption,
  place,
  likes,
  comments: Math.round(likes / 9),
  created_at: minutesAgo(20 + i * 47),
});

export const DEMO_CIRCLE: FeedItem[] = (
  [
    ['1529333166437-7750a6dd5a70', 'reel', 'Aanya', 'golden hour on the roof, again', 'Luna Rooftop', 214],
    ['1501281668745-f7f57925c3b4', 'reel', 'Kabir', 'front row or nothing', 'Basement 21', 389],
    ['1496024840928-4c417adf211d', 'vlog', 'Meera', 'holi 2026, the full chaos', 'Juhu', 1204],
    ['1519671482749-fd09be7ccebf', 'post', 'Rohan', 'one more round they said', 'Saffron & Smoke', 96],
    ['1528127269322-539801943592', 'vlog', 'Ishita', '3 days in Halong Bay', 'Vietnam', 742],
    ['1551024709-8f23befc6f87', 'post', 'Dev', 'new cocktail menu is a 10', 'Luna Rooftop', 58],
    ['1514525253161-7a46d19cd819', 'reel', 'Tara', 'that drop at 1am', 'Basement 21', 503],
  ] as Seed[]
).map(post('circle', true));

export const DEMO_EXPLORE: FeedItem[] = (
  [
    ['1470225620780-dba8ba36b745', 'reel', 'S', 'deck check', 'Lower Parel', 2810],
    ['1565299624946-b28f40a0ae38', 'post', 'N', 'best pizza in town, fight me', 'Bandra', 940],
    ['1540039155733-5bb30b53aa14', 'reel', 'A', 'crowd went crazy', 'NESCO', 5120],
    ['1509042239860-f550ce710b93', 'post', 'R', 'sunday slow mornings', 'Colaba', 412],
    ['1500530855697-b586d89ba3ee', 'vlog', 'K', 'road trip to the desert', 'Rajasthan', 1880],
    ['1514362545857-3bc16c4c7d1b', 'post', 'M', 'the old fashioned here hits', 'Khar', 233],
    ['1505236858219-8359eb29e329', 'reel', 'J', 'confetti cannon moment', 'Mahalaxmi', 3302],
    ['1544025162-d76694265947', 'post', 'P', 'ribs. that is all.', 'Andheri', 620],
    ['1559339352-11d035aa65de', 'post', 'T', 'lunch with a view', 'Goa', 1450],
    ['1470229722913-7c0e2dbbafd3', 'reel', 'V', 'festival season is back', 'Vagator', 7600],
    ['1504674900247-0877df9cc836', 'post', 'D', 'tasting menu night', 'Worli', 380],
    ['1567899378494-47b22a2ae96a', 'vlog', 'Y', 'yacht day, birthday edition', 'Gateway', 2240],
    ['1459749411175-04bf5292ceea', 'reel', 'H', 'lights, smoke, bass', 'Bengaluru', 2905],
    ['1555396273-367ea4eb4db5', 'post', 'G', 'new spot, who is coming', 'Kala Ghoda', 512],
    ['1506905925346-21bda4d32df4', 'vlog', 'I', 'sunrise above the clouds', 'Himachal', 4410],
    ['1574391884720-bbc3740c59d1', 'reel', 'S', 'afters in the warehouse', 'Delhi', 1990],
    ['1517248135467-4c7edcad34c4', 'post', 'A', 'date night, done right', 'Juhu', 760],
    ['1533174072545-7a4b6ad7a6c3', 'reel', 'K', 'confetti everywhere', 'Pune', 3120],
    ['1477959858617-67f85cf4f1df', 'post', 'R', 'city from up here', 'Lower Parel', 870],
    ['1470337458703-46ad1756a187', 'post', 'N', 'whiskey pour, slow mo', 'Bandra', 345],
    ['1516450360452-9312f5e86fc7', 'reel', 'M', 'when the lights hit', 'Mumbai', 4870],
    ['1488646953014-85cb44e25828', 'post', 'T', 'packing for the next one', null, 290],
    ['1492684223066-81342ee5ff30', 'reel', 'J', 'confetti rain', 'Goa', 6230],
    ['1517685352821-92cf88aee5a5', 'post', 'P', 'window seat views', null, 610],
  ] as Seed[]
).map(post('explore', false));

// ─────────────────────────────────────────────────────────────
// Memes: only used if the real feed is empty
// ─────────────────────────────────────────────────────────────
const meme = (id: string, photo: string, top: string, bottom: string, laughs: number): Meme => ({
  id: `demo-meme-${id}`,
  image: unsplash(photo, 900),
  top,
  bottom,
  template_id: null,
  author: { id: 'demo-meme-author', name: 'C', photo: null, is_me: false },
  laughs,
  laughed: false,
  shares: Math.round(laughs / 6),
  comment_count: Math.round(laughs / 12),
  saved: false,
  created_at: minutesAgo(60 + laughs / 10),
  tag: null,
  external: null,
  video: null,
});

export const DEMO_MEMES: Meme[] = [
  meme('1', '1519671482749-fd09be7ccebf', 'me: just one drink', 'also me at 3am', 1840),
  meme('2', '1501281668745-f7f57925c3b4', 'filming the whole concert', 'never watching it again', 2610),
  meme('3', '1565299624946-b28f40a0ae38', 'diet starts monday', 'which monday though', 1320),
  meme('4', '1500530855697-b586d89ba3ee', 'the group chat planning a trip', 'nobody actually going', 3050),
];
