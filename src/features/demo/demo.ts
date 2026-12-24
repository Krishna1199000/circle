/**
 * Demo content: fills Home (Circle tonight, My circle) and the Explore feed while there aren't
 * enough real people, places and posts yet. Everything here is made up (venue names, people) and
 * every id starts with "demo-", so actions on it never reach the server.
 *
 * Turn it all off with SHOW_DEMO = false once the app has real activity.
 *
 * Photos are from Unsplash (Unsplash License) and clips from Mixkit (Mixkit License), both free to
 * use, streamed from their CDNs. People show only their first letter, the same rule as for real
 * strangers, so no stock faces pose as members.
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

/** A Mixkit clip: its 720p MP4 and the poster frame that shows until it plays */
const mixkit = (id: number) => ({
  image: `https://assets.mixkit.co/videos/${id}/${id}-thumb-720-0.jpg`,
  video: `https://assets.mixkit.co/videos/${id}/${id}-720.mp4`,
});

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
  {
    id: 'demo-place-velvet',
    name: 'Velvet Room',
    kind: 'bar',
    area: 'Colaba',
    image: unsplash('1514362545857-3bc16c4c7d1b', 1000),
    distance_m: 6800,
    vibe: 'Jazz, low lights, stiff drinks',
    open_until: '1 AM',
    here: 9,
    women: 5,
    men: 4,
    squad_here: 1,
    first_gender: 'woman',
    people: people('velvet', 7, 4),
  },
  {
    id: 'demo-place-thirdwave',
    name: 'Third Wave Social',
    kind: 'cafe',
    area: 'Versova',
    image: unsplash('1509042239860-f550ce710b93', 1000),
    distance_m: 3100,
    vibe: 'Late-night coffee and board games',
    open_until: '11:30 PM',
    here: 5,
    women: 2,
    men: 3,
    squad_here: 0,
    first_gender: null,
    people: people('thirdwave', 5, 2),
  },
];

export const DEMO_SQUAD: SquadMember[] = [
  { user_id: 'demo-sq-aanya', first_name: 'Aanya', photo: null, place_id: 'demo-place-luna', place_name: 'Luna Rooftop', kind: 'bar', area: 'Bandra West', image: unsplash('1566737236500-c8ac43014a67', 400), distance_m: 1200, min: 42, live: true, crowd: 14 },
  { user_id: 'demo-sq-kabir', first_name: 'Kabir', photo: null, place_id: 'demo-place-b21', place_name: 'Basement 21', kind: 'club', area: 'Lower Parel', image: unsplash('1470225620780-dba8ba36b745', 400), distance_m: 4300, min: 18, live: true, crowd: 23 },
  { user_id: 'demo-sq-ishita', first_name: 'Ishita', photo: null, place_id: 'demo-place-velvet', place_name: 'Velvet Room', kind: 'bar', area: 'Colaba', image: unsplash('1514362545857-3bc16c4c7d1b', 400), distance_m: 6800, min: 64, live: true, crowd: 9 },
  { user_id: 'demo-sq-tara', first_name: 'Tara', photo: null, place_id: 'demo-place-luna', place_name: 'Luna Rooftop', kind: 'bar', area: 'Bandra West', image: unsplash('1566737236500-c8ac43014a67', 400), distance_m: 1200, min: 7, live: true, crowd: 14 },
  { user_id: 'demo-sq-meera', first_name: 'Meera', photo: null, place_id: null, place_name: null, kind: null, area: 'Andheri', image: null, distance_m: null, min: 95, live: false, crowd: null },
  { user_id: 'demo-sq-dev', first_name: 'Dev', photo: null, place_id: null, place_name: null, kind: null, area: 'Bandra', image: null, distance_m: null, min: 30, live: false, crowd: null },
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

/** [Unsplash photo id, or a Mixkit clip number, kind, author, caption, place, likes] */
type Seed = [media: string | number, kind: FeedKind, name: string, caption: string, place: string | null, likes: number];

const post = (prefix: string, connected: boolean) => ([media, kind, name, caption, place, likes]: Seed, i: number): FeedItem => ({
  id: `demo-${prefix}-${i}`,
  kind,
  ...(typeof media === 'number' ? mixkit(media) : { image: unsplash(media, 1080), video: null }),
  author: { id: `demo-${prefix}-u${i}`, name, photo: null, connected },
  caption,
  place,
  likes,
  comments: Math.round(likes / 9),
  created_at: minutesAgo(20 + i * 47),
});

export const DEMO_CIRCLE: FeedItem[] = (
  [
    [4026, 'reel', 'Kabir', 'b2b set went off last night', 'Basement 21', 612],
    ['1529333166437-7750a6dd5a70', 'post', 'Aanya', 'golden hour on the roof, again', 'Luna Rooftop', 214],
    [46896, 'reel', 'Tara', 'the squad on the floor at 2am', 'Luna Rooftop', 503],
    ['1496024840928-4c417adf211d', 'vlog', 'Meera', 'holi 2026, the full chaos', 'Juhu', 1204],
    [4456, 'vlog', 'Ishita', 'beach day, no phones (mostly)', 'Goa', 742],
    [478, 'reel', 'Aanya', 'she sang our song', 'NESCO', 389],
    ['1519671482749-fd09be7ccebf', 'post', 'Rohan', 'one more round they said', 'Saffron & Smoke', 96],
    [42398, 'reel', 'Dev', 'sunset set, desert edition', 'Rajasthan', 1880],
    ['1528127269322-539801943592', 'vlog', 'Ishita', '3 days in Halong Bay', 'Vietnam', 742],
    [4064, 'reel', 'Meera', 'new year from the terrace', 'Worli', 2310],
    ['1551024709-8f23befc6f87', 'post', 'Dev', 'new cocktail menu is a 10', 'Luna Rooftop', 58],
    [47568, 'reel', 'Rohan', 'jam night, I finally played', 'Third Wave Social', 177],
  ] as Seed[]
).map(post('circle', true));

// Big tiles are every 6th from 0 (0, 6, 12...): clips land there, so the grid moves
export const DEMO_EXPLORE: FeedItem[] = (
  [
    [14088, 'reel', 'S', 'festival lights hit different', 'Vagator', 7600],
    ['1565299624946-b28f40a0ae38', 'post', 'N', 'best pizza in town, fight me', 'Bandra', 940],
    [833, 'reel', 'A', 'deck check', 'Lower Parel', 2810],
    ['1509042239860-f550ce710b93', 'post', 'R', 'sunday slow mornings', 'Colaba', 412],
    ['1500530855697-b586d89ba3ee', 'vlog', 'K', 'road trip to the desert', 'Rajasthan', 1880],
    ['1514362545857-3bc16c4c7d1b', 'post', 'M', 'the old fashioned here hits', 'Khar', 233],
    [48507, 'reel', 'J', 'when the lights go blue', 'Mahalaxmi', 3302],
    ['1544025162-d76694265947', 'post', 'P', 'ribs. that is all.', 'Andheri', 620],
    [4043, 'reel', 'T', 'friday at the bar', 'Kala Ghoda', 1450],
    ['1470229722913-7c0e2dbbafd3', 'post', 'V', 'festival season is back', 'Vagator', 2600],
    ['1504674900247-0877df9cc836', 'post', 'D', 'tasting menu night', 'Worli', 380],
    [23208, 'reel', 'Y', 'vinyl only tonight', 'Bandra', 990],
    [4186, 'reel', 'H', 'front row, no regrets', 'Bengaluru', 4905],
    ['1555396273-367ea4eb4db5', 'post', 'G', 'new spot, who is coming', 'Kala Ghoda', 512],
    ['1506905925346-21bda4d32df4', 'vlog', 'I', 'sunrise above the clouds', 'Himachal', 4410],
    [25242, 'reel', 'S', 'the knobs that run the night', 'Delhi', 1990],
    ['1517248135467-4c7edcad34c4', 'post', 'A', 'date night, done right', 'Juhu', 760],
    ['1533174072545-7a4b6ad7a6c3', 'post', 'K', 'confetti everywhere', 'Pune', 3120],
    [14085, 'reel', 'R', 'hands up for the drop', 'NESCO', 6120],
    ['1477959858617-67f85cf4f1df', 'post', 'N', 'city from up here', 'Lower Parel', 870],
    [40105, 'reel', 'M', 'warehouse afters', 'Delhi', 2240],
    ['1470337458703-46ad1756a187', 'post', 'T', 'whiskey pour, slow mo', 'Bandra', 345],
    ['1567899378494-47b22a2ae96a', 'vlog', 'J', 'yacht day, birthday edition', 'Gateway', 2240],
    [4185, 'reel', 'P', 'open air, all night', 'Goa', 3870],
    [48510, 'reel', 'D', 'red room energy', 'Lower Parel', 5230],
    ['1488646953014-85cb44e25828', 'post', 'Y', 'packing for the next one', null, 290],
    [486, 'reel', 'H', 'colours at the gig', 'Bengaluru', 1340],
    ['1492684223066-81342ee5ff30', 'post', 'G', 'confetti rain', 'Goa', 6230],
    ['1517685352821-92cf88aee5a5', 'post', 'I', 'window seat views', null, 610],
    [14105, 'reel', 'S', 'blue hour on the floor', 'Mumbai', 2780],
    [46874, 'reel', 'A', 'birthday turned rave', 'Khar', 4120],
    ['1559339352-11d035aa65de', 'post', 'K', 'lunch with a view', 'Goa', 1450],
    ['1459749411175-04bf5292ceea', 'post', 'R', 'lights, smoke, bass', 'Bengaluru', 2905],
    [4064, 'reel', 'N', 'fireworks from the beach', 'Goa', 8120],
    ['1574391884720-bbc3740c59d1', 'post', 'M', 'afters in the warehouse', 'Delhi', 1990],
    ['1516450360452-9312f5e86fc7', 'post', 'T', 'when the lights hit', 'Mumbai', 4870],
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
  meme('5', '1470225620780-dba8ba36b745', 'dj: this next one is for the real ones', 'it is the same song again', 2210),
  meme('6', '1509042239860-f550ce710b93', 'me after 1 coffee', 'ready to start 4 businesses', 1765),
  meme('7', '1514362545857-3bc16c4c7d1b', 'bartender: anything else?', 'my bank account: please no', 2480),
  meme('8', '1566737236500-c8ac43014a67', 'rooftop at 7pm: just vibes', 'rooftop at 1am: deep life talks', 1990),
  meme('9', '1488646953014-85cb44e25828', 'packing for 3 days', '9 outfits per day', 2875),
  meme('10', '1544025162-d76694265947', 'we should eat healthy', 'orders the ribs anyway', 1540),
];
