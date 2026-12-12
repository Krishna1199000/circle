/**
 * Explore: clubs, concerts, dining, games, outdoor, house parties, hosting, celebrations
 * (the "one-stop" going-out section — District / BookMyShow-style).
 */
import type { BadgeData } from '@/ui/Badge';
import type { EntryPrices } from './plusone';

export type ExploreCategory =
  | 'clubs'
  | 'concerts'
  | 'dining'
  | 'games'
  | 'outdoor'
  | 'parties'
  | 'host'
  | 'celebrations';

/** A small face in a crowd. Photos only for people already in your Circle (§2). */
export interface Face {
  id: string;
  name: string;
  photo: string | null;
}

export interface Crowd {
  going: number;
  circle_going: number;
  faces: Face[];
  women_pct: number;
  age_bands: { label: string; pct: number }[];
}

export interface Verdict {
  /** 0–10 */
  score: number;
  /** "Worth it" | "Good night" | "Skip tonight" */
  label: string;
  reasons: string[];
}

export interface Package {
  id: string;
  name: string;
  description: string;
  price: number;
  per: 'person' | 'table' | 'slot' | 'group' | 'ticket';
}

export type VenueKind = 'club' | 'restaurant' | 'outdoor' | 'celebration';

export interface Venue {
  id: string;
  kind: VenueKind;
  name: string;
  area: string;
  city: string;
  image: string;
  gallery: string[];
  /** null when your location isn't known */
  distance_km: number | null;
  /** 0 when the place has no ratings yet */
  rating: number;
  tags: string[];
  price_label: string;
  hours: string;
  open_now: boolean;
  about: string;
  /** "Flat 20% off when booked on Circle" */
  discount: string | null;
  discount_pct: number;
  verdict: Verdict | null;
  tonight: { title: string; artist: string; genre: string; starts: string } | null;
  crowd: Crowd | null;
  /** Music, energy etc. 0–1 */
  vibe: { label: string; value: number }[];
  packages: Package[];
  /** For dining / outdoor slot booking */
  slots: string[];
  sport: string | null;
  /** Host-a-night criteria for clubs */
  min_spend: number | null;
  /** Clubs: what couples, stags and ladies pay at the door */
  entry: EntryPrices | null;
  // ── Live places (Google) ──
  /** Google place id */
  place_id?: string;
  /** The `venues` row (check-ins, who's here) once it's in the database */
  venue_id?: string | null;
  address?: string;
  rating_count?: number;
  week_hours?: string[];
  maps_url?: string | null;
  website?: string | null;
  phone?: string | null;
  reservable?: boolean | null;
  reviews?: PlaceReview[];
  /** Near the top of Explore: popular, well rated, busy on Circle */
  trending?: boolean;
  genz?: boolean;
  /** Plans and check-ins on Circle in the last two weeks */
  circle_heat?: number;
  /** Dishes and drinks named most in reviews (venue page only) */
  loved?: LovedDish[];
  /** Known gigs at this place (venue page only) */
  upcoming?: VenueGig[];
  booking_url?: string | null;
  menu_url?: string | null;
  /** Photos of the printed menu (bars and restaurants; more load when the menu is opened) */
  menu_photos?: string[];
}

export interface LovedDish {
  name: string;
  mentions: number;
  drink: boolean;
}

export interface VenueGig {
  id: string;
  title: string;
  artist: string | null;
  genre: string | null;
  image: string;
  starts_at: string;
  /** When it's over, if known ("10 PM – 3 AM") */
  ends_at?: string | null;
  ticket_url: string | null;
}

export interface MenuItem {
  id?: string;
  section: string;
  name: string;
  price: number | null;
  note: string;
  signature: boolean;
}

export interface FriendFace {
  user_id: string;
  first_name: string;
  photo: string | null;
}

export interface VenueNight {
  id: string;
  title: string;
  lineup: string;
  image: string | null;
  starts_at: string;
  ends_at: string;
  from_price: number | null;
  going: number;
  friends: FriendFace[];
}

/** What a venue page adds from Circle itself: the owner's menu, club nights, who's going. */
export interface VenueExtras {
  venue_id: string | null;
  can_edit: boolean;
  menu: MenuItem[];
  nights: VenueNight[];
  going: { total: number; friends: FriendFace[]; days: { day: string; count: number }[] };
}

export interface PlaceReview {
  author: string;
  photo: string | null;
  rating: number | null;
  text: string;
  when: string;
}

// ── Movies (TMDB) ──
export interface Movie {
  id: string;
  title: string;
  poster: string;
  backdrop: string;
  /** 0–10, null until enough votes */
  rating: number | null;
  votes: number;
  release_date: string | null;
  language: string | null;
  genres: string[];
  overview: string;
}

export interface MovieDetail extends Movie {
  tagline: string | null;
  runtime_min: number | null;
  certification: string | null;
  cast: { name: string; character: string; photo: string | null }[];
  director: string | null;
  trailer_url: string | null;
  streaming: string[];
  watch_url: string | null;
  tickets_url: string;
}

// ── Top artists (Spotify: India and worldwide) ──
export type ArtistBoard = 'india' | 'global';

export interface Artist {
  id: string;
  name: string;
  /** Which chart this row is from */
  board?: ArtistBoard;
  /** Position on that chart (by Spotify monthly listeners) */
  rank: number;
  /** Spotify monthly listeners, worldwide (null on the Apple Music fallback) */
  monthly_listeners?: number | null;
  /** Monthly listeners since yesterday */
  movement?: 'up' | 'down' | 'same' | 'new' | null;
  spotify_url?: string | null;
  image: string;
  genre: string | null;
  top_song: string | null;
  /** Their songs on that chart's song list (India Top 200 / Global Top 50) */
  chart_songs: number;
  /** Their highest song's position */
  peak: number | null;
}

export interface ArtistDetail extends Artist {
  chart: { rank: number; title: string; artwork: string; url: string }[];
  top_tracks: { title: string; album: string | null; artwork: string | null; preview: string | null; duration_s: number | null; url: string | null }[];
  /** Upcoming shows we know about */
  shows: EventItem[];
}

export type EventKind = 'concert' | 'club_night' | 'workshop' | 'sport' | 'comedy';

export interface EventItem {
  id: string;
  /** "Mumbai", "Delhi NCR", "Goa": the city it's in (live events) */
  city_label?: string;
  kind: EventKind;
  title: string;
  artist: string | null;
  genre: string;
  image: string;
  venue_name: string;
  venue_id: string | null;
  area: string;
  city: string;
  starts_at: string;
  /** 0 when the price isn't known (live events) */
  price_from: number;
  /** ISO 4217; INR when absent */
  currency?: string;
  /** null when it's in another city */
  distance_km: number | null;
  selling_fast: boolean;
  crowd: Crowd;
  verdict: Verdict | null;
  tiers: Package[];
  about: string;
  /** Live events are bought on the ticketing site, not through Circle */
  ticket_url?: string;
  /** The artist's position on the top-artists chart, when they're on it */
  rank?: number | null;
}

export interface InvitePlace {
  name: string;
  address: string;
  lat: number;
  lng: number;
  /** false until you're going: the pin is the neighbourhood, not the door */
  exact: boolean;
}

export type LinkKind = 'spotify' | 'youtube' | 'instagram' | 'maps' | 'link';

export interface InviteLink {
  id: string;
  title: string;
  url: string;
  kind: LinkKind;
}

export type RsvpStatus = 'none' | 'requested' | 'going' | 'maybe' | 'not_going';

export interface HouseParty {
  id: string;
  title: string;
  host: Face & { username: string };
  /** Cover first; 1 to 6 photos */
  photos: string[];
  image: string;
  host_note: string;
  place: InvitePlace | null;
  links: InviteLink[];
  ends_at: string | null;
  maybe: number;
  /** Shared album, visible to guests who are going */
  album: string[];
  area: string;
  city: string;
  starts_at: string;
  capacity: number;
  going: number;
  vibe: string[];
  entry: number;
  byob: boolean;
  approval: boolean;
  about: string;
  faces: Face[];
  hosted_by_me: boolean;
  my_status: RsvpStatus;
  /** Hosts' own invites: a house party or a club night */
  kind?: 'house' | 'club';
}

export type BookingKind = 'club' | 'event' | 'dining' | 'outdoor' | 'celebration' | 'party' | 'host_club' | 'artist';

export interface Booking {
  id: string;
  kind: BookingKind;
  ref_id: string;
  title: string;
  subtitle: string;
  image: string;
  when: string;
  guests: number;
  package_name: string;
  total: number;
  discount: number;
  code: string;
  /** planned = saved to your plans (live places and events are booked on their own sites) */
  status: 'confirmed' | 'requested' | 'planned';
  created_at: string;
  /** Booked through Circle's club booking: opens the rotating-QR pass */
  club_booking?: string | null;
}

export interface ArtistTier {
  tier: number;
  name: string;
  examples: string;
  fee_from: number;
  note: string;
}

export interface FomoNotification {
  id: string;
  title: string;
  body: string;
  image: string | null;
  created_at: string;
  /** In-app route to open */
  href: string;
  read: boolean;
}

/** Everything on Explore, all live: events (Google Events), artists (charts), movies (TMDB), places (Google), parties (Circle). */
export interface ExploreHome {
  city: string;
  /** Today's events */
  tonight: EventItem[];
  concerts: EventItem[];
  /** Festivals and other big events */
  festivals: EventItem[];
  /** Events in other cities */
  elsewhere: EventItem[];
  /** Spotify top artists in India */
  artists: Artist[];
  /** Spotify top artists worldwide */
  global_artists: Artist[];
  movies: { now_playing: Movie[]; upcoming: Movie[] };
  clubs: Venue[];
  dining: Venue[];
  outdoor: Venue[];
  celebrations: Venue[];
  parties: HouseParty[];
  /** Which live sources answered (false = no key yet, or it failed) */
  sources: { events: boolean; movies: boolean; places: boolean; artists: boolean };
}

export interface SearchResults {
  clubs: Venue[];
  dining: Venue[];
  outdoor: Venue[];
  events: EventItem[];
  parties: HouseParty[];
  movies: Movie[];
  artists: Artist[];
}

// ── Games ──

export type GameId = 'tictactoe' | 'connect4' | 'dots' | 'reversi' | 'gomoku';

export interface GameInfo {
  id: GameId;
  name: string;
  tagline: string;
  players: string;
  minutes: string;
  online: number;
  playable: boolean;
}

/** Game matchmaking deliberately shows the opponent's photo (product decision, differs from §2). */
export interface Opponent {
  id: string;
  name: string;
  username: string;
  photo: string;
  age: number;
  city: string;
  badges: BadgeData[];
  games_won: number;
}

// ── Check-ins & highlights ──

export interface CheckInPlace {
  venue_id: string;
  name: string;
  area: string;
  category: string;
  /** metres from the venue's check-in point, as reported by the server */
  distance_m: number;
  /** How far from the point still counts as inside (the venue's size) */
  radius_m?: number;
  detected: boolean;
  event_name: string | null;
  /** The venue's check-in point (entrance / bar). Venue coordinates are public; people's never are. */
  point?: { lat: number; lng: number } | null;
}

export type CheckInResult =
  | { status: 'verified'; badge: BadgeData; highlight: string }
  | { status: 'pending'; badge: BadgeData; highlight: string }
  | { status: 'rejected'; reason: 'too_far' | 'mocked_location' | 'duplicate_photo' | 'invalid_claim' };

export interface HighlightItem {
  id: string;
  image: string;
  place: string;
  created_at: string;
}

export interface Highlight {
  id: string;
  title: string;
  icon: string;
  cover: string;
  items: HighlightItem[];
}
