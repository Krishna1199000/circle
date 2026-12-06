/* eslint-disable @typescript-eslint/no-explicit-any -- demo RPC payloads mirror untyped PostgREST arguments */
/**
 * Demo server functions for Explore, bookings, house parties, hosting, games, usernames,
 * check-ins / auto highlights, vlogs, Memories and settings. Same seam as the rest of the demo backend:
 * screens call supabase.rpc(...) and get these shapes back.
 */
import type {
  Booking,
  BookingKind,
  CheckInPlace,
  Crowd,
  EventItem,
  ExploreHome,
  Face,
  FomoNotification,
  Highlight,
  HouseParty,
  InviteLink,
  InvitePlace,
  Opponent,
  RsvpStatus,
  SearchResults,
  Venue,
} from '@/types/explore';
import type { Creator, LiveStream, Vlog, VlogCategory, VlogComment } from '@/types/vlogs';
import type { MemoriesHome, Memory, MemoryKind, MontageClip, Moment, PlaceVisit } from '@/types/memories';
import type { ActivitySummary, LoginSession, UserSettings } from '@/types/settings';
import type { EntryPrices, LookingFor, MyPlusOneStatus, PlusOneBoard, PlusOnePerson, PlusOneRequest } from '@/types/plusone';
import type { Artist, ArtistBooking, ArtistKind, ArtistPackage, StageDashboard } from '@/types/artists';
import * as seed from './seed';
import * as cat from './catalog';

type Row = Record<string, any>;
export type Result = { data: any; error: { message: string } | null };
const ok = (data: unknown): Result => ({ data, error: null });
const fail = (message: string): Result => ({ data: null, error: { message } });

const PEOPLE = new Map(seed.PEOPLE.map((p) => [p.id, p]));
let seq = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}`;
const now = () => new Date().toISOString();

/** State owned by these features; lives inside the demo world and resets on sign-in. */
export interface FeatureState {
  bookings: Booking[];
  partyStatus: Record<string, RsvpStatus>;
  myParties: HouseParty[];
  partyAlbums: Record<string, string[]>;
  readNotifications: Set<string>;
  checkins: seed.DemoCheckIn[];
  vlogLikes: Set<string>;
  vlogComments: Record<string, VlogComment[]>;
  myVlogs: Vlog[];
  /** Moments captured this session (snaps, Circle camera photos) */
  moments: Moment[];
  memoryTitles: Record<string, string>;
  publishedMemories: Record<string, string>;
  settings: UserSettings;
  /** Plus One requests you posted */
  myPlusOnes: MyPlusOne[];
  /** Your part in other people's Plus One requests */
  plusOneStatus: Record<string, MyPlusOneStatus>;
  plusOnePass: Record<string, string>;
  /** Notifications created by things happening in the demo */
  extraNotifications: FomoNotification[];
  /** Your Circle Stage profile, if you made one */
  myArtist: (Omit<Artist, 'price_from'>) | null;
  /** Booking requests sent to you as an artist */
  stageRequests: ArtistBooking[];
  artistBookingNotes: Record<string, { place: string; notes: string }>;
}

export const DEFAULT_SETTINGS: UserSettings = {
  requests_from: 'everyone',
  comments_from: 'everyone',
  live_comments_from: 'everyone',
  screenshot_alerts: true,
  hide_vibe: false,
  save_moments: true,
  auto_memories: true,
  auto_checkin: false,
  notify: { requests: true, messages: true, snaps: true, live: true, parties: true, fomo: true, memories: true },
  pause_all_until: null,
  autoplay: 'always',
  upload_hd: true,
  save_to_phone: false,
  language: 'en',
  translate_chats: false,
  two_step: false,
  has_password: false,
};

export function freshFeatureState(member: boolean): FeatureState {
  const at = cat.at;
  return {
    bookings: member
      ? [
          {
            id: 'bk-1', kind: 'dining', ref_id: 'r-casalume', title: 'Casa Lume', subtitle: 'Table for 2 · 8:30 PM',
            image: cat.RESTAURANTS[0].image, when: at(1, 20, 30), guests: 2, package_name: 'Dinner reservation',
            total: 0, discount: 20, code: 'CIR-48K2', status: 'confirmed', created_at: now(),
          },
          {
            id: 'bk-2', kind: 'event', ref_id: 'ev-nucleya', title: 'Nucleya: Bass Yatra', subtitle: 'Fan pit · 2 tickets',
            image: cat.EVENTS[0].image, when: cat.EVENTS[0].starts_at, guests: 2, package_name: 'Fan pit',
            total: 6596, discount: 0, code: 'CIR-91QX', status: 'confirmed', created_at: now(),
          },
        ]
      : [],
    partyStatus: member ? { 'hp-maya': 'going' } : {},
    myParties: [],
    readNotifications: new Set(),
    checkins: seed.CHECKINS.filter((c) => member || c.user_id !== seed.ME).map((c) => ({ ...c })),
    vlogLikes: new Set(),
    vlogComments: {},
    myVlogs: [],
    partyAlbums: {},
    moments: member ? cat.MOMENTS.map((m) => ({ ...m })) : [],
    memoryTitles: member ? { 'mem-m-b1': 'A new ride' } : {},
    publishedMemories: {},
    settings: { ...DEFAULT_SETTINGS, notify: { ...DEFAULT_SETTINGS.notify } },
    myPlusOnes: [],
    plusOneStatus: {},
    plusOnePass: {},
    extraNotifications: [],
    myArtist: null,
    stageRequests: [],
    artistBookingNotes: {},
  };
}

export interface DemoContext {
  state: () => FeatureState;
  connected: (id: string) => boolean;
  blocked: (id: string) => boolean;
  me: () => Row;
  myPhoto: () => string | null;
  resolveFile: (path: string) => string;
  /** Adds a verified badge to the user's shelf */
  addBadge: (badge: Row) => void;
  /** Mutual consent (e.g. a Plus One match): connect and open a chat */
  connect: (id: string) => void;
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function face(ctx: DemoContext, id: string): Face {
  const p = PEOPLE.get(id);
  const name = p?.first_name ?? 'Someone';
  // Photos are public; names stay first-name/initial per screen
  return { id, name, photo: p?.photos[0] ?? null };
}

function toCrowd(ctx: DemoContext, c: cat.CrowdSeed): Crowd {
  const ids = c.ids.filter((id) => !ctx.blocked(id));
  // People in your Circle first
  const sorted = [...ids].sort((a, b) => Number(ctx.connected(b)) - Number(ctx.connected(a)));
  return {
    going: c.going,
    circle_going: ids.filter((id) => ctx.connected(id)).length,
    faces: sorted.map((id) => face(ctx, id)),
    women_pct: c.women_pct,
    age_bands: c.age_bands,
  };
}

function toVenue(ctx: DemoContext, v: cat.VenueSeed): Venue {
  const { checkin_code: _code, crowd, ...rest } = v;
  return { ...rest, crowd: crowd ? toCrowd(ctx, crowd) : null, entry: cat.CLUB_ENTRY[v.id] ?? null };
}

function toEvent(ctx: DemoContext, e: cat.EventSeed): EventItem {
  return { ...e, crowd: toCrowd(ctx, e.crowd) };
}

/**
 * Guests see the exact door only once they're going; everyone else gets the neighbourhood
 * (coordinates rounded to ~1 km). Same idea as distance bands in Nearby.
 */
function invitePlace(place: Omit<InvitePlace, 'exact'> | null, area: string, city: string, exact: boolean): InvitePlace | null {
  if (!place) return null;
  if (exact) return { ...place, exact: true };
  return {
    name: area,
    address: `${area}, ${city}`,
    lat: Math.round(place.lat * 100) / 100,
    lng: Math.round(place.lng * 100) / 100,
    exact: false,
  };
}

function toParty(ctx: DemoContext, p: cat.PartySeed): HouseParty {
  const host = PEOPLE.get(p.host_id)!;
  const { host_id: _h, face_ids, place, album, ...rest } = p;
  const status = ctx.state().partyStatus[p.id] ?? 'none';
  const going = status === 'going';
  const hostConnected = ctx.connected(host.id);
  return {
    ...rest,
    image: p.photos[0],
    // The host invited you, so you see their first name and photo; username waits for a connection
    host: { ...face(ctx, host.id), name: host.first_name, username: hostConnected ? host.username : '' },
    place: invitePlace(place, p.area, p.city, going),
    album: going ? [...(ctx.state().partyAlbums[p.id] ?? []), ...album] : [],
    going: p.going + (going ? 1 : 0),
    maybe: p.maybe + (status === 'maybe' ? 1 : 0),
    faces: face_ids.filter((id) => !ctx.blocked(id)).map((id) => face(ctx, id)),
    hosted_by_me: false,
    my_status: status,
  };
}

function myParty(ctx: DemoContext, p: HouseParty): HouseParty {
  return { ...p, album: [...(ctx.state().partyAlbums[p.id] ?? []), ...p.album] };
}

function allParties(ctx: DemoContext): HouseParty[] {
  return [
    ...ctx.state().myParties.map((p) => myParty(ctx, p)),
    ...cat.PARTIES.filter((p) => !ctx.blocked(p.host_id)).map((p) => toParty(ctx, p)),
  ];
}

const nearby = <T extends { distance_km: number | null }>(items: T[]) =>
  items.filter((i) => i.distance_km !== null).sort((a, b) => (a.distance_km ?? 0) - (b.distance_km ?? 0));

const upcoming = (events: EventItem[]) => [...events].sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));

const code = () => `CIR-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

/** First letter only until you're connected (same rule as Nearby). */
const initialOf = (name: string) => `${name.trim().charAt(0).toUpperCase()}.`;

function creator(ctx: DemoContext, c: cat.CreatorSeed): Creator {
  const connected = c.id === seed.ME || ctx.connected(c.id);
  return connected
    ? { ...c, connected: true }
    : { ...c, name: initialOf(c.name), username: null, connected: false };
}

function toVlog(ctx: DemoContext, v: cat.VlogSeed): Vlog {
  const liked = ctx.state().vlogLikes.has(v.id);
  const extra = ctx.state().vlogComments[v.id]?.length ?? 0;
  return {
    ...v,
    creator: creator(ctx, cat.CREATORS[v.creator]),
    likes: v.likes + (liked ? 1 : 0),
    liked,
    comment_count: v.comment_count + extra,
    is_mine: false,
  };
}

function allVlogs(ctx: DemoContext): Vlog[] {
  return [
    ...ctx.state().myVlogs.map((v) => ({ ...v, liked: ctx.state().vlogLikes.has(v.id) })),
    ...cat.VLOGS.map((v) => toVlog(ctx, v)),
  ];
}

function toLive(ctx: DemoContext, l: cat.LiveSeed): LiveStream {
  return { ...l, creator: creator(ctx, cat.CREATORS[l.creator]), viewers: l.viewers + Math.floor(Math.random() * 40) };
}

const USERNAME = /^[a-z0-9._]{3,24}$/;
const RESERVED = new Set(['circle', 'admin', 'support', 'help', 'official', 'team', 'root', 'me']);

function takenUsernames(ctx: DemoContext) {
  return new Set([...seed.PEOPLE.map((p) => p.username), ...Object.values(cat.CREATORS).map((c) => c.username)].filter(
    (u) => u !== ctx.me().username,
  ));
}

const HIGHLIGHT_META: Record<string, { title: string; icon: string }> = {
  club: { title: 'Nights out', icon: 'music' },
  concert: { title: 'Concerts', icon: 'stage' },
  dining: { title: 'Dining', icon: 'dining' },
  party: { title: 'House parties', icon: 'house' },
  outdoor: { title: 'Games', icon: 'sports' },
};

// ─────────────────────────────────────────────────────────────
// Memories: moments grouped into trips, nights and days, each cut into a mini vlog
// ─────────────────────────────────────────────────────────────
const HOUR = 3600 * 1000;
const PHOTO_S = 2.8;
const MAX_CLIPS = 14;

function allMoments(ctx: DemoContext): Moment[] {
  const fromCheckins: Moment[] = ctx
    .state()
    .checkins.filter((c) => c.user_id === seed.ME)
    .map((c) => ({
      id: c.id,
      kind: 'checkin',
      image: c.image,
      video: null,
      duration_s: null,
      place: c.venue_name,
      area: null,
      city: 'Mumbai',
      taken_at: c.created_at,
      verified: true,
    }));
  return [...ctx.state().moments, ...fromCheckins].sort((a, b) => (a.taken_at < b.taken_at ? 1 : -1));
}

const toClip = (m: Moment): MontageClip =>
  m.video
    ? { id: m.id, type: 'video', uri: m.video, poster: m.image, duration_s: Math.min(m.duration_s ?? 5, 6), caption: m.place }
    : { id: m.id, type: 'photo', uri: m.image, duration_s: PHOTO_S, caption: m.area ? `${m.place} · ${m.area}` : m.place };

const weekday = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'long' });

function buildMemories(ctx: DemoContext): Memory[] {
  const home = String(ctx.me().city || 'Mumbai');
  const asc = [...allMoments(ctx)].reverse();
  const groups: Moment[][] = [];
  for (const m of asc) {
    const g = groups[groups.length - 1];
    const last = g?.[g.length - 1];
    const gapH = last ? (Date.parse(m.taken_at) - Date.parse(last.taken_at)) / HOUR : Infinity;
    // Away from home, a trip holds together over day-and-a-half gaps; at home, over four days
    const sameCity = last && last.city === m.city;
    const limit = m.city === home ? 96 : 36;
    if (g && sameCity && gapH <= limit) g.push(m);
    else groups.push([m]);
  }

  return groups
    .filter((g) => g.length >= 3)
    .map((g) => {
      const first = g[0];
      const last = g[g.length - 1];
      const id = `mem-${first.id}`;
      const city = first.city;
      const days = Math.max(1, Math.round((Date.parse(last.taken_at) - Date.parse(first.taken_at)) / (24 * HOUR)) + 1);
      const places = [...new Set(g.map((m) => m.place))];
      const kind: MemoryKind = city !== home ? 'trip' : days > 1 ? 'night' : 'day';
      const auto = kind === 'trip' ? city : kind === 'night' ? `Your week in ${city}` : `${weekday(first.taken_at)} in ${city}`;
      const cover = (g.find((m) => m.kind === 'checkin') ?? g[Math.floor(g.length / 2)]).image;
      return {
        id,
        kind,
        title: ctx.state().memoryTitles[id] ?? auto,
        subtitle: [days > 1 ? `${days} days` : null, `${places.length} place${places.length === 1 ? '' : 's'}`, `${g.length} moments`]
          .filter(Boolean)
          .join(' · '),
        city,
        cover,
        starts_at: first.taken_at,
        ends_at: last.taken_at,
        places,
        moments: g,
        clips: g.slice(0, MAX_CLIPS).map(toClip),
        vlog_id: ctx.state().publishedMemories[id] ?? null,
      } satisfies Memory;
    })
    .sort((a, b) => (a.ends_at < b.ends_at ? 1 : -1));
}

function placeVisits(moments: Moment[]): PlaceVisit[] {
  const by = new Map<string, PlaceVisit>();
  for (const m of moments) {
    const key = `${m.place}|${m.city}`;
    const v = by.get(key);
    if (v) {
      v.visits += 1;
      v.verified ||= m.verified;
      if (m.taken_at > v.last_at) {
        v.last_at = m.taken_at;
        v.cover = m.image;
      }
    } else by.set(key, { name: m.place, city: m.city, visits: 1, last_at: m.taken_at, cover: m.image, verified: m.verified });
  }
  return [...by.values()].sort((a, b) => b.visits - a.visits || (a.last_at < b.last_at ? 1 : -1));
}

function montageVlog(ctx: DemoContext, input: { title: string; description: string; category: VlogCategory; clips: MontageClip[]; tagged: Vlog['tagged'] }): Vlog {
  const me = ctx.me();
  const first = input.clips[0];
  return {
    id: newId('vl'),
    title: input.title.trim() || 'Untitled',
    description: input.description.trim(),
    creator: {
      id: seed.ME,
      name: me.full_name ?? me.first_name ?? 'You',
      username: me.username ?? 'you',
      photo: ctx.myPhoto(),
      connected: true,
      verified: false,
      followers: 0,
    },
    thumbnail: first ? (first.type === 'photo' ? first.uri : first.poster ?? first.uri) : seed.img('1492684223066-81342ee5ff30', 1200),
    video: '',
    duration_s: Math.round(input.clips.reduce((t, c) => t + c.duration_s, 0) + 3),
    views: 0,
    likes: 0,
    liked: false,
    comment_count: 0,
    created_at: now(),
    category: input.category,
    tagged: input.tagged,
    sponsored: false,
    is_mine: true,
    montage: input.clips,
  };
}

const linkKind = (url: string): InviteLink['kind'] =>
  /spotify\.com/.test(url) ? 'spotify' : /youtu\.?be/.test(url) ? 'youtube' : /instagram\.com/.test(url) ? 'instagram' : /maps\.|goo\.gl\/maps/.test(url) ? 'maps' : 'link';

// ─────────────────────────────────────────────────────────────
// Plus One + Circle Stage helpers
// ─────────────────────────────────────────────────────────────
/** Circle's fee on artist bookings (paid by the person booking) */
const STAGE_FEE = 0.05;

export interface MyPlusOne {
  id: string;
  venue_id: string;
  starts_at: string;
  note: string;
  looking_for: LookingFor;
  status: 'open' | 'matched' | 'cancelled';
  volunteers: string[];
  matched_id: string | null;
  pass_id: string | null;
  created_at: string;
}

const genderFits = (personId: string, lookingFor: LookingFor) =>
  lookingFor === 'anyone' || (lookingFor === 'women' ? cat.WOMEN.has(personId) : !cat.WOMEN.has(personId));

/** Does a request's "looking for" include you? */
const fits = (ctx: DemoContext, lookingFor: LookingFor) => {
  const g = ctx.me().gender as string | null;
  return lookingFor === 'anyone' || (lookingFor === 'women' && g === 'woman') || (lookingFor === 'men' && g === 'man');
};

const venueName = (id: string) => cat.ALL_VENUES.find((v) => v.id === id)?.name ?? 'the club';

function plusPerson(ctx: DemoContext, id: string, revealed: boolean): PlusOnePerson {
  const p = PEOPLE.get(id)!;
  const show = revealed || ctx.connected(id);
  return {
    id,
    name: show ? p.first_name : initialOf(p.first_name),
    is_initial: !show,
    age: p.age,
    badges: p.badges.slice(0, 3),
    vibe: p.compatibility,
    photo: p.photos[0],
  };
}

const savesEach = (e: EntryPrices) => (e.stag === null ? 0 : Math.max(0, e.stag - e.couple / 2));

function plusVenue(id: string) {
  const v = cat.ALL_VENUES.find((x) => x.id === id)!;
  return { id: v.id, name: v.name, area: v.area, image: v.image, entry: cat.CLUB_ENTRY[v.id] };
}

function toPlusOne(ctx: DemoContext, r: cat.PlusOneSeed | MyPlusOne): PlusOneRequest {
  if ('host_id' in r) {
    const mine = ctx.state().plusOneStatus[r.id] ?? 'none';
    const matched = mine === 'matched';
    const venue = plusVenue(r.venue_id);
    return {
      id: r.id,
      venue,
      starts_at: r.starts_at,
      note: r.note,
      looking_for: r.looking_for,
      host: plusPerson(ctx, r.host_id, matched),
      is_mine: false,
      status: matched ? 'matched' : 'open',
      my_status: mine,
      volunteer_count: r.volunteers + (mine === 'volunteered' || matched ? 1 : 0),
      volunteers: [],
      matched_with: null,
      pass_id: ctx.state().plusOnePass[r.id] ?? null,
      saves: savesEach(venue.entry),
      created_at: seed.minutesAgo(r.hours_ago * 60),
    };
  }
  const venue = plusVenue(r.venue_id);
  return {
    id: r.id,
    venue,
    starts_at: r.starts_at,
    note: r.note,
    looking_for: r.looking_for,
    host: { id: seed.ME, name: 'You', is_initial: false, age: null, badges: [], vibe: 100, photo: ctx.myPhoto() },
    is_mine: true,
    status: r.status,
    my_status: 'none',
    volunteer_count: r.volunteers.length,
    volunteers: r.volunteers.filter((id) => !ctx.blocked(id)).map((id) => plusPerson(ctx, id, false)),
    matched_with: r.matched_id ? plusPerson(ctx, r.matched_id, true) : null,
    pass_id: r.pass_id,
    saves: savesEach(venue.entry),
    created_at: r.created_at,
  };
}

/** The couple pass: one booking both of you show at the door. */
function couplePass(ctx: DemoContext, venueId: string, startsAt: string, partner: string): Booking {
  const v = plusVenue(venueId);
  const b: Booking = {
    id: newId('bk'), kind: 'club', ref_id: venueId, title: v.name, subtitle: `Couple entry with ${partner}`,
    image: v.image, when: startsAt, guests: 2, package_name: 'Couple entry', total: v.entry.couple, discount: 0,
    code: code(), status: 'confirmed', created_at: now(),
  };
  ctx.state().bookings.unshift(b);
  return b;
}

function notify(ctx: DemoContext, n: Omit<FomoNotification, 'id' | 'read' | 'created_at'>) {
  ctx.state().extraNotifications.unshift({ ...n, id: newId('n'), read: false, created_at: now() });
}

function allNotifications(ctx: DemoContext): FomoNotification[] {
  const s = ctx.state();
  return [
    ...s.extraNotifications.map((n) => ({ ...n, read: s.readNotifications.has(n.id) })),
    ...cat.NOTIFICATIONS.map((n): FomoNotification => ({ ...n, read: s.readNotifications.has(n.id) })),
  ];
}

function allArtists(ctx: DemoContext): Artist[] {
  const mine = ctx.state().myArtist;
  const priced = (a: Omit<Artist, 'price_from' | 'is_mine'> & { is_mine?: boolean }): Artist => ({
    ...a,
    is_mine: !!a.is_mine,
    price_from: Math.min(...a.packages.map((p) => p.price)),
  });
  return [...(mine ? [priced(mine)] : []), ...cat.ARTISTS.map(priced)];
}

// ─────────────────────────────────────────────────────────────
// RPC handlers
// ─────────────────────────────────────────────────────────────
export function featureRpcs(ctx: DemoContext): Record<string, (args: Row) => Result> {
  const venues = () => cat.ALL_VENUES.map((v) => toVenue(ctx, v));
  const events = () => cat.EVENTS.map((e) => toEvent(ctx, e));

  return {
    // ── Explore ──
    explore_home: () => {
      const clubs = nearby(cat.CLUBS.map((v) => toVenue(ctx, v)));
      const evs = events();
      const unread = allNotifications(ctx).filter((n) => !n.read).length;
      const home: ExploreHome = {
        city: ctx.me().city || 'Mumbai',
        around: [
          { label: 'Techno', count: 12, icon: 'music' },
          { label: 'Live music', count: 9, icon: 'stage' },
          { label: 'Pickleball', count: 6, icon: 'sports' },
          { label: 'Comedy', count: 5, icon: 'chat' },
          { label: 'House parties', count: 3 + ctx.state().myParties.length, icon: 'house' },
          { label: 'Painting', count: 3, icon: 'art' },
        ],
        tonight: upcoming(evs.filter((e) => e.distance_km !== null && e.starts_at < cat.at(1, 6))),
        artist_today: {
          name: 'Aerreo', genre: 'Melodic techno', image: cat.EVENTS[2].image, event_id: 'ev-afterlife',
          venue: 'Basement 9', time: '11:30 PM',
        },
        clubs,
        concerts: upcoming(nearby(evs.filter((e) => e.kind === 'concert'))),
        dining: nearby(cat.RESTAURANTS.map((v) => toVenue(ctx, v))),
        parties: allParties(ctx),
        outdoor: nearby(cat.OUTDOOR.map((v) => toVenue(ctx, v))),
        celebrations: cat.CELEBRATIONS.map((v) => toVenue(ctx, v)),
        unread,
      };
      return ok(home);
    },

    explore_list: ({ category }) => {
      switch (category) {
        case 'clubs':
          return ok({ kind: 'venues', items: nearby(cat.CLUBS.map((v) => toVenue(ctx, v))) });
        case 'dining':
          return ok({ kind: 'venues', items: nearby(cat.RESTAURANTS.map((v) => toVenue(ctx, v))) });
        case 'outdoor':
          return ok({ kind: 'venues', items: nearby(cat.OUTDOOR.map((v) => toVenue(ctx, v))) });
        case 'celebrations':
          return ok({ kind: 'venues', items: cat.CELEBRATIONS.map((v) => toVenue(ctx, v)) });
        case 'concerts':
          // Nearby first; other cities are found through search (BookMyShow-style)
          return ok({ kind: 'events', items: upcoming(events().filter((e) => e.distance_km !== null)) });
        case 'parties':
          return ok({ kind: 'parties', items: allParties(ctx) });
        default:
          return fail('unknown_category');
      }
    },

    venue_detail: ({ id }) => {
      const v = cat.ALL_VENUES.find((x) => x.id === id);
      return v ? ok(toVenue(ctx, v)) : fail('not_found');
    },

    event_detail: ({ id }) => {
      const e = cat.EVENTS.find((x) => x.id === id);
      return e ? ok(toEvent(ctx, e)) : fail('not_found');
    },

    party_detail: ({ id }) => {
      const p = allParties(ctx).find((x) => x.id === id);
      return p ? ok(p) : fail('not_found');
    },

    search_explore: ({ query }) => {
      const q = String(query ?? '').trim().toLowerCase();
      const match = (...fields: (string | null | undefined)[]) => fields.some((f) => f?.toLowerCase().includes(q));
      const all = venues();
      const evs = events();
      if (!q) {
        const results: SearchResults = {
          clubs: nearby(all.filter((v) => v.kind === 'club')).slice(0, 4),
          dining: nearby(all.filter((v) => v.kind === 'restaurant')).slice(0, 4),
          outdoor: [],
          events: upcoming(evs.filter((e) => e.distance_km !== null)).slice(0, 6),
          parties: [],
        };
        return ok(results);
      }
      const v = all.filter((x) => match(x.name, x.area, x.city, x.sport, ...x.tags, x.tonight?.artist, x.tonight?.genre));
      const results: SearchResults = {
        clubs: v.filter((x) => x.kind === 'club' || x.kind === 'celebration'),
        dining: v.filter((x) => x.kind === 'restaurant'),
        outdoor: v.filter((x) => x.kind === 'outdoor'),
        // Concerts in every city, nearest and soonest first
        events: upcoming(evs.filter((e) => match(e.title, e.artist, e.genre, e.venue_name, e.area, e.city))).sort(
          (a, b) => Number(a.distance_km === null) - Number(b.distance_km === null),
        ),
        parties: allParties(ctx).filter((p) => match(p.title, p.area, ...p.vibe)),
      };
      return ok(results);
    },

    // ── Bookings ──
    create_booking: ({ kind, ref_id, package_id, when, guests, slot }) => {
      const k = kind as BookingKind;
      let title = '';
      let image = '';
      let pkgName = 'Reservation';
      let price = 0;
      let discount = 0;
      let unitsForPrice = Number(guests) || 1;

      if (k === 'event') {
        const e = cat.EVENTS.find((x) => x.id === ref_id);
        if (!e) return fail('not_found');
        const t = e.tiers.find((x) => x.id === package_id) ?? e.tiers[0];
        title = e.title;
        image = e.image;
        pkgName = t.name;
        price = t.price;
      } else {
        const v = cat.ALL_VENUES.find((x) => x.id === ref_id);
        if (!v) return fail('not_found');
        title = v.name;
        image = v.image;
        discount = v.discount_pct;
        const p = v.packages.find((x) => x.id === package_id);
        if (p) {
          pkgName = p.name;
          price = p.price;
          if (p.per !== 'person' && p.per !== 'ticket') unitsForPrice = 1;
        } else {
          pkgName = k === 'dining' ? 'Table reservation' : 'Reservation';
        }
      }

      const gross = price * unitsForPrice;
      const total = Math.round(gross * (1 - discount / 100));
      const booking: Booking = {
        id: newId('bk'),
        kind: k,
        ref_id,
        title,
        subtitle: [pkgName, `${guests} ${Number(guests) === 1 ? 'guest' : 'guests'}`, slot].filter(Boolean).join(' · '),
        image,
        when,
        guests: Number(guests) || 1,
        package_name: pkgName,
        total,
        discount,
        code: code(),
        status: k === 'celebration' ? 'requested' : 'confirmed',
        created_at: now(),
      };
      ctx.state().bookings.unshift(booking);
      return ok(booking);
    },

    my_bookings: () =>
      ok([...ctx.state().bookings].sort((a, b) => (a.when < b.when ? -1 : 1))),

    booking_detail: ({ id }) => {
      const b = ctx.state().bookings.find((x) => x.id === id);
      return b ? ok(b) : fail('not_found');
    },

    cancel_booking: ({ id }) => {
      ctx.state().bookings = ctx.state().bookings.filter((b) => b.id !== id);
      return ok(null);
    },

    // ── House parties & hosting ──
    /** Going / Maybe / Not going. "Going" waits for the host when the party needs approval. */
    rsvp_party: ({ id, status }) => {
      const party = allParties(ctx).find((p) => p.id === id);
      if (!party) return fail('not_found');
      if (party.hosted_by_me) return fail('host_cannot_rsvp');
      const want = String(status) as RsvpStatus;
      const next: RsvpStatus = want === 'going' && party.approval ? 'requested' : want;
      ctx.state().partyStatus[id] = next;
      const addBooking = () => {
        if (ctx.state().bookings.some((b) => b.ref_id === id)) return;
        ctx.state().bookings.unshift({
          id: newId('bk'), kind: 'party', ref_id: id, title: party.title, subtitle: `Hosted by ${party.host.name}`,
          image: party.image, when: party.starts_at, guests: 1, package_name: 'RSVP', total: party.entry, discount: 0,
          code: code(), status: 'confirmed', created_at: now(),
        });
      };
      if (next === 'requested') {
        // The host approves a few seconds later in the demo
        setTimeout(() => {
          if (ctx.state().partyStatus[id] === 'requested') {
            ctx.state().partyStatus[id] = 'going';
            addBooking();
          }
        }, 6000);
      }
      if (next === 'going') addBooking();
      if (next === 'not_going' || next === 'maybe') {
        ctx.state().bookings = ctx.state().bookings.filter((b) => b.ref_id !== id);
      }
      return ok(next);
    },

    /** Guests who are going (and the host) add to the shared album. */
    add_party_photos: ({ id, paths }) => {
      const party = allParties(ctx).find((p) => p.id === id);
      if (!party) return fail('not_found');
      if (!party.hosted_by_me && party.my_status !== 'going') return fail('not_going');
      const urls = (paths as string[]).map((x) => ctx.resolveFile(x));
      ctx.state().partyAlbums[id] = [...urls, ...(ctx.state().partyAlbums[id] ?? [])];
      return ok(urls.length);
    },

    create_house_party: ({ title, host_note, starts_at, ends_at, area, place, links, capacity, entry, byob, approval, vibe, photos, kind }) => {
      const me = ctx.me();
      const pics = ((photos as string[]) ?? []).map((x) => ctx.resolveFile(x));
      if (pics.length < 1 || pics.length > 6) return fail('photos_1_to_6');
      const pl = place as Omit<InvitePlace, 'exact'> | null;
      const party: HouseParty = {
        id: newId('hp'),
        title: String(title).trim(),
        host: { id: seed.ME, name: me.first_name ?? 'You', photo: ctx.myPhoto(), username: me.username ?? 'you' },
        photos: pics,
        image: pics[0],
        host_note: String(host_note ?? '').trim(),
        place: pl ? { ...pl, exact: true } : null,
        links: ((links as { title: string; url: string }[]) ?? []).map((l) => ({
          id: newId('l'),
          title: l.title?.trim() || l.url.replace(/^https?:\/\//, '').split('/')[0],
          url: l.url,
          kind: linkKind(l.url),
        })),
        area: String(area || pl?.name || 'Your place'),
        city: me.city || 'Mumbai',
        starts_at,
        ends_at: ends_at ?? null,
        capacity: Number(capacity) || 20,
        going: 1,
        maybe: 0,
        album: [],
        vibe: (vibe as string[]) ?? [],
        entry: Number(entry) || 0,
        byob: !!byob,
        approval: !!approval,
        about: String(host_note ?? ''),
        faces: [],
        hosted_by_me: true,
        my_status: 'going',
        kind: kind === 'club' ? 'club' : 'house',
      };
      ctx.state().myParties.unshift(party);
      return ok(party);
    },

    /** Location search for hosts (Google Places replaces this when a key is configured). */
    search_places: ({ query }) => {
      const q = String(query ?? '').trim().toLowerCase();
      const list = q ? cat.DEMO_PLACES.filter((p) => `${p.name} ${p.address}`.toLowerCase().includes(q)) : cat.DEMO_PLACES;
      return ok(list.slice(0, 8));
    },

    artist_tiers: () => ok(cat.ARTIST_TIERS),

    host_club_enquiry: ({ venue_id, tier, date, guests, notes }) => {
      const v = cat.CLUBS.find((x) => x.id === venue_id);
      const t = cat.ARTIST_TIERS.find((x) => x.tier === tier);
      if (!v || !t) return fail('not_found');
      const booking: Booking = {
        id: newId('bk'),
        kind: 'host_club',
        ref_id: venue_id,
        title: `Your night at ${v.name}`,
        subtitle: `${t.name} (${t.examples}) · ${guests} guests${notes ? ' · notes added' : ''}`,
        image: v.image,
        when: date,
        guests: Number(guests) || 50,
        package_name: `Tier ${t.tier} artist`,
        total: (v.min_spend ?? 0) + t.fee_from,
        discount: 0,
        code: code(),
        status: 'requested',
        created_at: now(),
      };
      ctx.state().bookings.unshift(booking);
      return ok(booking);
    },

    // ── FOMO alerts ──
    notifications: () => ok(allNotifications(ctx)),
    mark_notifications_read: () => {
      allNotifications(ctx).forEach((n) => ctx.state().readNotifications.add(n.id));
      return ok(null);
    },

    // ── Plus One (couple entry) ──
    plusone_board: () => {
      const mine = ctx.state().myPlusOnes.filter((r) => r.status === 'open' || r.status === 'matched').map((r) => toPlusOne(ctx, r));
      const open = cat.PLUS_ONES.filter((s) => !ctx.blocked(s.host_id) && fits(ctx, s.looking_for))
        .map((s) => toPlusOne(ctx, s))
        .filter((r) => r.status === 'open' || r.my_status === 'matched')
        .sort((a, b) => (a.starts_at < b.starts_at ? -1 : 1));
      const board: PlusOneBoard = { mine, open, reach: 140 + Math.floor(Math.random() * 40) };
      return ok(board);
    },
    plusone_detail: ({ id }) => {
      const own = ctx.state().myPlusOnes.find((r) => r.id === id);
      if (own) return ok(toPlusOne(ctx, own));
      const s = cat.PLUS_ONES.find((x) => x.id === id);
      return s && !ctx.blocked(s.host_id) ? ok(toPlusOne(ctx, s)) : fail('not_found');
    },
    plusone_create: ({ venue_id, starts_at, note, looking_for }) => {
      const venue = cat.ALL_VENUES.find((v) => v.id === venue_id);
      if (!venue || !cat.CLUB_ENTRY[String(venue_id)]) return fail('not_a_club');
      if (ctx.state().myPlusOnes.some((r) => r.status === 'open')) return fail('one_at_a_time');
      const req: MyPlusOne = {
        id: newId('po'),
        venue_id: String(venue_id),
        starts_at: String(starts_at),
        note: String(note ?? '').trim().slice(0, 140),
        looking_for: (looking_for as LookingFor) ?? 'anyone',
        status: 'open',
        volunteers: [],
        matched_id: null,
        pass_id: null,
        created_at: now(),
      };
      ctx.state().myPlusOnes.unshift(req);
      // People nearby who fit start saying "I'm in" over the next few seconds
      const pool = seed.PEOPLE.filter((p) => !ctx.blocked(p.id) && genderFits(p.id, req.looking_for))
        .sort((a, b) => Number(ctx.connected(a.id)) - Number(ctx.connected(b.id)))
        .slice(0, 4);
      pool.forEach((p, i) =>
        setTimeout(() => {
          if (req.status !== 'open') return;
          req.volunteers.push(p.id);
          notify(ctx, {
            title: `${initialOf(p.first_name)} is in`,
            body: `Someone wants to be your +1 at ${venue.name}. Pick who you go with.`,
            image: venue.image,
            href: `/plusone/${req.id}`,
          });
        }, 2500 + i * 3500),
      );
      return ok(toPlusOne(ctx, req));
    },
    plusone_volunteer: ({ id }) => {
      const s = cat.PLUS_ONES.find((x) => x.id === id);
      if (!s || !fits(ctx, s.looking_for)) return fail('not_found');
      if (ctx.state().plusOneStatus[s.id] === 'volunteered') return ok('volunteered');
      ctx.state().plusOneStatus[s.id] = 'volunteered';
      // The host picks you a few seconds later in the demo
      setTimeout(() => {
        if (ctx.state().plusOneStatus[s.id] !== 'volunteered') return;
        ctx.state().plusOneStatus[s.id] = 'matched';
        const host = PEOPLE.get(s.host_id)!;
        ctx.connect(s.host_id);
        const pass = couplePass(ctx, s.venue_id, s.starts_at, host.first_name);
        ctx.state().plusOnePass[s.id] = pass.id;
        notify(ctx, {
          title: `${host.first_name} picked you`,
          body: `You’re ${host.first_name}’s +1 at ${venueName(s.venue_id)}. Your couple pass is ready, and you can chat now.`,
          image: host.photos[0],
          href: `/plusone/${s.id}`,
        });
      }, 5000);
      return ok('volunteered');
    },
    plusone_withdraw: ({ id }) => {
      if (ctx.state().plusOneStatus[String(id)] === 'volunteered') delete ctx.state().plusOneStatus[String(id)];
      return ok(true);
    },
    plusone_pick: ({ id, user_id }) => {
      const req = ctx.state().myPlusOnes.find((r) => r.id === id);
      if (!req || req.status !== 'open') return fail('not_found');
      if (!req.volunteers.includes(String(user_id))) return fail('not_a_volunteer');
      const p = PEOPLE.get(String(user_id))!;
      req.status = 'matched';
      req.matched_id = p.id;
      ctx.connect(p.id);
      req.pass_id = couplePass(ctx, req.venue_id, req.starts_at, p.first_name).id;
      return ok(toPlusOne(ctx, req));
    },
    plusone_cancel: ({ id }) => {
      const req = ctx.state().myPlusOnes.find((r) => r.id === id);
      if (req && req.status === 'open') req.status = 'cancelled';
      return ok(true);
    },

    // ── Circle Stage (artists) ──
    artists_list: ({ kind }) => {
      const list = allArtists(ctx).filter((a) => a.status === 'live' && (!kind || kind === 'All' || a.kind === kind));
      return ok(list.sort((a, b) => b.rating * Math.log(b.reviews_count + 2) - a.rating * Math.log(a.reviews_count + 2)));
    },
    artist_detail: ({ id }) => {
      const a = allArtists(ctx).find((x) => x.id === id);
      return a ? ok(a) : fail('not_found');
    },
    artist_book: ({ artist_id, package_id, date, event_type, place, guests, notes }) => {
      const a = allArtists(ctx).find((x) => x.id === artist_id);
      const p = a?.packages.find((x) => x.id === package_id);
      if (!a || !p) return fail('not_found');
      if (a.is_mine) return fail('cannot_book_yourself');
      if (a.booked_dates.includes(String(date).slice(0, 10))) return fail('date_taken');
      const fee = Math.round(p.price * STAGE_FEE);
      const booking: Booking = {
        id: newId('bk'), kind: 'artist', ref_id: a.id, title: a.stage_name, subtitle: `${p.name} · ${String(event_type)}`,
        image: a.photos[0], when: String(date), guests: Number(guests) || 0, package_name: p.name, total: p.price + fee, discount: 0,
        code: code(), status: 'requested', created_at: now(),
      };
      ctx.state().bookings.unshift(booking);
      ctx.state().artistBookingNotes[booking.id] = { place: String(place ?? ''), notes: String(notes ?? '') };
      // The artist confirms a few seconds later in the demo
      setTimeout(() => {
        booking.status = 'confirmed';
        notify(ctx, {
          title: `${a.stage_name} confirmed`,
          body: `${p.name} for your ${String(event_type).toLowerCase()} on ${new Date(String(date)).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}.`,
          image: a.photos[0],
          href: `/plans/${booking.id}`,
        });
      }, 7000);
      return ok(booking);
    },
    stage_dashboard: () => {
      const s = ctx.state();
      const confirmed = s.stageRequests.filter((b) => b.status === 'confirmed');
      const month = new Date().getMonth();
      const d: StageDashboard = {
        artist: s.myArtist ? { ...s.myArtist, price_from: Math.min(...s.myArtist.packages.map((p) => p.price)) } : null,
        requests: s.stageRequests.filter((b) => b.status === 'requested'),
        upcoming: confirmed.sort((a, b) => (a.date < b.date ? -1 : 1)),
        earnings_month: confirmed.filter((b) => new Date(b.date).getMonth() === month).reduce((t, b) => t + b.package.price, 0),
        profile_views_week: s.myArtist ? 148 + s.stageRequests.length * 23 : 0,
      };
      return ok(d);
    },
    stage_save: (input) => {
      const s = ctx.state();
      const me = ctx.me();
      const photos = ((input.photos as string[]) ?? []).map((x) => ctx.resolveFile(x));
      if (!photos.length) return fail('photo_required');
      const packages = ((input.packages as Omit<ArtistPackage, 'id'>[]) ?? []).filter((p) => p.name && p.price > 0);
      if (!packages.length) return fail('package_required');
      const first = !s.myArtist;
      const saved: Omit<Artist, 'price_from'> = {
        id: s.myArtist?.id ?? newId('ar'),
        user_id: seed.ME,
        stage_name: String(input.stage_name ?? me.first_name ?? 'You').trim(),
        kind: (input.kind as ArtistKind) ?? 'DJ',
        tags: (input.tags as string[]) ?? [],
        city: String(input.city || me.city || 'Mumbai'),
        bio: String(input.bio ?? '').trim(),
        photos,
        links: ((input.links as { title: string; url: string }[]) ?? []).map((l) => ({
          id: newId('al'),
          title: l.title?.trim() || l.url.replace(/^https?:\/\//, '').split('/')[0],
          url: l.url,
          kind: linkKind(l.url),
        })),
        packages: packages.map((p) => ({ ...p, id: newId('pk'), price: Number(p.price) })),
        rating: s.myArtist?.rating ?? 0,
        reviews_count: s.myArtist?.reviews_count ?? 0,
        bookings_count: s.myArtist?.bookings_count ?? 0,
        verified: false,
        status: 'live',
        travels: !!input.travels,
        equipment: !!input.equipment,
        available_days: (input.available_days as number[]) ?? [5, 6],
        booked_dates: [],
        reviews: s.myArtist?.reviews ?? [],
        is_mine: true,
      };
      s.myArtist = saved;
      if (first) {
        // First requests arrive soon after you go live (demo)
        const clients = ['p-ananya', 'p-kabir'];
        clients.forEach((cid, i) =>
          setTimeout(() => {
            const artist = s.myArtist;
            if (!artist) return;
            const p = PEOPLE.get(cid)!;
            const pk = artist.packages[0];
            const connected = ctx.connected(cid);
            const req: ArtistBooking = {
              id: newId('sr'),
              artist: { id: artist.id, stage_name: artist.stage_name, kind: artist.kind, cover: artist.photos[0] },
              package: pk,
              date: cat.at(3 + i * 4, 21),
              event_type: i === 0 ? 'House party' : 'Birthday',
              place: i === 0 ? 'Bandra West' : 'Juhu',
              guests: i === 0 ? 35 : 20,
              notes: i === 0 ? 'Rooftop, about 35 people. We have speakers.' : 'Surprise birthday, starts at 9.',
              status: 'requested',
              total: pk.price,
              fee: Math.round(pk.price * STAGE_FEE),
              client: { id: cid, name: connected ? p.first_name : initialOf(p.first_name), is_initial: !connected },
              created_at: now(),
            };
            s.stageRequests.unshift(req);
            notify(ctx, {
              title: 'New booking request',
              body: `${req.event_type} on ${new Date(req.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })} · ${pk.name}`,
              image: artist.photos[0],
              href: '/stage',
            });
          }, 4000 + i * 6000),
        );
      }
      return ok({ ...saved, price_from: Math.min(...saved.packages.map((p) => p.price)) });
    },
    stage_respond: ({ booking_id, accept }) => {
      const s = ctx.state();
      const b = s.stageRequests.find((x) => x.id === booking_id);
      if (!b || b.status !== 'requested') return fail('not_found');
      b.status = accept ? 'confirmed' : 'declined';
      if (accept && s.myArtist) {
        s.myArtist.booked_dates = [...s.myArtist.booked_dates, b.date.slice(0, 10)];
        s.myArtist.bookings_count += 1;
      }
      return ok(b);
    },

    // ── Games ──
    games: () => ok({ games: cat.GAMES, coming_soon: cat.COMING_SOON_GAMES }),
    find_opponent: ({ exclude }) => {
      const pool = cat.GAME_OPPONENTS.filter((id) => !ctx.blocked(id) && id !== exclude);
      const p = PEOPLE.get(pool[Math.floor(Math.random() * pool.length)])!;
      const opponent: Opponent = {
        id: p.id,
        name: p.first_name,
        username: p.username,
        photo: p.photos[0],
        age: p.age,
        city: p.city,
        badges: p.badges.slice(0, 3),
        games_won: 12 + Math.floor(Math.random() * 80),
      };
      return ok(opponent);
    },

    // ── Usernames ──
    check_username: ({ username }) => {
      const u = String(username ?? '').trim().toLowerCase();
      if (!USERNAME.test(u)) {
        return ok({ available: false, reason: 'Use 3–24 letters, numbers, dots or underscores.', suggestions: [] });
      }
      const taken = takenUsernames(ctx);
      if (RESERVED.has(u) || taken.has(u)) {
        const suggestions = [`${u}.in`, `${u}_${new Date().getFullYear() % 100}`, `the.${u}`].filter((s) => !taken.has(s));
        return ok({ available: false, reason: 'That username is taken.', suggestions });
      }
      return ok({ available: true, reason: null, suggestions: [] });
    },

    find_by_username: ({ username }) => {
      const u = String(username ?? '').trim().replace(/^@/, '').toLowerCase();
      if (u === ctx.me().username) return ok({ user_id: seed.ME, username: u, initial: (ctx.me().first_name ?? '?')[0], is_self: true });
      const p = seed.PEOPLE.find((x) => x.username === u && !ctx.blocked(x.id));
      return ok(p ? { user_id: p.id, username: p.username, initial: p.first_name[0], is_self: false } : null);
    },

    // ── Check-ins & highlights ──
    checkin_places: () => {
      const places: CheckInPlace[] = [
        { venue_id: 'v-soho', name: 'Soho House Mumbai', area: 'Juhu', category: 'lounge', distance_m: 6, detected: true, event_name: 'Terrace Sessions' },
        { venue_id: 'r-casalume', name: 'Casa Lume', area: 'Juhu', category: 'restaurant', distance_m: 780, detected: false, event_name: null },
        { venue_id: 'v-aurum', name: 'Aurum Rooftop', area: 'Juhu', category: 'club', distance_m: 860, detected: false, event_name: 'Sundowner' },
        { venue_id: 'o-juhuturf', name: 'Juhu Turf Arena', area: 'Juhu', category: 'outdoor', distance_m: 1100, detected: false, event_name: null },
        { venue_id: 'v-basement9', name: 'Basement 9', area: 'Lower Parel', category: 'club', distance_m: 2100, detected: false, event_name: 'Afterlife Night' },
      ];
      return ok(places);
    },

    highlights: ({ user_id }) => {
      const uid = user_id === 'me' ? seed.ME : user_id;
      if (uid !== seed.ME && !ctx.connected(uid)) return ok([]);
      const mine = ctx.state().checkins.filter((c) => c.user_id === uid).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
      const groups = new Map<string, seed.DemoCheckIn[]>();
      for (const c of mine) groups.set(c.category, [...(groups.get(c.category) ?? []), c]);
      const out: Highlight[] = [...groups.entries()].map(([category, items]) => ({
        id: `${uid}:${category}`,
        title: HIGHLIGHT_META[category]?.title ?? 'Places',
        icon: HIGHLIGHT_META[category]?.icon ?? 'star',
        cover: items[0].image,
        items: items.map((i) => ({ id: i.id, image: i.image, place: i.venue_name, created_at: i.created_at })),
      }));
      return ok(out);
    },

    // ── Vlogs ──
    vlog_feed: ({ category }) =>
      ok(
        allVlogs(ctx)
          .filter((v) => !category || category === 'All' || v.category === (category as VlogCategory))
          .sort((a, b) => (a.created_at < b.created_at ? 1 : -1)),
      ),
    user_vlogs: ({ user_id }) => {
      const uid = user_id === 'me' ? seed.ME : user_id;
      return ok(allVlogs(ctx).filter((v) => v.creator.id === uid));
    },
    vlog_detail: ({ id }) => {
      const v = allVlogs(ctx).find((x) => x.id === id);
      return v ? ok(v) : fail('not_found');
    },
    toggle_vlog_like: ({ id }) => {
      const s = ctx.state().vlogLikes;
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return ok(s.has(id));
    },
    vlog_comments: ({ id }) =>
      ok([
        ...cat.VLOG_COMMENTS.map(([name, body], i) => {
          const person = seed.PEOPLE.find((x) => x.first_name === name);
          const connected = !!person && ctx.connected(person.id);
          return { name: connected ? name : initialOf(name), is_initial: !connected, photo: person ? person.photos[0] : null, i, body };
        }).map(({ name, is_initial, photo, i, body }) => ({
          id: `${id}-c${i}`,
          name,
          is_initial,
          photo,
          body,
          created_at: seed.minutesAgo(30 * (i + 1)),
        })),
        ...(ctx.state().vlogComments[id] ?? []),
      ]),
    add_vlog_comment: ({ id, body }) => {
      const me = ctx.me();
      const comment: VlogComment = { id: newId('vc'), name: me.first_name ?? 'You', is_initial: false, photo: ctx.myPhoto(), body: String(body).trim(), created_at: now() };
      ctx.state().vlogComments[id] = [...(ctx.state().vlogComments[id] ?? []), comment];
      return ok(comment);
    },
    live_streams: () => ok(cat.LIVE.map((l) => toLive(ctx, l))),
    live_detail: ({ id }) => {
      const l = cat.LIVE.find((x) => x.id === id);
      return l ? ok(toLive(ctx, l)) : fail('not_found');
    },
    create_vlog: ({ title, description, category, video_path, thumbnail_path, duration_s, tagged }) => {
      const me = ctx.me();
      const vlog: Vlog = {
        id: newId('vl'),
        title: String(title).trim(),
        description: String(description ?? '').trim(),
        creator: {
          id: seed.ME,
          name: me.full_name ?? me.first_name ?? 'You',
          username: me.username ?? 'you',
          photo: ctx.myPhoto(),
          connected: true,
          verified: false,
          followers: 0,
        },
        thumbnail: thumbnail_path ? ctx.resolveFile(thumbnail_path) : seed.img('1492684223066-81342ee5ff30', 1200),
        video: ctx.resolveFile(video_path),
        duration_s: Number(duration_s) || 0,
        views: 0,
        likes: 0,
        liked: false,
        comment_count: 0,
        created_at: now(),
        category: (category as VlogCategory) ?? 'Nightlife',
        tagged: tagged ?? null,
        sponsored: false,
        is_mine: true,
        montage: null,
      };
      ctx.state().myVlogs.unshift(vlog);
      return ok(vlog.id);
    },

    /** "Make a vlog": photos and clips stitched into one montage */
    create_montage_vlog: ({ title, description, category, clips, tagged }) => {
      const input = (clips as { type: 'photo' | 'video'; path: string; poster?: string | null; duration_s: number; caption?: string }[]) ?? [];
      const list = input.map(
        (c, i): MontageClip => ({
          id: `c${i}`,
          type: c.type,
          uri: ctx.resolveFile(c.path),
          poster: c.poster ? ctx.resolveFile(c.poster) : null,
          duration_s: c.type === 'video' ? Math.min(Number(c.duration_s) || 5, 15) : PHOTO_S,
          caption: c.caption ?? null,
        }),
      );
      if (list.length < 2) return fail('need_two_clips');
      const vlog = montageVlog(ctx, {
        title: String(title ?? ''),
        description: String(description ?? ''),
        category: (category as VlogCategory) ?? 'Travel',
        clips: list,
        tagged: (tagged as Vlog['tagged']) ?? null,
      });
      ctx.state().myVlogs.unshift(vlog);
      return ok(vlog.id);
    },

    // ── Memories ──
    memories_home: () => {
      const moments = allMoments(ctx);
      const places = placeVisits(moments);
      const home: MemoriesHome = {
        memories: buildMemories(ctx),
        moments,
        places,
        counts: { moments: moments.length, places: places.length, cities: new Set(moments.map((m) => m.city)).size },
      };
      return ok(home);
    },
    memory_detail: ({ id }) => {
      const m = buildMemories(ctx).find((x) => x.id === id);
      return m ? ok(m) : fail('not_found');
    },
    rename_memory: ({ id, title }) => {
      ctx.state().memoryTitles[String(id)] = String(title).trim();
      return ok(true);
    },
    /** Adds a memory's mini vlog to your Vlogs */
    publish_memory: ({ id, title, clip_ids }) => {
      const m = buildMemories(ctx).find((x) => x.id === id);
      if (!m) return fail('not_found');
      if (m.vlog_id) return ok(m.vlog_id);
      const keep = clip_ids ? new Set(clip_ids as string[]) : null;
      const clips = keep ? m.clips.filter((c) => keep.has(c.id)) : m.clips;
      if (clips.length < 2) return fail('need_two_clips');
      const vlog = montageVlog(ctx, {
        title: String(title ?? m.title),
        description: `${m.subtitle}. Made from my Circle memories.`,
        category: m.kind === 'trip' ? 'Travel' : 'Nightlife',
        clips,
        tagged: null,
      });
      ctx.state().myVlogs.unshift(vlog);
      ctx.state().publishedMemories[m.id] = vlog.id;
      return ok(vlog.id);
    },
    /** Snaps you send and photos from Circle's camera land in Memories (if that's on) */
    save_moment: ({ path, media_type, place }) => {
      if (!ctx.state().settings.save_moments) return ok(null);
      const uri = ctx.resolveFile(String(path));
      const m: Moment = {
        id: newId('m'),
        kind: media_type === 'video' ? 'clip' : 'photo',
        image: uri,
        video: media_type === 'video' ? uri : null,
        duration_s: media_type === 'video' ? 5 : null,
        place: String(place ?? 'Soho House Mumbai'),
        area: null,
        city: String(ctx.me().city || 'Mumbai'),
        taken_at: now(),
        verified: false,
      };
      ctx.state().moments.unshift(m);
      return ok(m);
    },

    // ── Settings ──
    get_settings: () => ok(ctx.state().settings),
    update_settings: ({ patch = {} }) => {
      const cur = ctx.state().settings;
      const next = { ...cur, ...patch, notify: { ...cur.notify, ...(patch.notify ?? {}) } } as UserSettings;
      ctx.state().settings = next;
      return ok(next);
    },
    set_password: ({ password }) => {
      if (String(password ?? '').length < 8) return fail('weak_password');
      ctx.state().settings = { ...ctx.state().settings, has_password: true };
      return ok(true);
    },
    login_sessions: () => {
      const list: LoginSession[] = [
        { id: 's-1', device: 'This device', place: 'Mumbai, India', last_active: now(), current: true },
        { id: 's-2', device: 'iPad Air', place: 'Mumbai, India', last_active: seed.minutesAgo(60 * 20), current: false },
        { id: 's-3', device: 'Chrome on Windows', place: 'Pune, India', last_active: seed.minutesAgo(60 * 24 * 6), current: false },
      ];
      return ok(list);
    },
    activity_summary: () => {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const minutes = [22, 35, 18, 41, 64, 88, 47];
      const today = (new Date().getDay() + 6) % 7;
      const order = days.map((_, i) => (today + 1 + i) % 7);
      const a: ActivitySummary = {
        minutes: order.map((i) => ({ day: days[i], value: minutes[i] })),
        checkins: ctx.state().checkins.filter((c) => c.user_id === seed.ME).length,
        vlogs_watched: 37,
        comments: 12 + Object.values(ctx.state().vlogComments).flat().length,
        requests_sent: 9,
      };
      return ok(a);
    },
  };
}


// ─────────────────────────────────────────────────────────────
// Check-in verification (stands in for the claim-badge Edge Function)
// ─────────────────────────────────────────────────────────────
const CHECKIN_RADIUS_M = 3;

export function verifyCheckIn(ctx: DemoContext, body: Row): Result {
  const venue = cat.ALL_VENUES.find((v) => v.id === body.venue_id);
  if (!venue) return fail('invalid_claim');

  const withinRadius = typeof body.distance_m === 'number' && body.distance_m <= CHECKIN_RADIUS_M;
  const codeMatch = String(body.venue_code ?? '').trim().toUpperCase() === venue.checkin_code;
  const livePhoto = !!body.proof_path;

  if (body.is_mocked) return ok({ status: 'rejected', reason: 'mocked_location' });
  if (!withinRadius) return ok({ status: 'rejected', reason: 'too_far' });
  if (!livePhoto) return ok({ status: 'rejected', reason: 'invalid_claim' });

  const category =
    venue.kind === 'restaurant' ? 'dining' : venue.kind === 'outdoor' ? 'outdoor' : venue.kind === 'celebration' ? 'party' : 'club';
  const badge = {
    id: newId('badge'),
    name: venue.name,
    subtitle: `Visited · ${venue.area}`,
    icon_key: category === 'dining' ? 'dining' : category === 'outdoor' ? 'sports' : 'drink',
    tier: 'visited',
    status: codeMatch ? 'verified' : 'pending',
  };

  // Verification photo becomes part of the automatic highlights
  ctx.state().checkins.unshift({
    id: newId('ci'),
    user_id: seed.ME,
    venue_name: venue.name,
    category,
    image: ctx.resolveFile(body.proof_path),
    created_at: now(),
  });
  ctx.addBadge(badge);

  return ok({ status: codeMatch ? 'verified' : 'pending', badge, highlight: HIGHLIGHT_META[category]?.title ?? 'Places' });
}
