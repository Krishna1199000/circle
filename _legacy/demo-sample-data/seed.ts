/**
 * Demo world — sample data used when the app runs without a Supabase project.
 * Everything here lives in memory and resets when you sign in again.
 */
import type { BadgeData } from '@/ui/Badge';
import type { OnboardingQuestion } from '@/types/models';

export const ME = 'demo-me';

export const img = (id: string, w = 900) => `https://images.unsplash.com/photo-${id}?w=${w}&auto=format&fit=crop&q=80`;

export const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

// ── Badges ────────────────────────────────────────────────────
const badge = (
  id: string,
  name: string,
  subtitle: string,
  icon_key: string,
  tier: BadgeData['tier'] = null,
  status: BadgeData['status'] = 'verified',
): BadgeData => ({ id, name, subtitle, icon_key, tier, status });

export const BADGES = {
  coldplay: badge('b-coldplay', 'Coldplay', 'Mumbai · Jan 2026', 'stage'),
  tomorrowland: badge('b-tomorrowland', 'Tomorrowland', 'Belgium · Jul 2026', 'ticket'),
  soho: badge('b-soho', 'Soho House', 'Insider · Mumbai', 'drink', 'insider'),
  bastian: badge('b-bastian', 'Bastian', 'Regular · Mumbai', 'dining', 'regular'),
  blueTokai: badge('b-bluetokai', 'Blue Tokai', 'Visited · Mumbai', 'coffee', 'visited'),
  tenClubs: badge('b-10clubs', '10 clubs', 'Collection', 'music'),
  lolla: badge('b-lolla', 'Lollapalooza India', 'Mumbai · Mar 2026', 'ticket'),
  antisocial: badge('b-antisocial', 'antiSOCIAL', 'Regular · Mumbai', 'music', 'regular'),
  nh7: badge('b-nh7', 'NH7 Weekender', 'Pune · Dec 2025', 'ticket'),
  f1: badge('b-f1', 'F1 Abu Dhabi', 'Yas Marina · Dec 2025', 'sports'),
  marathon: badge('b-marathon', 'Mumbai Marathon', 'Finisher · Jan 2026', 'barbell'),
  pendingBastian: badge('b-bastian-p', 'Bastian', 'Visited · Mumbai', 'dining', 'visited', 'pending'),
};

// ── Places with verified check-ins ("the scene") ──────────────
export type PlaceKind = 'club' | 'bar' | 'restaurant' | 'sports' | 'games' | 'house_party' | 'cafe';

export interface DemoPlace {
  id: string;
  name: string;
  kind: PlaceKind;
  area: string;
  image: string;
  distance_m: number;
  /** What's happening right now */
  vibe: string;
  open_until: string | null;
  /** Synthetic crowd size: [women, men] */
  crowd: [number, number];
}

export const PLACES: DemoPlace[] = [
  { id: 'pl-soho', name: 'Soho House', kind: 'club', area: 'Juhu', image: img('1566737236500-c8ac43014a67', 1200), distance_m: 800, vibe: 'Rooftop sundowner, DJ from 10', open_until: '2 AM', crowd: [7, 5] },
  { id: 'pl-trove9', name: 'Trove9', kind: 'bar', area: 'Bandra West', image: img('1514933651103-005eec06c04b', 1200), distance_m: 1500, vibe: 'Hip-hop Friday, it’s packed', open_until: '1:30 AM', crowd: [6, 6] },
  { id: 'pl-house', name: 'Rooftop house party', kind: 'house_party', area: 'Khar West', image: img('1530103862676-de8c9debad1d', 1200), distance_m: 1900, vibe: 'Hosted by Kabir, invite only', open_until: null, crowd: [4, 3] },
  { id: 'pl-bastian', name: 'Bastian at the Top', kind: 'restaurant', area: 'Dadar', image: img('1517248135467-4c7edcad34c4', 1200), distance_m: 2400, vibe: 'Seafood towers, sunset tables', open_until: '12:30 AM', crowd: [3, 3] },
  { id: 'pl-funplay', name: 'Funplay Box Cricket', kind: 'sports', area: 'Andheri West', image: img('1531415074968-036ba1b575da', 1200), distance_m: 3100, vibe: 'Floodlights on, 6-a-side', open_until: '1 AM', crowd: [2, 6] },
  { id: 'pl-levelup', name: 'Level Up Gaming Lounge', kind: 'games', area: 'Lower Parel', image: img('1542751371-adc38448a05e', 1200), distance_m: 4600, vibe: 'FIFA tourney + VR pods', open_until: '3 AM', crowd: [3, 5] },
  { id: 'pl-antisocial', name: 'antiSOCIAL', kind: 'club', area: 'Lower Parel', image: img('1574391884720-bbc3740c59d1', 1200), distance_m: 7200, vibe: 'Techno till late', open_until: '3 AM', crowd: [5, 6] },
  { id: 'pl-vashi', name: 'Vashi Social', kind: 'bar', area: 'Vashi, Navi Mumbai', image: img('1572116469696-31de0f17cc34', 1200), distance_m: 24000, vibe: 'Bollywood night, full house', open_until: '1:30 AM', crowd: [5, 5] },
];

const W_NAMES = ['Aisha', 'Riya', 'Meera', 'Diya', 'Anika', 'Saanvi', 'Kavya', 'Nisha', 'Simran', 'Alia', 'Jiya', 'Tanya', 'Rhea', 'Avni', 'Naina', 'Shreya', 'Isha', 'Zoya', 'Pia', 'Mahi', 'Gauri', 'Esha', 'Kriti', 'Sia', 'Tia', 'Anya', 'Mira', 'Ruhi', 'Nia', 'Vanya', 'Amara', 'Inaya', 'Pari', 'Trisha', 'Lavanya', 'Suhana'];
const M_NAMES = ['Aditya', 'Rahul', 'Karan', 'Yash', 'Neil', 'Ishaan', 'Varun', 'Aryan', 'Sahil', 'Reyansh', 'Kunal', 'Nikhil', 'Siddharth', 'Om', 'Veer', 'Parth', 'Rishi', 'Arnav', 'Dhruv', 'Kian', 'Shaan', 'Zayn', 'Rehan', 'Ayaan', 'Vivaan', 'Krish', 'Advait', 'Jay', 'Ranveer', 'Tejas', 'Hrithik', 'Samar', 'Laksh', 'Arin', 'Rudra', 'Kabeer', 'Mihir', 'Pranav', 'Ojas', 'Agastya'];
const W_PHOTOS = ['1534528741775-53994a69daeb', '1529626455594-4ff0802cfb7e', '1517841905240-472988babdf9', '1488426862026-3ee34a7d66df', '1494790108377-be9c29b29330', '1524504388940-b1c1722653e1', '1438761681033-6461ffad8d80', '1544005313-94ddf0286df2', '1531746020798-e6953c6e8e04', '1508214751196-bcfd4ca60f91', '1534751516642-a1af1ef26a56', '1517365830460-955ce3ccd263', '1487412720507-e7ab37603c6f'];
const M_PHOTOS = ['1507003211169-0a1dd7228f2d', '1500648767791-00dcc994a43e', '1472099645785-5658abf4ff4e', '1506794778202-cad84cf45f1d', '1519085360753-af0119f7cbe7', '1522075469751-3a6694fb2f61', '1504257432389-52343af06ae3', '1492562080023-ab3db95bfbce', '1539571696357-5a69c17a67c6'];
const W_REPLIES = ['heyy 👀', 'okay your badge shelf is kinda iconic', 'lmao stop', 'come say hi, I’m by the DJ'];
const M_REPLIES = ['yo!', 'haha fr', 'bet, see you there', 'that set was insane'];

/** Deterministic pseudo-random, so the demo crowd is the same every launch */
function rand(n: number) {
  const x = Math.sin(n * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

/** The synthetic crowd checked in at each place (first letters only until someone accepts) */
function crowd(): DemoPerson[] {
  const pool = Object.values(BADGES).filter((b) => b.status === 'verified');
  const out: DemoPerson[] = [];
  let w = 0;
  let m = 0;
  PLACES.forEach((pl, pi) => {
    const [women, men] = pl.crowd;
    for (let i = 0; i < women + men; i++) {
      const isWoman = i < women;
      const k = pi * 31 + i * 7;
      const name = isWoman ? W_NAMES[w++ % W_NAMES.length] : M_NAMES[m++ % M_NAMES.length];
      const photo = isWoman ? W_PHOTOS[k % W_PHOTOS.length] : M_PHOTOS[k % M_PHOTOS.length];
      const count = 1 + Math.floor(rand(k + 3) * 3);
      const badges = Array.from({ length: count }, (_, j) => pool[Math.floor(rand(k + j * 13) * pool.length)]).filter(
        (b, j, arr) => arr.indexOf(b) === j,
      );
      out.push({
        id: `c-${pl.id.slice(3)}-${i}`,
        first_name: name,
        full_name: `${name} ${String.fromCharCode(65 + Math.floor(rand(k + 5) * 26))}.`,
        username: `${name.toLowerCase()}.${pl.id.slice(3, 6)}${i}`,
        age: 20 + Math.floor(rand(k + 1) * 9),
        city: 'Mumbai',
        bio: '',
        instagram: null,
        photos: [img(photo)],
        badges,
        compatibility: 62 + Math.floor(rand(k + 2) * 34),
        distance_m: pl.distance_m,
        active: true,
        at_venue: false,
        replies: isWoman ? W_REPLIES : M_REPLIES,
        gender: isWoman ? 'woman' : 'man',
        place: pl.id,
        here_min: 4 + Math.floor(rand(k + 4) * 140),
      });
    }
  });
  return out;
}

/** Where your squad is when they're not at one of the scene places */
export const SQUAD_SPOTS: Record<string, { name: string; kind: PlaceKind; area: string; distance_m: number; min: number; live: boolean }> = {
  'p-zara': { name: 'Lollapalooza afterparty', kind: 'club', area: 'Mahalaxmi', distance_m: 6800, min: 60 * 9, live: false },
  'p-ira': { name: 'Blue Tokai', kind: 'cafe', area: 'Bandra West', distance_m: 1300, min: 60 * 3, live: false },
};

// ── People ────────────────────────────────────────────────────
export interface DemoPerson {
  id: string;
  first_name: string;
  full_name: string;
  /** Unique Circle username (like an Instagram ID) */
  username: string;
  age: number;
  city: string;
  bio: string;
  instagram: string | null;
  photos: string[];
  badges: BadgeData[];
  compatibility: number;
  distance_m: number;
  active: boolean;
  at_venue: boolean;
  replies: string[];
  gender: 'woman' | 'man';
  /** Scene place they're verified checked in at right now */
  place: string | null;
  /** Minutes since that check-in */
  here_min: number;
}

const WOMEN_IDS = new Set(['p-maya', 'p-zara', 'p-ira', 'p-tara', 'p-ananya', 'p-noor', 'p-sana', 'p-leah', 'p-kiara']);
/** Where the named people are right now (verified check-ins) */
const PLACED: Record<string, [string, number]> = {
  'p-maya': ['pl-soho', 35],
  'p-tara': ['pl-soho', 52],
  'p-ananya': ['pl-soho', 18],
  'p-vikram': ['pl-soho', 64],
  'p-noor': ['pl-trove9', 22],
  'p-leah': ['pl-trove9', 41],
  'p-kabir': ['pl-house', 70],
  'p-sana': ['pl-bastian', 28],
  'p-rohan': ['pl-bastian', 46],
  'p-dev': ['pl-funplay', 33],
  'p-arjun': ['pl-funplay', 12],
  'p-kiara': ['pl-levelup', 26],
};

type PersonInput = Omit<DemoPerson, 'city' | 'gender' | 'place' | 'here_min'> &
  Partial<Pick<DemoPerson, 'city' | 'gender' | 'place' | 'here_min'>>;

const person = (p: PersonInput): DemoPerson => ({
  city: 'Mumbai',
  gender: WOMEN_IDS.has(p.id) ? 'woman' : 'man',
  place: PLACED[p.id]?.[0] ?? null,
  here_min: PLACED[p.id]?.[1] ?? 0,
  ...p,
});

export const PEOPLE: DemoPerson[] = [
  // In your Circle
  person({
    id: 'p-maya', first_name: 'Maya', full_name: 'Maya Kapoor', username: 'maya.k', age: 26,
    bio: 'Architect by day. Chasing the best negroni in Bandra by night.',
    instagram: 'maya.kapoor', photos: [img('1534528741775-53994a69daeb'), img('1529626455594-4ff0802cfb7e')],
    badges: [BADGES.soho, BADGES.coldplay, BADGES.bastian], compatibility: 91, distance_m: 800, active: true, at_venue: true,
    replies: ['Ha, love that.', "I'm on the terrace if you're still here.", 'Okay, you have good taste.'],
  }),
  person({
    id: 'p-kabir', first_name: 'Kabir', full_name: 'Kabir Mehta', username: 'kabir.m', age: 28,
    bio: 'Techno, long runs, and whatever Anyma plays next.',
    instagram: 'kabirmehta', photos: [img('1507003211169-0a1dd7228f2d'), img('1500648767791-00dcc994a43e')],
    badges: [BADGES.antisocial, BADGES.tenClubs, BADGES.marathon, BADGES.tomorrowland], compatibility: 84, distance_m: 2400, active: true, at_venue: false,
    replies: ["You'd love that set. Next time, come.", 'Are you around this weekend?', 'Say less.'],
  }),
  person({
    id: 'p-zara', first_name: 'Zara', full_name: 'Zara Sheikh', username: 'zarasheikh', age: 25,
    bio: 'Front row or nothing.',
    instagram: 'zara.sheikh', photos: [img('1517841905240-472988babdf9'), img('1488426862026-3ee34a7d66df')],
    badges: [BADGES.coldplay, BADGES.lolla, BADGES.nh7], compatibility: 88, distance_m: 3600, active: false, at_venue: false,
    replies: ['Hi! Finally 🙂', "Coldplay was unreal, wasn't it?", 'Tell me more.'],
  }),
  person({
    id: 'p-ira', first_name: 'Ira', full_name: 'Ira Nair', username: 'ira.nair', age: 27,
    bio: 'Coffee, slow mornings, fast weekends.',
    instagram: null, photos: [img('1494790108377-be9c29b29330'), img('1524504388940-b1c1722653e1')],
    badges: [BADGES.blueTokai, BADGES.f1], compatibility: 79, distance_m: 5600, active: false, at_venue: false,
    replies: ['Blue Tokai tomorrow?', 'Haha, fair.', "I'm in."],
  }),
  // Sent you a request
  person({
    id: 'p-tara', first_name: 'Tara', full_name: 'Tara Singh', username: 'tara.s', age: 24,
    bio: 'Here for good music and better company.',
    instagram: 'tara.singh', photos: [img('1438761681033-6461ffad8d80'), img('1544005313-94ddf0286df2')],
    badges: [BADGES.soho, BADGES.antisocial], compatibility: 93, distance_m: 150, active: true, at_venue: true,
    replies: ['Glad you said yes.', "I'm by the bar, come say hi.", 'Your badge shelf is impressive.'],
  }),
  person({
    id: 'p-rohan', first_name: 'Rohan', full_name: 'Rohan Das', username: 'rohancooks', age: 29,
    bio: 'Chef. Will judge your biryani opinions.',
    instagram: 'rohan.cooks', photos: [img('1472099645785-5658abf4ff4e'), img('1506794778202-cad84cf45f1d')],
    badges: [BADGES.bastian, BADGES.f1], compatibility: 76, distance_m: 1900, active: false, at_venue: false,
    replies: ['Thanks for accepting!', 'Have you been to Bastian yet?', 'Dinner soon?'],
  }),
  // Around you (also the people you get matched with in Games)
  ...(
    [
      ['p-ananya', 'Ananya', 'ananya.r', 26, '1531746020798-e6953c6e8e04', [BADGES.soho, BADGES.lolla], 87, 200, true, true],
      ['p-vikram', 'Vikram', 'vikram.s', 30, '1519085360753-af0119f7cbe7', [BADGES.tomorrowland, BADGES.tenClubs, BADGES.antisocial], 82, 250, true, true],
      ['p-noor', 'Noor', 'noor.k', 25, '1508214751196-bcfd4ca60f91', [BADGES.coldplay], 80, 300, false, true],
      ['p-sana', 'Sana', 'sana.j', 27, '1534751516642-a1af1ef26a56', [BADGES.bastian, BADGES.blueTokai], 78, 1200, true, false],
      ['p-dev', 'Dev', 'devplays', 31, '1522075469751-3a6694fb2f61', [BADGES.marathon, BADGES.f1], 71, 2600, false, false],
      ['p-leah', 'Leah', 'leah.d', 24, '1517365830460-955ce3ccd263', [BADGES.nh7, BADGES.lolla, BADGES.coldplay], 74, 3900, true, false],
      ['p-arjun', 'Arjun', 'arjun.p', 29, '1504257432389-52343af06ae3', [BADGES.antisocial], 69, 4400, false, false],
      ['p-kiara', 'Kiara', 'kiara.m', 26, '1487412720507-e7ab37603c6f', [], 66, 8200, false, false],
    ] as [string, string, string, number, string, BadgeData[], number, number, boolean, boolean][]
  ).map(([id, first_name, username, age, photo, badges, compatibility, distance_m, active, at_venue]) =>
    person({
      id,
      first_name,
      full_name: `${first_name} R.`,
      username,
      age,
      bio: '',
      instagram: null,
      photos: [img(photo)],
      badges,
      compatibility,
      distance_m,
      active,
      at_venue,
      replies: ['Hey!', 'Nice to meet you.', 'Good game 👏'],
    }),
  ),
  // Squad, partying across the harbour
  person({
    id: 'p-urmil', first_name: 'Urmil', full_name: 'Urmil Shah', username: 'urmil.s', age: 24,
    bio: 'Navi Mumbai nights > everything. Fight me.',
    instagram: 'urmil.shah', photos: [img('1506794778202-cad84cf45f1d'), img('1500648767791-00dcc994a43e')],
    badges: [BADGES.tenClubs, BADGES.antisocial], compatibility: 86, distance_m: 24000, active: true, at_venue: false,
    place: 'pl-vashi', here_min: 48,
    replies: ['bro pull up, Vashi Social is going OFF', 'bringing the whole gang next week', 'haha say less'],
  }),
  ...crowd(),
];

export const CONNECTED = ['p-maya', 'p-kabir', 'p-zara', 'p-ira', 'p-urmil'];

export const INCOMING = [
  { id: 'r-tara', from: 'p-tara', note: 'saw you at Soho earlier. coldplay badge twins? 👀', venue: true, created_at: minutesAgo(25) },
  { id: 'r-rohan', from: 'p-rohan', note: null, venue: false, created_at: minutesAgo(60 * 20) },
];

export const VENUE = { venue_id: 'v-soho', name: 'Soho House Mumbai', category: 'lounge' };

// ── Your own member profile (for "Explore the demo") ──────────
export const AARAV = {
  first_name: 'Aarav',
  full_name: 'Aarav Malhotra',
  dob: '1997-04-12',
  gender: 'man',
  interested_in: ['women'],
  city: 'Mumbai',
  bio: 'Product designer. Rooftops, live sets, and the occasional 6am run.',
  username: 'aarav',
  instagram_handle: 'aarav.m',
  photos: [img('1492562080023-ab3db95bfbce'), img('1539571696357-5a69c17a67c6')],
  badges: [BADGES.coldplay, BADGES.soho, BADGES.blueTokai, BADGES.pendingBastian],
};

export const MYRA: typeof AARAV = {
  first_name: 'Myra',
  full_name: 'Myra Desai',
  dob: '2002-09-03',
  gender: 'woman',
  interested_in: ['men'],
  city: 'Mumbai',
  bio: 'Final year at NMIMS. Front row at every gig, last to leave every party.',
  username: 'myra',
  instagram_handle: 'myra.desai',
  photos: [img('1554151228-14d9def656e4'), img('1546961329-78bef0414d7c')],
  badges: [BADGES.lolla, BADGES.soho, BADGES.nh7],
};

export type PersonaKey = 'aarav' | 'myra';

export interface DemoRequest {
  id: string;
  from: string;
  note: string | null;
  venue: boolean;
  created_at: string;
}

/** The sign-in profiles. Each has its own requests in and out. */
export const PERSONAS: Record<
  PersonaKey,
  { profile: typeof AARAV; incoming: DemoRequest[]; sent: { to: string; ago: number }[]; accepted: { to: string; ago: number }[] }
> = {
  aarav: {
    profile: AARAV,
    incoming: INCOMING,
    sent: [
      { to: 'p-ananya', ago: 50 },
      { to: 'c-trove9-1', ago: 15 },
    ],
    accepted: [{ to: 'p-sana', ago: 60 * 3 }],
  },
  myra: {
    profile: MYRA,
    incoming: [
      { id: 'r-vikram', from: 'p-vikram', note: 'ok the Lolla badge is a flex. Soho terrace?', venue: true, created_at: minutesAgo(18) },
      { id: 'r-arjun', from: 'p-arjun', note: 'need one more for box cricket, you in? 🏏', venue: true, created_at: minutesAgo(70) },
    ],
    sent: [{ to: 'c-soho-8', ago: 35 }],
    accepted: [{ to: 'p-dev', ago: 60 * 4 }],
  },
};

// ── Stories & snaps ───────────────────────────────────────────
export const STORIES = [
  { id: 's-1', user_id: 'p-maya', media_key: img('1514362545857-3bc16c4c7d1b'), media_type: 'photo' as const, created_at: minutesAgo(45) },
  { id: 's-2', user_id: 'p-maya', media_key: img('1519501025264-65ba15a82390'), media_type: 'photo' as const, created_at: minutesAgo(20) },
  { id: 's-3', user_id: 'p-zara', media_key: img('1501281668745-f7f57925c3b4'), media_type: 'photo' as const, created_at: minutesAgo(180) },
  { id: 's-4', user_id: 'p-kabir', media_key: img('1492684223066-81342ee5ff30'), media_type: 'photo' as const, created_at: minutesAgo(300) },
];

export const SNAPS = [
  { snap_id: 'snap-1', sender_id: 'p-maya', media_key: img('1414235077428-338989a2e8c0'), media_type: 'photo' as const, created_at: minutesAgo(12) },
];

// ── Chats ─────────────────────────────────────────────────────
export const CHATS: { with: string; messages: { from: 'me' | 'them'; body?: string; share?: string; ago: number; read?: boolean; reaction?: string }[] }[] = [
  {
    with: 'p-maya',
    messages: [
      { from: 'them', body: 'Your Coldplay badge made me so jealous', ago: 60 * 6, read: true },
      { from: 'me', body: 'Worth every second of the queue', ago: 60 * 6 - 5, read: true, reaction: '😂' },
      { from: 'them', body: 'Soho tonight?', ago: 60 * 2, read: true },
      { from: 'me', body: 'Already here. Terrace.', ago: 60 * 2 - 3, read: true },
      { from: 'them', body: 'On my way 🙂', ago: 14 },
    ],
  },
  {
    with: 'p-kabir',
    messages: [
      { from: 'them', share: 'vlog:vl-1', ago: 60 * 4, read: true },
      { from: 'me', body: 'That drop though', ago: 60 * 4 - 2, read: true, reaction: '🔥' },
      { from: 'me', share: 'event:ev-nucleya', ago: 60 * 3 + 30, read: true },
      { from: 'them', body: 'Next time you are coming', ago: 60 * 3, read: true },
    ],
  },
  { with: 'p-zara', messages: [] },
  {
    with: 'p-ira',
    messages: [
      { from: 'me', body: 'Blue Tokai this weekend?', ago: 60 * 30, read: true },
      { from: 'them', body: 'Only if you let me pick the beans', ago: 60 * 29, read: true },
    ],
  },
];

// ── Check-ins: verification photos become automatic story highlights ──
export interface DemoCheckIn {
  id: string;
  user_id: string;
  venue_name: string;
  /** club | concert | dining | party | outdoor */
  category: string;
  image: string;
  created_at: string;
}

export const CHECKINS: DemoCheckIn[] = [
  { id: 'ci-1', user_id: ME, venue_name: 'Soho House Mumbai', category: 'club', image: img('1519501025264-65ba15a82390'), created_at: minutesAgo(60 * 2) },
  { id: 'ci-2', user_id: ME, venue_name: 'antiSOCIAL', category: 'club', image: img('1516450360452-9312f5e86fc7'), created_at: minutesAgo(60 * 26) },
  { id: 'ci-3', user_id: ME, venue_name: 'Coldplay, DY Patil', category: 'concert', image: img('1470229722913-7c0e2dbbafd3'), created_at: minutesAgo(60 * 24 * 40) },
  { id: 'ci-4', user_id: ME, venue_name: 'Lollapalooza India', category: 'concert', image: img('1501281668745-f7f57925c3b4'), created_at: minutesAgo(60 * 24 * 12) },
  { id: 'ci-5', user_id: ME, venue_name: 'Bastian', category: 'dining', image: img('1414235077428-338989a2e8c0'), created_at: minutesAgo(60 * 24 * 3) },
  { id: 'ci-6', user_id: ME, venue_name: "Maya's rooftop party", category: 'party', image: img('1530103862676-de8c9debad1d'), created_at: minutesAgo(60 * 24 * 6) },
  { id: 'ci-7', user_id: 'p-maya', venue_name: 'Soho House Mumbai', category: 'club', image: img('1514362545857-3bc16c4c7d1b'), created_at: minutesAgo(60 * 3) },
  { id: 'ci-8', user_id: 'p-maya', venue_name: 'Coldplay, DY Patil', category: 'concert', image: img('1514525253161-7a46d19cd819'), created_at: minutesAgo(60 * 24 * 40) },
  { id: 'ci-9', user_id: 'p-maya', venue_name: 'Casa Lume', category: 'dining', image: img('1555396273-367ea4eb4db5'), created_at: minutesAgo(60 * 24 * 2) },
  { id: 'ci-10', user_id: 'p-kabir', venue_name: 'Basement 9', category: 'club', image: img('1574391884720-bbc3740c59d1'), created_at: minutesAgo(60 * 20) },
  { id: 'ci-11', user_id: 'p-kabir', venue_name: 'Rally Pickleball Club', category: 'outdoor', image: img('1626224583764-f87db24ac4ea'), created_at: minutesAgo(60 * 24 * 4) },
  { id: 'ci-12', user_id: 'p-zara', venue_name: 'Lollapalooza India', category: 'concert', image: img('1540039155733-5bb30b53aa14'), created_at: minutesAgo(60 * 24 * 12) },
];

// ── Places you could claim a badge for ────────────────────────
export const CLAIMABLE = [
  { venue_id: 'v-soho', name: 'Soho House Mumbai', category: 'lounge', last_seen: minutesAgo(2), event_id: null, event_name: null },
  { venue_id: 'v-antisocial', name: 'antiSOCIAL', category: 'club', last_seen: minutesAgo(60 * 14), event_id: 'e-anyma', event_name: 'Anyma Live' },
  { venue_id: 'v-bluetokai', name: 'Blue Tokai, Bandra', category: 'cafe', last_seen: minutesAgo(60 * 6), event_id: null, event_name: null },
];

// ── Onboarding conversation (mirrors supabase/migrations/…_content.sql) ──
const q = (
  key: string,
  position: number,
  type: OnboardingQuestion['type'],
  prompts: string[],
  options: [string, string][] = [],
  meta: OnboardingQuestion['meta'] = {},
): OnboardingQuestion => ({
  id: `q-${key}`,
  key,
  position,
  type,
  prompts,
  options: options.map(([value, label]) => ({ value, label })),
  meta,
});

export const QUESTIONS: OnboardingQuestion[] = [
  q('first_name', 10, 'text', ["Welcome to Circle. Let's keep this easy.", 'First, what should people call you?'], [], { profile_field: 'first_name', placeholder: 'First name', max_length: 40, autocapitalize: 'words' }),
  q('full_name', 20, 'text', ['And your full name? Only people in your Circle will ever see it.'], [], { profile_field: 'full_name', placeholder: 'Full name', max_length: 80, autocapitalize: 'words' }),
  q('username', 25, 'text', ["Now pick a username. It's how people find you on Circle, and it's yours alone."], [], { profile_field: 'username', placeholder: 'username', prefix: '@', max_length: 24, autocapitalize: 'none', unique: true }),
  q('dob', 30, 'date', ["Nice to meet you, {first_name}. When's your birthday?"], [], { profile_field: 'dob', min_age: 18 }),
  q('gender', 40, 'single', ['How do you identify?'], [['woman', 'Woman'], ['man', 'Man'], ['nonbinary', 'Non-binary']], { profile_field: 'gender' }),
  q('interested_in', 50, 'multi', ['And who would you like to meet?'], [['women', 'Women'], ['men', 'Men'], ['everyone', 'Everyone']], { profile_field: 'interested_in', exclusive: ['everyone'] }),
  q('city', 60, 'text', ['Which city are you in most of the time?'], [], { profile_field: 'city', placeholder: 'City', max_length: 80, autocapitalize: 'words' }),
  q('friday_night', 70, 'single', ['Friday night. Where are we most likely to find you?'], [['rooftop', 'Rooftop bar'], ['club', 'Club'], ['gig', 'Live gig'], ['dinner', 'Dinner somewhere quiet'], ['home', 'Home, honestly']], { reply: 'Noted.' }),
  q('music', 80, 'multi', ["What's playing while you get ready?"], [['house', 'House'], ['techno', 'Techno'], ['hiphop', 'Hip-hop'], ['rnb', 'R&B'], ['bollywood', 'Bollywood'], ['indie', 'Indie'], ['pop', 'Pop'], ['jazz', 'Jazz'], ['rock', 'Rock'], ['classical', 'Classical']]),
  q('scenes', 90, 'multi', ['Which scenes feel like yours? Pick as many as you like.'], [['clubbing', 'Clubbing'], ['fine_dining', 'Fine dining'], ['cafes', 'Cafés'], ['concerts', 'Concerts'], ['travel', 'Travel'], ['fitness', 'Fitness'], ['art', 'Art'], ['sports', 'Sports']], { reply: 'Good taste.' }),
  q('drinking', 100, 'single', ['Do you drink?'], [['often', 'Yes, happily'], ['socially', 'Socially'], ['rarely', 'Rarely'], ['never', 'Never']]),
  q('smoking', 110, 'single', ['And smoking?'], [['never', 'Never'], ['socially', 'Socially'], ['regularly', 'Regularly']]),
  q('intent', 120, 'single', ['What brings you to Circle?'], [['dating', 'Dating'], ['friends', 'Friends'], ['networking', 'Networking'], ['open', 'See where it goes']]),
  q('pace', 130, 'slider', ["Calm or wild — where's your life at right now?"], [], { min: 1, max: 5, min_label: 'Calm', max_label: 'Wild', labels: ['Slow evenings', 'Mostly calm', 'A bit of both', 'Out often', 'Always out'] }),
  q('budget', 140, 'single', ['A good night out usually looks like…'], [['easy', 'Keep it easy'], ['nice', 'Nice, not crazy'], ['all_out', 'Go all out']]),
  q('photos', 150, 'photos', ['Last thing. Add at least two photos — recent, and actually you.'], [], { min_count: 2, max_count: 6, reply: 'You look great. Seriously.' }),
  q('instagram', 160, 'text', ['Want people in your Circle to be able to follow you on Instagram? Add your username, or skip it.'], [], { profile_field: 'instagram_handle', placeholder: 'username', prefix: '@', max_length: 30, autocapitalize: 'none', optional: true, skip_label: 'Skip' }),
];
