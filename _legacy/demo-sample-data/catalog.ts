/**
 * Demo catalogue for Explore, Games and Vlogs. Venue and event names are fictional so the demo
 * never implies real partnerships or discounts. Artist names are the client's own tier examples.
 */
import type { ArtistTier, EventItem, GameInfo, HouseParty, InviteLink, InvitePlace, Package, Venue, Verdict } from '@/types/explore';
import type { Moment } from '@/types/memories';
import type { EntryPrices, LookingFor } from '@/types/plusone';
import type { Artist, ArtistPackage, ArtistReview } from '@/types/artists';
import type { LiveStream, Vlog, VlogCategory } from '@/types/vlogs';
import { BADGES, img, minutesAgo } from './seed';

export const VIDEO = 'https://samplelib.com/mp4';

/** ISO time `days` from today at hh:mm local time */
export const at = (days: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const pkg = (id: string, name: string, description: string, price: number, per: Package['per']): Package => ({
  id,
  name,
  description,
  price,
  per,
});

const verdict = (score: number, reasons: string[]): Verdict => ({
  score,
  label: score >= 8 ? 'Worth it' : score >= 6.5 ? 'Good night' : 'Maybe skip',
  reasons,
});

/** Crowd seeds reference people by id; the backend turns them into faces using your current Circle. */
export interface CrowdSeed {
  going: number;
  women_pct: number;
  age_bands: { label: string; pct: number }[];
  ids: string[];
}

const crowd = (going: number, women_pct: number, ids: string[], young = 45): CrowdSeed => ({
  going,
  women_pct,
  ids,
  age_bands: [
    { label: '18–24', pct: young },
    { label: '25–30', pct: Math.round((100 - young) * 0.7) },
    { label: '30+', pct: 100 - young - Math.round((100 - young) * 0.7) },
  ],
});

export type VenueSeed = Omit<Venue, 'crowd' | 'entry'> & { crowd: CrowdSeed | null; checkin_code: string };
export type EventSeed = Omit<EventItem, 'crowd'> & { crowd: CrowdSeed };

const base = {
  gallery: [] as string[],
  discount: null,
  discount_pct: 0,
  verdict: null,
  tonight: null,
  crowd: null,
  vibe: [],
  packages: [],
  slots: [],
  sport: null,
  min_spend: null,
};

// ─────────────────────────────────────────────────────────────
// Clubs & lounges
// ─────────────────────────────────────────────────────────────
export const CLUBS: VenueSeed[] = [
  {
    ...base,
    id: 'v-basement9', kind: 'club', name: 'Basement 9', area: 'Lower Parel', city: 'Mumbai',
    image: img('1574391884720-bbc3740c59d1', 1200),
    gallery: [img('1516450360452-9312f5e86fc7', 1200), img('1492684223066-81342ee5ff30', 1200), img('1506157786151-b8491531f063', 1200)],
    distance_km: 2.1, rating: 4.6, tags: ['Techno', 'Underground', 'Late night'],
    price_label: 'Cover ₹1,500', hours: '10 PM – 4 AM', open_now: true, checkin_code: 'B9-4471',
    about: 'A low-ceilinged concrete room with a Funktion-One rig and the city’s most loyal techno crowd. No photos on the floor.',
    verdict: verdict(8.8, ['Crowd matches 84% of your vibe', '6 people from your Circle are going', 'Headliner is trending this week']),
    tonight: { title: 'Afterhours: Rhythm Unit', artist: 'Aerreo', genre: 'Melodic techno', starts: '11:30 PM' },
    crowd: crowd(214, 46, ['p-kabir', 'p-tara', 'p-vikram', 'p-ananya', 'p-arjun', 'p-dev'], 38),
    vibe: [{ label: 'Energy', value: 0.92 }, { label: 'Dance floor', value: 0.95 }, { label: 'Conversation', value: 0.2 }, { label: 'Dress code', value: 0.55 }],
    packages: [
      pkg('b9-entry', 'Guest list entry', 'Entry before 12:30 AM, one drink', 1500, 'person'),
      pkg('b9-couple', 'Couple entry', 'Entry for two, two drinks', 2500, 'group'),
      pkg('b9-table', 'Table for 6', 'Reserved booth, ₹20,000 redeemable on drinks', 20000, 'table'),
    ],
    min_spend: 150000,
  },
  {
    ...base,
    id: 'v-soho', kind: 'club', name: 'Soho House Mumbai', area: 'Juhu', city: 'Mumbai',
    image: img('1519501025264-65ba15a82390', 1200),
    gallery: [img('1514362545857-3bc16c4c7d1b', 1200), img('1470337458703-46ad1756a187', 1200)],
    distance_km: 0.1, rating: 4.8, tags: ['Members', 'Rooftop', 'Lounge'],
    price_label: 'Members & guests', hours: '7 AM – 1:30 AM', open_now: true, checkin_code: 'SOHO-7K2Q',
    about: 'Rooftop pool, a long terrace bar and a crowd that stays for one more. Guests need a member or a Circle booking.',
    verdict: verdict(9.1, ['You’re here now', 'Tara and 4 others nearby are here', 'Sunset terrace sets until 9 PM']),
    tonight: { title: 'Terrace Sessions', artist: 'Noxa', genre: 'Deep house', starts: '8:00 PM' },
    crowd: crowd(96, 52, ['p-maya', 'p-tara', 'p-ananya', 'p-noor', 'p-vikram'], 30),
    vibe: [{ label: 'Energy', value: 0.6 }, { label: 'Dance floor', value: 0.35 }, { label: 'Conversation', value: 0.85 }, { label: 'Dress code', value: 0.8 }],
    packages: [
      pkg('soho-guest', 'Guest pass', 'Terrace access tonight, one cocktail', 3000, 'person'),
      pkg('soho-dinner', 'Terrace dinner for two', 'Set menu and a bottle of wine', 9000, 'group'),
    ],
    min_spend: 250000,
  },
  {
    ...base,
    id: 'v-kinetic', kind: 'club', name: 'Kinetic', area: 'Worli', city: 'Mumbai',
    image: img('1506157786151-b8491531f063', 1200),
    gallery: [img('1540039155733-5bb30b53aa14', 1200), img('1524368535928-5b5e00ddc76b', 1200)],
    distance_km: 3.4, rating: 4.4, tags: ['Bollywood', 'Commercial', 'Big room'],
    price_label: 'Cover ₹2,000', hours: '9 PM – 3 AM', open_now: true, checkin_code: 'KIN-2093',
    about: 'Huge LED wall, bigger sound, and the dance floor of choice for birthdays and bachelorettes.',
    verdict: verdict(7.2, ['Busy crowd, long entry queue', 'Music leans commercial', '2 people from your Circle going']),
    tonight: { title: 'Bollywood Bass Night', artist: 'Jayzee', genre: 'Bollywood x House', starts: '10:30 PM' },
    crowd: crowd(388, 55, ['p-zara', 'p-leah', 'p-sana', 'p-kiara'], 55),
    vibe: [{ label: 'Energy', value: 0.9 }, { label: 'Dance floor', value: 0.88 }, { label: 'Conversation', value: 0.15 }, { label: 'Dress code', value: 0.6 }],
    packages: [
      pkg('kin-entry', 'Stag / single entry', 'Entry with one drink', 2000, 'person'),
      pkg('kin-table', 'Table for 8', 'VIP table near the booth, ₹30,000 on drinks', 30000, 'table'),
    ],
    min_spend: 200000,
  },
  {
    ...base,
    id: 'v-ninelives', kind: 'club', name: 'Nine Lives', area: 'Bandra', city: 'Mumbai',
    image: img('1543007630-9710e4a00a20', 1200),
    gallery: [img('1572116469696-31de0f17cc34', 1200)],
    distance_km: 1.2, rating: 4.5, tags: ['Cocktails', 'Hip-hop', 'R&B'],
    price_label: '₹3,000 for two', hours: '7 PM – 1:30 AM', open_now: true, checkin_code: 'NL-5561',
    about: 'A speakeasy behind a record store. Hip-hop Thursdays, R&B Saturdays, and a bartender who remembers your order.',
    verdict: verdict(8.3, ['Great for a smaller group', 'Your music match: 78%', 'Quiet until 11 PM']),
    tonight: { title: 'R&B Slow Jams', artist: 'DJ Ritz', genre: 'R&B / Hip-hop', starts: '10:00 PM' },
    crowd: crowd(74, 50, ['p-ira', 'p-sana', 'p-noor'], 35),
    vibe: [{ label: 'Energy', value: 0.65 }, { label: 'Dance floor', value: 0.5 }, { label: 'Conversation', value: 0.7 }, { label: 'Dress code', value: 0.4 }],
    packages: [pkg('nl-table', 'Table for 4', 'Reserved table till 1 AM', 4000, 'table')],
    min_spend: 100000,
  },
  {
    ...base,
    id: 'v-aurum', kind: 'club', name: 'Aurum Rooftop', area: 'Juhu', city: 'Mumbai',
    image: img('1470337458703-46ad1756a187', 1200),
    gallery: [img('1519501025264-65ba15a82390', 1200)],
    distance_km: 0.9, rating: 4.3, tags: ['Rooftop', 'Sunset', 'House'],
    price_label: '₹4,000 for two', hours: '5 PM – 1 AM', open_now: true, checkin_code: 'AUR-8802',
    about: 'The sea on one side, the skyline on the other. Arrive before 6:30 for the sunset tables.',
    verdict: verdict(7.8, ['Best at sunset', 'Crowd skews 25–30', 'Pricey cocktails']),
    tonight: { title: 'Sundowner', artist: 'Noxa', genre: 'Afro house', starts: '6:00 PM' },
    crowd: crowd(132, 48, ['p-maya', 'p-leah'], 30),
    vibe: [{ label: 'Energy', value: 0.55 }, { label: 'Dance floor', value: 0.3 }, { label: 'Conversation', value: 0.8 }, { label: 'Dress code', value: 0.7 }],
    packages: [pkg('aur-sunset', 'Sunset table for 4', 'Sea-facing table, 6–9 PM', 6000, 'table')],
    min_spend: 180000,
  },
];

// ─────────────────────────────────────────────────────────────
// Restaurants (dining with Circle discounts)
// ─────────────────────────────────────────────────────────────
const DINNER_SLOTS = ['7:00 PM', '7:30 PM', '8:00 PM', '8:30 PM', '9:00 PM', '9:30 PM', '10:00 PM'];

export const RESTAURANTS: VenueSeed[] = [
  {
    ...base,
    id: 'r-casalume', kind: 'restaurant', name: 'Casa Lume', area: 'Juhu', city: 'Mumbai',
    image: img('1555396273-367ea4eb4db5', 1200), gallery: [img('1565299624946-b28f40a0ae38', 1200)],
    distance_km: 0.8, rating: 4.7, tags: ['Italian', 'Wood-fired', 'Date night'],
    price_label: '₹3,200 for two', hours: '12 PM – 1 AM', open_now: true, checkin_code: 'CL-1180',
    discount: 'Flat 20% off when you book on Circle', discount_pct: 20,
    about: 'Hand-rolled pasta, a wood-fired oven and candlelight that does half the work for you.',
    verdict: verdict(8.6, ['Maya was here 2 days ago', 'Great for a first date', '20% off through Circle']),
    slots: DINNER_SLOTS,
  },
  {
    ...base,
    id: 'r-saffron', kind: 'restaurant', name: 'Saffron & Smoke', area: 'Colaba', city: 'Mumbai',
    image: img('1552566626-52f8b828add9', 1200), gallery: [img('1544025162-d76694265947', 1200)],
    distance_km: 9.4, rating: 4.5, tags: ['Modern Indian', 'Tasting menu', 'Cocktails'],
    price_label: '₹4,500 for two', hours: '7 PM – 12:30 AM', open_now: true, checkin_code: 'SS-3320',
    discount: '15% off + welcome cocktail', discount_pct: 15,
    about: 'A nine-course tasting menu built around a tandoor and a smoker. Book the chef’s counter.',
    verdict: verdict(8.1, ['Tasting menu is the move', 'Quiet, good for conversation']),
    slots: DINNER_SLOTS,
  },
  {
    ...base,
    id: 'r-koen', kind: 'restaurant', name: 'Kōen', area: 'Worli', city: 'Mumbai',
    image: img('1517248135467-4c7edcad34c4', 1200), gallery: [img('1540189549336-e6e99c3679fe', 1200)],
    distance_km: 3.1, rating: 4.6, tags: ['Japanese', 'Omakase', 'Sake'],
    price_label: '₹6,000 for two', hours: '12 PM – 12 AM', open_now: true, checkin_code: 'KO-7711',
    discount: '10% off omakase', discount_pct: 10,
    about: 'Twelve seats around a hinoki counter. The omakase changes with the morning’s catch.',
    verdict: verdict(8.9, ['Top-rated omakase in the city', 'Book 2 days ahead']),
    slots: ['7:00 PM', '9:00 PM'],
  },
  {
    ...base,
    id: 'r-gaslight', kind: 'restaurant', name: 'The Gaslight Room', area: 'BKC', city: 'Mumbai',
    image: img('1559339352-11d035aa65de', 1200), gallery: [img('1414235077428-338989a2e8c0', 1200)],
    distance_km: 5.2, rating: 4.4, tags: ['European', 'Live jazz', 'Brunch'],
    price_label: '₹3,800 for two', hours: '11 AM – 1 AM', open_now: true, checkin_code: 'GR-9054',
    discount: 'Flat 25% off on weekdays', discount_pct: 25,
    about: 'Brass, velvet and a jazz trio from Thursday to Sunday.',
    verdict: verdict(7.9, ['Live jazz from 9 PM', 'Weekday deal is excellent']),
    slots: DINNER_SLOTS,
  },
  {
    ...base,
    id: 'r-olive', kind: 'restaurant', name: 'Olive Grove', area: 'Bandra', city: 'Mumbai',
    image: img('1414235077428-338989a2e8c0', 1200), gallery: [img('1504674900247-0877df9cc836', 1200)],
    distance_km: 1.4, rating: 4.3, tags: ['Mediterranean', 'Courtyard', 'Brunch'],
    price_label: '₹2,800 for two', hours: '9 AM – 12 AM', open_now: true, checkin_code: 'OG-4410',
    discount: '20% off + free dessert', discount_pct: 20,
    about: 'A whitewashed courtyard under a banyan tree. The Sunday brunch sells out by Thursday.',
    verdict: verdict(8.0, ['Sunday brunch is the highlight', 'Pet friendly']),
    slots: ['12:00 PM', '1:00 PM', ...DINNER_SLOTS],
  },
];

// ─────────────────────────────────────────────────────────────
// Outdoor games (court & turf booking)
// ─────────────────────────────────────────────────────────────
const DAY_SLOTS = ['6:00 AM', '7:00 AM', '8:00 AM', '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM', '9:00 PM'];

export const OUTDOOR: VenueSeed[] = [
  {
    ...base,
    id: 'o-rally', kind: 'outdoor', name: 'Rally Pickleball Club', area: 'Bandra', city: 'Mumbai',
    image: img('1626224583764-f87db24ac4ea', 1200), distance_km: 1.6, rating: 4.7,
    tags: ['Pickleball', '4 courts', 'Paddles included'], price_label: '₹1,200 / hour', hours: '6 AM – 11 PM', open_now: true,
    checkin_code: 'RP-2201', sport: 'Pickleball',
    about: 'Four floodlit courts, paddles and balls on the house. Thursday mixers pair you with new players.',
    packages: [pkg('rp-court', 'Court · 1 hour', 'Up to 4 players, equipment included', 1200, 'slot')],
    slots: DAY_SLOTS,
  },
  {
    ...base,
    id: 'o-juhuturf', kind: 'outdoor', name: 'Juhu Turf Arena', area: 'Juhu', city: 'Mumbai',
    image: img('1574629810360-7efbbe195018', 1200), distance_km: 1.1, rating: 4.4,
    tags: ['Football', '5-a-side', 'Floodlit'], price_label: '₹2,500 / hour', hours: '6 AM – 12 AM', open_now: true,
    checkin_code: 'JT-6620', sport: 'Football',
    about: 'FIFA-grade turf on a rooftop. Bibs and a ball included.',
    packages: [pkg('jt-5', '5-a-side · 1 hour', 'Up to 10 players', 2500, 'slot')],
    slots: DAY_SLOTS,
  },
  {
    ...base,
    id: 'o-boxcricket', kind: 'outdoor', name: 'Box Cricket Co.', area: 'Andheri', city: 'Mumbai',
    image: img('1531415074968-036ba1b575da', 1200), distance_km: 4.3, rating: 4.2,
    tags: ['Box cricket', 'Netted', 'Night games'], price_label: '₹2,000 / hour', hours: '7 AM – 1 AM', open_now: true,
    checkin_code: 'BC-1145', sport: 'Box cricket',
    about: 'Netted box with bowling machine add-ons. Night slots fill up fast.',
    packages: [pkg('bc-1', 'Box · 1 hour', 'Up to 12 players', 2000, 'slot')],
    slots: DAY_SLOTS,
  },
  {
    ...base,
    id: 'o-padel', kind: 'outdoor', name: 'Padel Point', area: 'BKC', city: 'Mumbai',
    image: img('1612534847738-b3af9bc31f0c', 1200), distance_km: 5.0, rating: 4.6,
    tags: ['Padel', 'Glass courts', 'Coaching'], price_label: '₹2,200 / hour', hours: '6 AM – 11 PM', open_now: true,
    checkin_code: 'PP-3390', sport: 'Padel',
    about: 'Two panoramic glass courts and a coach on call for beginners.',
    packages: [pkg('pp-1', 'Court · 1 hour', 'Up to 4 players', 2200, 'slot')],
    slots: DAY_SLOTS,
  },
  {
    ...base,
    id: 'o-baytennis', kind: 'outdoor', name: 'Bay Tennis Club', area: 'Worli', city: 'Mumbai',
    image: img('1554068865-24cecd4e34b8', 1200), distance_km: 3.0, rating: 4.3,
    tags: ['Tennis', 'Clay', 'Sea view'], price_label: '₹1,500 / hour', hours: '6 AM – 10 PM', open_now: true,
    checkin_code: 'BT-7701', sport: 'Tennis',
    about: 'Two clay courts facing the sea link.',
    packages: [pkg('bt-1', 'Court · 1 hour', 'Up to 4 players', 1500, 'slot')],
    slots: DAY_SLOTS,
  },
];

// ─────────────────────────────────────────────────────────────
// Celebrations: yacht, casino, private theatre
// ─────────────────────────────────────────────────────────────
export const CELEBRATIONS: VenueSeed[] = [
  {
    ...base,
    id: 'c-yacht', kind: 'celebration', name: 'Serene Yacht Charters', area: 'Gateway of India', city: 'Mumbai',
    image: img('1567899378494-47b22a2ae96a', 1200), distance_km: 11.5, rating: 4.8,
    tags: ['Yacht', 'Up to 20 guests', 'Sunset cruise'], price_label: 'From ₹18,000 / 2 hrs', hours: 'Daily, 10 AM – 11 PM', open_now: true,
    checkin_code: 'SY-1001', about: 'A 52-foot yacht with a crew, a sound system and the harbour at golden hour.',
    packages: [
      pkg('sy-2', 'Sunset cruise · 2 hours', 'Up to 12 guests, soft drinks included', 18000, 'group'),
      pkg('sy-4', 'Party charter · 4 hours', 'Up to 20 guests, DJ and catering add-ons', 42000, 'group'),
    ],
    slots: ['4:00 PM', '5:00 PM', '6:00 PM', '8:00 PM'],
  },
  {
    ...base,
    id: 'c-casino', kind: 'celebration', name: 'Royal Flush Casino', area: 'Panaji, Goa', city: 'Goa',
    image: img('1596838132731-3301c3fd4317', 1200), distance_km: 440, rating: 4.4,
    tags: ['Casino', 'Weekend trip', 'Gaming credits'], price_label: 'From ₹4,000 / person', hours: '24 hours', open_now: true,
    checkin_code: 'RF-2002', about: 'An offshore casino with a buffet, live acts and gaming credits included in entry.',
    packages: [
      pkg('rf-entry', 'Entry + ₹2,000 gaming credits', 'Unlimited buffet and drinks', 4000, 'person'),
      pkg('rf-vip', 'VIP deck', 'Private deck, ₹10,000 gaming credits', 15000, 'person'),
    ],
  },
  {
    ...base,
    id: 'c-theatre', kind: 'celebration', name: 'Screen One Private Theatre', area: 'Lower Parel', city: 'Mumbai',
    image: img('1489599849927-2ee91cede3ba', 1200), distance_km: 2.4, rating: 4.7,
    tags: ['Private screening', 'Up to 30 seats', 'Bring your own film'], price_label: 'From ₹12,000 / show', hours: '10 AM – 2 AM', open_now: true,
    checkin_code: 'S1-3003',
    about: 'Book the whole theatre: screen a new release, your short film, or a birthday montage on a 4K screen.',
    packages: [
      pkg('s1-new', 'New release screening', 'Up to 30 guests, popcorn included', 12000, 'group'),
      pkg('s1-own', 'Screen your own film', 'Bring a file, we handle the projection', 15000, 'group'),
    ],
    slots: ['4:00 PM', '7:00 PM', '10:00 PM'],
  },
];

export const ALL_VENUES: VenueSeed[] = [...CLUBS, ...RESTAURANTS, ...OUTDOOR, ...CELEBRATIONS];

// ─────────────────────────────────────────────────────────────
// Events: concerts and nights (nearby first, search for all cities)
// ─────────────────────────────────────────────────────────────
const tiers = (base: number): Package[] => [
  pkg('ga', 'General admission', 'Standing, all areas except fan pit', base, 'ticket'),
  pkg('fanpit', 'Fan pit', 'Closest to the stage', Math.round(base * 2.2), 'ticket'),
  pkg('lounge', 'Lounge', 'Seated, private bar', Math.round(base * 4), 'ticket'),
];

export const EVENTS: EventSeed[] = [
  {
    id: 'ev-nucleya', kind: 'concert', title: 'Nucleya: Bass Yatra', artist: 'Nucleya', genre: 'Bass / Electronic',
    image: img('1540039155733-5bb30b53aa14', 1200), venue_name: 'Dome Arena', venue_id: null, area: 'Worli', city: 'Mumbai',
    starts_at: at(3, 19), price_from: 1499, distance_km: 3.2, selling_fast: true,
    crowd: crowd(4820, 44, ['p-kabir', 'p-zara', 'p-tara', 'p-vikram', 'p-leah'], 58),
    verdict: verdict(9.0, ['5 people from your Circle are going', 'Fan pit is 82% sold', 'You have 3 bass badges']),
    tiers: tiers(1499), about: 'The Bass Yatra tour comes home: a two-hour set with a new live show.',
  },
  {
    id: 'ev-ritviz', kind: 'concert', title: 'Ritviz Live', artist: 'Ritviz', genre: 'Indie / Electronic',
    image: img('1429962714451-bb934ecdc4ec', 1200), venue_name: 'Jio Gardens', venue_id: null, area: 'BKC', city: 'Mumbai',
    starts_at: at(6, 18, 30), price_from: 1299, distance_km: 5.0, selling_fast: false,
    crowd: crowd(3210, 56, ['p-ira', 'p-maya', 'p-sana'], 62),
    verdict: verdict(8.2, ['Great with friends', 'Open-air, bring a jacket']),
    tiers: tiers(1299), about: 'An open-air evening with a full live band.',
  },
  {
    id: 'ev-afterlife', kind: 'club_night', title: 'Afterlife Night', artist: 'Aerreo', genre: 'Melodic techno',
    image: img('1516450360452-9312f5e86fc7', 1200), venue_name: 'Basement 9', venue_id: 'v-basement9', area: 'Lower Parel', city: 'Mumbai',
    starts_at: at(0, 23, 30), price_from: 1500, distance_km: 2.1, selling_fast: true,
    crowd: crowd(214, 46, ['p-kabir', 'p-tara', 'p-vikram', 'p-ananya'], 38),
    verdict: verdict(8.8, ['Tonight', '4 from your Circle going']),
    tiers: [pkg('entry', 'Entry', 'One drink included', 1500, 'ticket')], about: 'Three hours of melodic techno in the darkest room in Mumbai.',
  },
  {
    id: 'ev-garrix', kind: 'concert', title: 'Martin Garrix: India Tour', artist: 'Martin Garrix', genre: 'EDM',
    image: img('1459749411175-04bf5292ceea', 1200), venue_name: 'Mahalaxmi Racecourse', venue_id: null, area: 'Mahalaxmi', city: 'Mumbai',
    starts_at: at(24, 17), price_from: 3999, distance_km: 6.8, selling_fast: true,
    crowd: crowd(18400, 47, ['p-zara', 'p-leah', 'p-kiara', 'p-vikram'], 64),
    verdict: verdict(8.5, ['Biggest show of the season', 'Book the fan pit early']),
    tiers: tiers(3999), about: 'One night only. Gates open at 3 PM.',
  },
  {
    id: 'ev-paint', kind: 'workshop', title: 'Paint & Sip', artist: null, genre: 'Painting',
    image: img('1460661419201-fd4cecdf8a8b', 1200), venue_name: 'Studio Ochre', venue_id: null, area: 'Bandra', city: 'Mumbai',
    starts_at: at(2, 17), price_from: 1800, distance_km: 1.0, selling_fast: false,
    crowd: crowd(22, 70, ['p-ira', 'p-sana'], 40),
    verdict: verdict(7.6, ['Small group of 22', 'Good way to meet people']),
    tiers: [pkg('seat', 'Seat', 'Canvas, paints and two glasses of wine', 1800, 'ticket')],
    about: 'Two hours, one canvas, two glasses of wine. No experience needed.',
  },
  {
    id: 'ev-pickle', kind: 'sport', title: 'Pickleball Mixer', artist: null, genre: 'Pickleball',
    image: img('1626224583764-f87db24ac4ea', 1200), venue_name: 'Rally Pickleball Club', venue_id: 'o-rally', area: 'Bandra', city: 'Mumbai',
    starts_at: at(1, 19), price_from: 600, distance_km: 1.6, selling_fast: false,
    crowd: crowd(28, 50, ['p-kabir', 'p-dev'], 35),
    verdict: verdict(7.9, ['Rotating partners every 15 minutes', 'Beginners welcome']),
    tiers: [pkg('spot', 'Spot', 'Two hours of play, paddles included', 600, 'ticket')],
    about: 'Rotating doubles with new partners every 15 minutes.',
  },
  {
    id: 'ev-comedy', kind: 'comedy', title: 'Late Night Open Mic', artist: null, genre: 'Comedy',
    image: img('1524368535928-5b5e00ddc76b', 1200), venue_name: 'The Habitat Room', venue_id: null, area: 'Khar', city: 'Mumbai',
    starts_at: at(1, 21), price_from: 499, distance_km: 0.7, selling_fast: false,
    crowd: crowd(80, 52, ['p-noor'], 50),
    verdict: null, tiers: [pkg('seat', 'Seat', 'Free seating', 499, 'ticket')],
    about: 'Eight comics, eight minutes each.',
  },
  // Other cities (appear in search)
  {
    id: 'ev-blr-sunset', kind: 'concert', title: 'Sunset Sessions', artist: 'Noxa', genre: 'Afro house',
    image: img('1501281668745-f7f57925c3b4', 1200), venue_name: 'Echoes Grounds', venue_id: null, area: 'Whitefield', city: 'Bengaluru',
    starts_at: at(9, 16), price_from: 1199, distance_km: null, selling_fast: false,
    crowd: crowd(2400, 49, [], 55), verdict: null, tiers: tiers(1199), about: 'Open-air afro house as the sun goes down.',
  },
  {
    id: 'ev-del-garrix', kind: 'concert', title: 'Martin Garrix: India Tour', artist: 'Martin Garrix', genre: 'EDM',
    image: img('1493225457124-a3eb161ffa5f', 1200), venue_name: 'JLN Stadium', venue_id: null, area: 'Lodhi Road', city: 'Delhi',
    starts_at: at(21, 17), price_from: 3999, distance_km: null, selling_fast: true,
    crowd: crowd(21000, 46, [], 63), verdict: null, tiers: tiers(3999), about: 'The Delhi leg of the India tour.',
  },
  {
    id: 'ev-goa-nucleya', kind: 'concert', title: 'Nucleya: Beach Edition', artist: 'Nucleya', genre: 'Bass / Electronic',
    image: img('1507525428034-b723cf961d3e', 1200), venue_name: 'Vagator Beach', venue_id: null, area: 'Vagator', city: 'Goa',
    starts_at: at(30, 16), price_from: 1999, distance_km: null, selling_fast: false,
    crowd: crowd(6200, 45, [], 60), verdict: null, tiers: tiers(1999), about: 'A sunset-to-sunrise set on the beach.',
  },
  {
    id: 'ev-pune-ritviz', kind: 'concert', title: 'Ritviz: Hometown Show', artist: 'Ritviz', genre: 'Indie / Electronic',
    image: img('1514525253161-7a46d19cd819', 1200), venue_name: 'Amanora Arena', venue_id: null, area: 'Hadapsar', city: 'Pune',
    starts_at: at(12, 18), price_from: 999, distance_km: null, selling_fast: false,
    crowd: crowd(4100, 57, [], 66), verdict: null, tiers: tiers(999), about: 'The homecoming show.',
  },
];

// ─────────────────────────────────────────────────────────────
// House parties
// ─────────────────────────────────────────────────────────────
export interface PartySeed
  extends Omit<HouseParty, 'faces' | 'host' | 'my_status' | 'hosted_by_me' | 'place' | 'image' | 'album'> {
  host_id: string;
  face_ids: string[];
  place: Omit<InvitePlace, 'exact'> | null;
  album: string[];
}

const link = (id: string, title: string, url: string, kind: InviteLink['kind']): InviteLink => ({ id, title, url, kind });

export const PARTIES: PartySeed[] = [
  {
    id: 'hp-maya', title: 'Rooftop & Records', host_id: 'p-maya',
    photos: [img('1530103862676-de8c9debad1d', 1200), img('1514525253161-7a46d19cd819', 1200), img('1533174072545-7a4b6ad7a6c3', 1200)],
    area: 'Bandra West', city: 'Mumbai', starts_at: at(2, 21), ends_at: at(3, 2), capacity: 30, going: 22, maybe: 6,
    vibe: ['Vinyl', 'House', 'Cocktails'],
    entry: 0, byob: true, approval: true,
    about: 'Bring a record you love. We’ll play it. Exact address shared once you’re approved.',
    host_note: 'An evening where records meet the rooftop. Good music, low lights, flowing conversations and people who turn an ordinary Saturday into one worth remembering. Bring one record you love; we’ll play it.',
    place: { name: 'Maya’s rooftop', address: '14th Road, Bandra West, Mumbai 400050', lat: 19.0634, lng: 72.8302 },
    links: [link('l-1', 'Rooftop & Records: the playlist', 'https://open.spotify.com/playlist/37i9dQZF1DX4dyzvuaRJ0n', 'spotify')],
    album: [img('1514525253161-7a46d19cd819', 800), img('1533174072545-7a4b6ad7a6c3', 800), img('1516450360452-9312f5e86fc7', 800), img('1470229722913-7c0e2dbbafd3', 800)],
    face_ids: ['p-kabir', 'p-zara', 'p-ira', 'p-tara'],
  },
  {
    id: 'hp-vikram', title: 'Techno in the Living Room', host_id: 'p-vikram',
    photos: [img('1574391884720-bbc3740c59d1', 1200), img('1516450360452-9312f5e86fc7', 1200)],
    area: 'Khar', city: 'Mumbai', starts_at: at(4, 22), ends_at: at(5, 4), capacity: 40, going: 31, maybe: 9,
    vibe: ['Techno', 'Late', 'Dark room'],
    entry: 500, byob: false, approval: true,
    about: 'Proper sound, lights off, phones in pockets. ₹500 covers drinks.',
    host_note: 'Proper sound system, lights off, phones in pockets. ₹500 covers drinks all night. Doors close at midnight.',
    place: { name: 'Vikram’s place', address: '9th Road, Khar West, Mumbai 400052', lat: 19.0712, lng: 72.8361 },
    links: [
      link('l-2', 'Warm-up mix', 'https://open.spotify.com/playlist/37i9dQZF1DX6J5NfMJS675', 'spotify'),
      link('l-3', 'Last time, on video', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'youtube'),
    ],
    album: [img('1574391884720-bbc3740c59d1', 800), img('1516450360452-9312f5e86fc7', 800)],
    face_ids: ['p-kabir', 'p-ananya', 'p-arjun'],
  },
  {
    id: 'hp-leah', title: 'Board Games & Biryani', host_id: 'p-leah',
    photos: [img('1528605248644-14dd04022da1', 1200), img('1504674900247-0877df9cc836', 1200)],
    area: 'Powai', city: 'Mumbai', starts_at: at(5, 19), ends_at: at(5, 23, 30), capacity: 12, going: 8, maybe: 2,
    vibe: ['Chill', 'Games', 'Food'],
    entry: 300, byob: true, approval: false,
    about: 'Catan, Codenames and a huge pot of biryani. Small and cosy.',
    host_note: 'Catan, Codenames and a huge pot of biryani. Small, cosy and very competitive. ₹300 goes to the food.',
    place: { name: 'Leah’s flat', address: 'Hiranandani Gardens, Powai, Mumbai 400076', lat: 19.1176, lng: 72.9060 },
    links: [],
    album: [],
    face_ids: ['p-sana', 'p-dev'],
  },
];

// ─────────────────────────────────────────────────────────────
// Host a night in a club: artist tiers (client's framework)
// ─────────────────────────────────────────────────────────────
export const ARTIST_TIERS: ArtistTier[] = [
  { tier: 1, name: 'Rising DJ', examples: 'Jayzee', fee_from: 25000, note: 'Local favourites, 2–3 hour sets' },
  { tier: 2, name: 'Club headliner', examples: 'Noxa', fee_from: 80000, note: 'Regulars at the city’s best rooms' },
  { tier: 3, name: 'National act', examples: 'Aerreo', fee_from: 250000, note: 'Tour-level production' },
  { tier: 4, name: 'Arena act', examples: 'Nucleya, Ritz', fee_from: 1500000, note: 'Subject to availability' },
  { tier: 5, name: 'International headliner', examples: 'Martin Garrix', fee_from: 0, note: 'On request through our artist desk' },
];

// ─────────────────────────────────────────────────────────────
// Games
// ─────────────────────────────────────────────────────────────
export const GAMES: GameInfo[] = [
  { id: 'tictactoe', name: 'Noughts & Crosses', tagline: 'Three in a row. Fast, a little cutthroat.', players: '1 vs 1', minutes: '2 min', online: 1284, playable: true },
  { id: 'connect4', name: 'Four in a Row', tagline: 'Drop discs, block, connect four.', players: '1 vs 1', minutes: '5 min', online: 642, playable: true },
];

export const COMING_SOON_GAMES = ['Ludo', 'Uno', 'Word Duel', '8-Ball Pool'];

/** Who you can be matched with in Games. Badges show their verified social life. */
export const GAME_OPPONENTS = ['p-ananya', 'p-vikram', 'p-noor', 'p-sana', 'p-dev', 'p-leah', 'p-arjun', 'p-kiara'];

// ─────────────────────────────────────────────────────────────
// FOMO alerts
// ─────────────────────────────────────────────────────────────
export const NOTIFICATIONS = [
  { id: 'n-1', title: 'Basement 9 is filling up', body: 'Kabir and 5 others from your Circle are going to Afterlife Night tonight.', image: img('1574391884720-bbc3740c59d1', 300), created_at: minutesAgo(8), href: '/explore/venue/v-basement9' },
  { id: 'n-2', title: 'Only 140 fan pit tickets left', body: 'Nucleya: Bass Yatra is 82% sold out.', image: img('1540039155733-5bb30b53aa14', 300), created_at: minutesAgo(45), href: '/explore/event/ev-nucleya' },
  { id: 'n-3', title: 'Kabir is live', body: 'Live from Basement 9 — 1.2k watching.', image: img('1516450360452-9312f5e86fc7', 300), created_at: minutesAgo(70), href: '/vlogs/live/live-1' },
  { id: 'n-4', title: 'You were invited', body: 'Maya invited you to Rooftop & Records on Saturday.', image: img('1530103862676-de8c9debad1d', 300), created_at: minutesAgo(60 * 5), href: '/explore/party/hp-maya' },
  { id: 'n-5', title: '20% off tonight', body: 'Casa Lume has tables at 8:30 PM. Book on Circle for 20% off.', image: img('1555396273-367ea4eb4db5', 300), created_at: minutesAgo(60 * 9), href: '/explore/venue/r-casalume' },
];

// ─────────────────────────────────────────────────────────────
// Vlogs & live
// ─────────────────────────────────────────────────────────────
export interface CreatorSeed {
  id: string;
  name: string;
  username: string;
  photo: string;
  verified: boolean;
  followers: number;
}

export const CREATORS: Record<string, CreatorSeed> = {
  kabir: { id: 'p-kabir', name: 'Kabir Mehta', username: 'kabir.m', photo: img('1507003211169-0a1dd7228f2d', 300), verified: true, followers: 18400 },
  maya: { id: 'p-maya', name: 'Maya Kapoor', username: 'maya.k', photo: img('1534528741775-53994a69daeb', 300), verified: false, followers: 6200 },
  zara: { id: 'p-zara', name: 'Zara Sheikh', username: 'zarasheikh', photo: img('1517841905240-472988babdf9', 300), verified: true, followers: 42100 },
  rhea: { id: 'cr-rhea', name: 'Rhea on the Road', username: 'rhea.roams', photo: img('1580489944761-15a19d654956', 300), verified: true, followers: 128000 },
  arnav: { id: 'cr-arnav', name: 'Arnav Eats', username: 'arnaveats', photo: img('1560250097-0b93528c311a', 300), verified: true, followers: 89300 },
  nights: { id: 'cr-nights', name: 'Mumbai After Dark', username: 'mumbaiafterdark', photo: img('1499952127939-9bbf5af6c51c', 300), verified: true, followers: 214000 },
};

export interface VlogSeed extends Omit<Vlog, 'creator' | 'liked' | 'is_mine'> {
  creator: keyof typeof CREATORS;
}

const v = (
  id: string,
  creator: keyof typeof CREATORS,
  title: string,
  category: VlogCategory,
  thumb: string,
  clip: number,
  views: number,
  hoursAgo: number,
  extra: Partial<VlogSeed> = {},
): VlogSeed => ({
  id,
  creator,
  title,
  description: '',
  category,
  thumbnail: img(thumb, 1200),
  video: `${VIDEO}/sample-${clip}s.mp4`,
  duration_s: clip,
  views,
  likes: Math.round(views * 0.08),
  comment_count: Math.round(views * 0.006),
  created_at: minutesAgo(hoursAgo * 60),
  tagged: null,
  sponsored: false,
  montage: null,
  ...extra,
});

export const VLOGS: VlogSeed[] = [
  v('vl-1', 'kabir', 'Basement 9 at 3 AM: is it worth the hype?', 'Nightlife', '1574391884720-bbc3740c59d1', 15, 48200, 5, {
    description: 'Queue, door policy, the sound, the crowd. Everything you want to know before you go.',
    tagged: { kind: 'venue', id: 'v-basement9', title: 'Basement 9' },
  }),
  v('vl-2', 'nights', 'Mumbai’s 5 best rooftops for sunset (ranked)', 'Nightlife', '1470337458703-46ad1756a187', 20, 312000, 26, {
    description: 'Prices, crowd, and which ones are actually worth the cover.',
    tagged: { kind: 'venue', id: 'v-aurum', title: 'Aurum Rooftop' }, sponsored: true,
  }),
  v('vl-3', 'zara', 'Front row at Nucleya: full concert vlog', 'Concerts', '1540039155733-5bb30b53aa14', 30, 128000, 50, {
    description: 'From the queue at 3 PM to the last drop.',
    tagged: { kind: 'event', id: 'ev-nucleya', title: 'Nucleya: Bass Yatra' },
  }),
  v('vl-4', 'arnav', 'I tried Mumbai’s ₹6,000 omakase', 'Food', '1517248135467-4c7edcad34c4', 10, 94100, 72, {
    description: 'Twelve courses at Kōen. Worth it? Honest review.',
    tagged: { kind: 'venue', id: 'r-koen', title: 'Kōen' }, sponsored: true,
  }),
  v('vl-5', 'maya', 'How I host a house party for 30 people', 'House parties', '1530103862676-de8c9debad1d', 5, 21800, 96, {
    description: 'Playlist, lighting, drinks maths and the guest list.',
  }),
  v('vl-6', 'rhea', '48 hours in Goa: casinos, beaches and a yacht', 'Travel', '1567899378494-47b22a2ae96a', 20, 402000, 120, {
    description: 'The most expensive weekend I’ve filmed.',
    tagged: { kind: 'venue', id: 'c-yacht', title: 'Serene Yacht Charters' },
  }),
  v('vl-7', 'kabir', 'Learning pickleball in a week', 'Sports', '1626224583764-f87db24ac4ea', 10, 15400, 160, {
    tagged: { kind: 'venue', id: 'o-rally', title: 'Rally Pickleball Club' },
  }),
  v('vl-8', 'arnav', 'Sunday brunch crawl: 4 spots in Bandra', 'Food', '1504674900247-0877df9cc836', 15, 67300, 200),
];

export interface LiveSeed extends Omit<LiveStream, 'creator'> {
  creator: keyof typeof CREATORS;
}

export const LIVE: LiveSeed[] = [
  {
    id: 'live-1', creator: 'kabir', title: 'Live from Basement 9: Afterlife Night', thumbnail: img('1516450360452-9312f5e86fc7', 1200),
    video: `${VIDEO}/sample-30s.mp4`, viewers: 1243, category: 'Nightlife', started_at: minutesAgo(70),
    tagged: { kind: 'venue', id: 'v-basement9', title: 'Basement 9' },
  },
  {
    id: 'live-2', creator: 'arnav', title: 'Chef’s counter at Saffron & Smoke', thumbnail: img('1552566626-52f8b828add9', 1200),
    video: `${VIDEO}/sample-20s.mp4`, viewers: 312, category: 'Food', started_at: minutesAgo(25),
    tagged: { kind: 'venue', id: 'r-saffron', title: 'Saffron & Smoke' },
  },
  {
    id: 'live-3', creator: 'nights', title: 'Pre-game: Bollywood Bass at Kinetic', thumbnail: img('1506157786151-b8491531f063', 1200),
    video: `${VIDEO}/sample-15s.mp4`, viewers: 2890, category: 'Nightlife', started_at: minutesAgo(12),
    tagged: { kind: 'venue', id: 'v-kinetic', title: 'Kinetic' },
  },
];

export const LIVE_CHAT_POOL = [
  ['ananya.r', 'the bass in there 😮‍💨'],
  ['vikram.s', 'what time does the headliner start?'],
  ['leah.d', 'queue looks long'],
  ['noor.k', 'okay I’m booking'],
  ['sana.j', 'who else is going tonight'],
  ['devplays', 'sound is unreal'],
  ['arjun.p', 'Aerreo never misses'],
  ['kiara.m', 'saving this for Friday'],
  ['tara.s', 'I’m at the bar, come say hi'],
  ['rhea.roams', 'love this energy'],
] as const;

export const VLOG_COMMENTS = [
  ['Ananya', 'Okay this convinced me. Booking for Saturday.'],
  ['Vikram', 'The sound system is the real headliner.'],
  ['Leah', 'Need a part two!'],
  ['Noor', 'How long was the queue?'],
] as const;

export { BADGES };

// ─────────────────────────────────────────────────────────────
// Places for the host's location search (Google Places stands in for this when a key is set)
// ─────────────────────────────────────────────────────────────
export const DEMO_PLACES: Omit<InvitePlace, 'exact'>[] = [
  { name: 'Carter Road Promenade', address: 'Carter Road, Bandra West, Mumbai 400050', lat: 19.0656, lng: 72.8221 },
  { name: 'Pali Hill', address: 'Pali Hill, Bandra West, Mumbai 400050', lat: 19.0681, lng: 72.8269 },
  { name: 'Khar West', address: '16th Road, Khar West, Mumbai 400052', lat: 19.0705, lng: 72.8355 },
  { name: 'Juhu Beach', address: 'Juhu Tara Road, Juhu, Mumbai 400049', lat: 19.0988, lng: 72.8267 },
  { name: 'Versova', address: 'Yari Road, Versova, Andheri West, Mumbai 400061', lat: 19.1351, lng: 72.8146 },
  { name: 'Powai Lake', address: 'Hiranandani Gardens, Powai, Mumbai 400076', lat: 19.127, lng: 72.905 },
  { name: 'Lower Parel', address: 'Senapati Bapat Marg, Lower Parel, Mumbai 400013', lat: 18.9986, lng: 72.83 },
  { name: 'Worli Sea Face', address: 'Khan Abdul Gaffar Khan Road, Worli, Mumbai 400030', lat: 19.0098, lng: 72.8156 },
  { name: 'Colaba Causeway', address: 'Shahid Bhagat Singh Road, Colaba, Mumbai 400005', lat: 18.9067, lng: 72.8147 },
  { name: 'Bandra Kurla Complex', address: 'G Block, BKC, Mumbai 400051', lat: 19.0662, lng: 72.8697 },
  { name: 'Anjuna', address: 'Anjuna Beach Road, Anjuna, Goa 403509', lat: 15.5736, lng: 73.7407 },
  { name: 'Assagao', address: 'Assagao, Bardez, Goa 403507', lat: 15.5925, lng: 73.7686 },
];

// ─────────────────────────────────────────────────────────────
// Your moments (Memories). Check-ins are added from your check-in history at runtime.
// ─────────────────────────────────────────────────────────────
const moment = (
  id: string,
  kind: Moment['kind'],
  image: string,
  place: string,
  city: string,
  hoursAgo: number,
  extra: Partial<Moment> = {},
): Moment => ({
  id,
  kind,
  image: img(image, 1200),
  video: null,
  duration_s: null,
  place,
  area: null,
  city,
  taken_at: minutesAgo(Math.round(hoursAgo * 60)),
  verified: kind === 'checkin',
  ...extra,
});

const D = 24;
export const MOMENTS: Moment[] = [
  // Goa, four days
  moment('m-g1', 'photo', '1517400508447-f8dd518b86db', 'Mumbai airport', 'Goa', 16 * D + 3, { area: 'Off to Goa' }),
  moment('m-g2', 'checkin', '1519046904884-53103b34b206', 'Baga Beach', 'Goa', 16 * D - 4, { area: 'Baga' }),
  moment('m-g3', 'snap', '1473496169904-658ba7c44d8a', 'Baga Beach', 'Goa', 16 * D - 5, { area: 'Baga' }),
  moment('m-g4', 'checkin', '1499793983690-e29da59ef1c2', 'Thalassa', 'Goa', 16 * D - 9, { area: 'Vagator' }),
  moment('m-g5', 'clip', '1505142468610-359e7d316be0', 'Vagator cliffs', 'Goa', 15 * D - 2, {
    area: 'Vagator', video: `${VIDEO}/sample-5s.mp4`, duration_s: 5,
  }),
  moment('m-g6', 'photo', '1506929562872-bb421503ef21', 'Butterfly Beach', 'Goa', 15 * D - 6, { area: 'Canacona' }),
  moment('m-g7', 'checkin', '1596838132731-3301c3fd4317', 'Deltin Royale', 'Goa', 15 * D - 14, { area: 'Panjim' }),
  moment('m-g8', 'snap', '1520250497591-112f2f40a3f4', 'W Goa', 'Goa', 14 * D - 3, { area: 'Vagator' }),
  moment('m-g9', 'photo', '1512343879784-a960bf40e7f2', 'Palolem', 'Goa', 14 * D - 8, { area: 'Canacona' }),
  moment('m-g10', 'checkin', '1559128010-7c1ad6e1b6a5', 'Grande Island', 'Goa', 13 * D - 2, { area: 'Vasco' }),
  // A new ride: the small moments that make a day
  moment('m-b1', 'photo', '1558980394-4c7c9299fe96', 'Home', 'Mumbai', 20 * D + 6, { area: 'Unboxing' }),
  moment('m-b2', 'photo', '1449426468159-d96dbf08f19f', 'Home', 'Mumbai', 20 * D + 5, { area: 'First look' }),
  moment('m-b3', 'clip', '1568772585407-9361f9bf3a87', 'Bandstand', 'Mumbai', 20 * D + 3, {
    area: 'First ride', video: `${VIDEO}/sample-5s.mp4`, duration_s: 5,
  }),
  moment('m-b4', 'snap', '1609630875171-b1321377ee65', 'Marine Drive', 'Mumbai', 20 * D + 1, { area: 'Night ride' }),
  // Holi, last spring
  moment('m-h1', 'photo', '1496024840928-4c417adf211d', 'Juhu', 'Mumbai', 34 * D + 4, { area: 'Holi' }),
];

/** What players say in the game chat (emoji are content here, not icons) */
export const GAME_CHAT = {
  greet: ['hey! ready? 😄', 'good luck 🤞', 'let’s go 🔥'],
  reply: ['haha 😂', 'ooh nice move 👀', 'not this time 😏', 'ok you’re good 👏', 'where are you based?', 'that was close 😅', '🔥🔥'],
  win: ['gg! rematch? 🔁', 'you got me 😅 one more?'],
  lose: ['gg 😎', 'better luck next round 😉'],
};

/** How the streamer answers people in live chat */
export const LIVE_HOST_REPLIES = [
  'Thanks {name}! Glad you’re here 🙌',
  '{name} yes! Doors are still open till 1',
  'Good question {name}, it’s ₹1,500 at the door',
  '{name} come through, I’m by the bar 😄',
  'Haha {name} the bass is unreal tonight',
];

// ─────────────────────────────────────────────────────────────
// Plus One: club door prices and open requests
// ─────────────────────────────────────────────────────────────
/** Sample people's genders (Plus One matches on who someone is looking for) */
export const WOMEN = new Set(['p-maya', 'p-zara', 'p-ira', 'p-tara', 'p-ananya', 'p-noor', 'p-sana', 'p-leah', 'p-kiara']);

export const CLUB_ENTRY: Record<string, EntryPrices> = {
  'v-basement9': { couple: 0, stag: 2500, ladies: 0, note: 'Couples free before midnight. Stag entry covers ₹1,500 in drinks.' },
  'v-soho': { couple: 0, stag: null, ladies: 0, note: 'Couples and members only after 10 PM.' },
  'v-kinetic': { couple: 1000, stag: 3000, ladies: 0, note: 'Couple entry covers ₹1,000 in drinks.' },
  'v-ninelives': { couple: 0, stag: 2000, ladies: 0, note: null },
  'v-aurum': { couple: 1500, stag: 4000, ladies: 1000, note: 'Couple entry includes a welcome drink each.' },
};

export interface PlusOneSeed {
  id: string;
  host_id: string;
  venue_id: string;
  starts_at: string;
  note: string;
  looking_for: LookingFor;
  volunteers: number;
  hours_ago: number;
}

export const PLUS_ONES: PlusOneSeed[] = [
  { id: 'po-1', host_id: 'p-ananya', venue_id: 'v-basement9', starts_at: at(0, 22, 30), note: 'Going for Afterlife. Meet at the entrance, walk in together, then do your own thing.', looking_for: 'men', volunteers: 6, hours_ago: 1 },
  { id: 'po-2', host_id: 'p-noor', venue_id: 'v-aurum', starts_at: at(0, 21, 30), note: 'Sundowner set. My friends are already inside.', looking_for: 'men', volunteers: 3, hours_ago: 2 },
  { id: 'po-3', host_id: 'p-sana', venue_id: 'v-soho', starts_at: at(0, 22), note: 'Terrace Sessions. Couples only after 10, so here I am.', looking_for: 'men', volunteers: 9, hours_ago: 3 },
  { id: 'po-4', host_id: 'p-vikram', venue_id: 'v-kinetic', starts_at: at(1, 23), note: 'Techno night. I’ll be with two friends inside.', looking_for: 'women', volunteers: 2, hours_ago: 4 },
  { id: 'po-5', host_id: 'p-leah', venue_id: 'v-ninelives', starts_at: at(2, 22), note: 'Anyone who actually dances.', looking_for: 'anyone', volunteers: 4, hours_ago: 6 },
  { id: 'po-6', host_id: 'p-dev', venue_id: 'v-basement9', starts_at: at(1, 22), note: 'Big fan of the resident. Happy to meet for a drink before.', looking_for: 'women', volunteers: 1, hours_ago: 5 },
];

// ─────────────────────────────────────────────────────────────
// Circle Stage: artists you can book
// ─────────────────────────────────────────────────────────────
const gig = (id: string, name: string, duration: string, price: number, description: string): ArtistPackage => ({ id, name, duration, price, description });
const review = (id: string, name: string, rating: number, body: string, daysAgo: number): ArtistReview => ({
  id,
  name,
  rating,
  body,
  created_at: minutesAgo(daysAgo * 24 * 60),
});
const dateKey = (days: number) => at(days, 12).slice(0, 10);

export const ARTISTS: Omit<Artist, 'is_mine' | 'price_from'>[] = [
  {
    id: 'ar-nyx', user_id: 'u-nyx', stage_name: 'NYX', kind: 'DJ', tags: ['Techno', 'Melodic techno', 'Afro house'], city: 'Mumbai',
    bio: 'Resident at two of Mumbai’s darker rooms. Long, hypnotic sets that build. Bring your own sound or use mine.',
    photos: [img('1470225620780-dba8ba36b745', 1200), img('1501612780327-45045538702b', 1200), img('1516450360452-9312f5e86fc7', 1200)],
    links: [{ id: 'al-1', title: 'Latest mix', url: 'https://soundcloud.com/', kind: 'link' }],
    packages: [
      gig('nyx-1', 'Warm-up set', '2 hours', 18000, 'Opening set for a club night or a big house party.'),
      gig('nyx-2', 'Headline set', '3 hours', 35000, 'Peak-time set. Venue provides the sound.'),
      gig('nyx-3', 'All night + sound', '5 hours', 65000, 'Full night with my own sound and lights for up to 150 people.'),
    ],
    rating: 4.9, reviews_count: 128, bookings_count: 214, verified: true, status: 'live', travels: true, equipment: true,
    available_days: [4, 5, 6], booked_dates: [dateKey(2), dateKey(9)],
    reviews: [
      review('rv-1', 'Kabir', 5, 'Read the room perfectly. Nobody left before 4.', 6),
      review('rv-2', 'A.', 5, 'Our rooftop party has never sounded this good.', 20),
      review('rv-3', 'M.', 4, 'Brilliant set, arrived a little late.', 41),
    ],
  },
  {
    id: 'ar-raag', user_id: 'u-raag', stage_name: 'DJ Raag', kind: 'DJ', tags: ['Bollywood', 'Commercial', 'Punjabi'], city: 'Mumbai',
    bio: 'Bollywood to Punjabi to commercial, mixed live. Sangeets, birthdays and nights that need everyone on the floor.',
    photos: [img('1556035511-3168381ea4d4', 1200), img('1574391884720-bbc3740c59d1', 1200)],
    links: [],
    packages: [
      gig('raag-1', 'House party', '3 hours', 15000, 'Speakers for up to 40 people included.'),
      gig('raag-2', 'Sangeet / wedding', '4 hours', 40000, 'Sound, lights and an MC.'),
    ],
    rating: 4.8, reviews_count: 342, bookings_count: 610, verified: true, status: 'live', travels: true, equipment: true,
    available_days: [0, 5, 6], booked_dates: [dateKey(3)],
    reviews: [review('rv-4', 'S.', 5, 'Packed dance floor all night.', 9), review('rv-5', 'Rohan', 5, 'Easy to work with, great taste.', 33)],
  },
  {
    id: 'ar-mira', user_id: 'u-mira', stage_name: 'Mira Sen', kind: 'Singer', tags: ['Acoustic', 'Indie', 'Retro Bollywood'], city: 'Mumbai',
    bio: 'Voice and guitar. Old Bollywood, new indie, the songs everyone sings along to by the second chorus.',
    photos: [img('1525201548942-d8732f6617a0', 1200), img('1511671782779-c97d3d27a1d4', 1200), img('1510915361894-db8b60106cb1', 1200)],
    links: [{ id: 'al-2', title: 'Live at The Quarter', url: 'https://www.youtube.com/', kind: 'youtube' }],
    packages: [
      gig('mira-1', 'Acoustic set', '1 hour', 12000, 'Voice and guitar, my own small PA.'),
      gig('mira-2', 'Dinner set', '2 hours', 20000, 'Softer set for dinners and brunches.'),
    ],
    rating: 4.9, reviews_count: 86, bookings_count: 140, verified: true, status: 'live', travels: false, equipment: true,
    available_days: [0, 3, 4, 5, 6], booked_dates: [],
    reviews: [review('rv-6', 'Ira', 5, 'Made my mum cry (happy tears). Perfect.', 12)],
  },
  {
    id: 'ar-monsoon', user_id: 'u-monsoon', stage_name: 'The Monsoon Club', kind: 'Band', tags: ['Indie rock', 'Covers', 'Originals'], city: 'Mumbai',
    bio: 'Four-piece indie band. Originals and the covers you actually want to hear.',
    photos: [img('1598387181032-a3103a2db5b3', 1200), img('1460723237483-7a6dc9d0b212', 1200), img('1514320291840-2e0a9bf2a9ae', 1200)],
    links: [{ id: 'al-3', title: 'Listen on Spotify', url: 'https://open.spotify.com/', kind: 'spotify' }],
    packages: [
      gig('mon-1', 'Short set', '45 minutes', 45000, 'Band only; venue provides backline and sound.'),
      gig('mon-2', 'Full show', '90 minutes', 80000, 'With our own sound engineer and backline.'),
    ],
    rating: 4.7, reviews_count: 54, bookings_count: 72, verified: true, status: 'live', travels: true, equipment: false,
    available_days: [5, 6], booked_dates: [dateKey(5)],
    reviews: [review('rv-7', 'T.', 5, 'Tight, loud and so much fun.', 15)],
  },
  {
    id: 'ar-kunal', user_id: 'u-kunal', stage_name: 'Kunal Bhat', kind: 'Comedian', tags: ['Stand-up', 'Crowd work'], city: 'Mumbai',
    bio: 'Stand-up and crowd work for birthdays, office parties and anyone brave enough.',
    photos: [img('1516280440614-37939bbacd81', 1200), img('1485579149621-3123dd979885', 1200)],
    links: [],
    packages: [
      gig('kun-1', 'Short set', '20 minutes', 10000, 'Clean or not, you choose.'),
      gig('kun-2', 'Special', '45 minutes', 25000, 'Written around your crowd, with a warm-up chat.'),
    ],
    rating: 4.6, reviews_count: 41, bookings_count: 58, verified: false, status: 'live', travels: true, equipment: false,
    available_days: [1, 2, 3, 4, 5, 6, 0], booked_dates: [],
    reviews: [review('rv-8', 'D.', 5, 'Roasted the birthday boy perfectly.', 22)],
  },
  {
    id: 'ar-saxe', user_id: 'u-saxe', stage_name: 'Saxe & the City', kind: 'Musician', tags: ['Saxophone', 'Lounge', 'Live with DJ'], city: 'Mumbai',
    bio: 'Live sax over house and lounge. Plays solo, or alongside your DJ.',
    photos: [img('1415201364774-f6f0bb35f28f', 1200), img('1520523839897-bd0b52f945a0', 1200)],
    links: [],
    packages: [gig('sax-1', 'Lounge set', '2 hours', 22000, 'Solo sax with backing, or live over your DJ.')],
    rating: 4.8, reviews_count: 63, bookings_count: 97, verified: true, status: 'live', travels: true, equipment: true,
    available_days: [4, 5, 6, 0], booked_dates: [dateKey(1)],
    reviews: [review('rv-9', 'Maya', 5, 'Sax over the DJ was the highlight of the night.', 8)],
  },
  {
    id: 'ar-frame', user_id: 'u-frame', stage_name: 'Frame by Ishaan', kind: 'Photographer', tags: ['Parties', 'Events', 'Reels'], city: 'Mumbai',
    bio: 'Candid party photos that don’t feel staged, delivered in 48 hours. Reels on request.',
    photos: [img('1527011046414-4781f1f94f8c', 1200), img('1452587925148-ce544e77e70d', 1200)],
    links: [{ id: 'al-4', title: 'Portfolio', url: 'https://www.instagram.com/', kind: 'instagram' }],
    packages: [
      gig('fr-1', 'Party coverage', '3 hours', 15000, '100+ edited photos in 48 hours.'),
      gig('fr-2', 'Full night + reel', '6 hours', 30000, 'Photos plus a 60-second reel.'),
    ],
    rating: 4.9, reviews_count: 77, bookings_count: 160, verified: true, status: 'live', travels: true, equipment: true,
    available_days: [0, 1, 2, 3, 4, 5, 6], booked_dates: [],
    reviews: [review('rv-10', 'Zara', 5, 'Every photo was usable. Delivered next day.', 11)],
  },
  {
    id: 'ar-shaker', user_id: 'u-shaker', stage_name: 'Shaker Club', kind: 'Mixologist', tags: ['Cocktail bar', 'Signature drinks'], city: 'Mumbai',
    bio: 'A full cocktail bar at your party: bartenders, glassware, a menu written for the night.',
    photos: [img('1551024709-8f23befc6f87', 1200), img('1514362545857-3bc16c4c7d1b', 1200)],
    links: [],
    packages: [
      gig('sh-1', 'Bar for 30', '4 hours', 20000, 'Two bartenders and four signature cocktails. You buy the alcohol.'),
      gig('sh-2', 'Bar for 80', '5 hours', 45000, 'Four bartenders, full bar setup.'),
    ],
    rating: 4.7, reviews_count: 39, bookings_count: 66, verified: false, status: 'live', travels: false, equipment: true,
    available_days: [5, 6, 0], booked_dates: [],
    reviews: [review('rv-11', 'K.', 5, 'Guests are still talking about the drinks.', 18)],
  },
];
