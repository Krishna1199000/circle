import type { BadgeData } from '@/ui/Badge';
import type { HouseParty } from './explore';

/** Someone on a guest list, an attendee list or in a campus. First letter only until connected. */
export interface PersonCard {
  user_id: string;
  initial: string;
  first_name: string | null;
  photo: string | null;
  age: number | null;
  compatibility: number;
  badges: BadgeData[];
  connected: boolean;
}

// ── Invites you host ─────────────────────────────────────────
export type GuestStatus = 'requested' | 'going' | 'maybe' | 'invited' | 'declined';

export interface Guest extends PersonCard {
  status: GuestStatus;
  at: string;
  note: string | null;
}

export interface HostedInvite {
  party: HouseParty;
  kind: 'house' | 'club';
  counts: Record<GuestStatus, number>;
  guests: Guest[];
}

export interface InvitesHome {
  hosting: HostedInvite[];
  /** Parties other people invited you to */
  invited: HouseParty[];
}

// ── Icebreakers ──────────────────────────────────────────────
export interface ThisOrThat {
  id: string;
  a: string;
  b: string;
}

export interface Icebreakers {
  /** Things you both have: shared badges, the same spot tonight, the same scenes */
  common: string[];
  openers: string[];
  games: ThisOrThat[];
  /** Low-effort moves for when you don't know what to say */
  quick: string[];
}

// ── Memes ────────────────────────────────────────────────────
export interface MemeTemplate {
  id: string;
  name: string;
  image: string;
  /** Words that make this template a good match for an idea */
  tags: string[];
}

export interface Meme {
  id: string;
  image: string;
  top: string;
  bottom: string;
  template_id: string | null;
  author: { id: string; name: string; photo: string | null; is_me: boolean };
  laughs: number;
  laughed: boolean;
  shares: number;
  comment_count: number;
  saved: boolean;
  created_at: string;
  tag: string | null;
  /** Set on trending memes from the web: no Circle author, captions are part of the picture */
  external?: { title: string; source: string; link: string | null } | null;
  /** A video meme (Reels style): `image` is its poster. HLS has sound; the MP4 plays everywhere. */
  video?: { hls: string | null; mp4: string | null; width: number | null; height: number | null; duration: number | null } | null;
}

/** A comment on a meme. First letter only for people you're not connected to. */
export interface MemeComment {
  id: string;
  author: { id: string; name: string; photo: string | null; is_me: boolean };
  body: string;
  likes: number;
  liked: boolean;
  created_at: string;
}

export interface MemeDraft {
  template_id: string;
  image: string;
  top: string;
  bottom: string;
}

// ── Campus ───────────────────────────────────────────────────
export interface Campus {
  id: string;
  name: string;
  short: string;
  area: string;
  domain: string;
  image: string;
  on_circle: number;
}

export type GroupKind = 'official' | 'interest' | 'fest_squad' | 'class';

export interface CampusGroup {
  id: string;
  campus_id: string;
  name: string;
  kind: GroupKind;
  about: string;
  members: number;
  joined: boolean;
  last_message: string | null;
  last_at: string | null;
  image: string | null;
}

export interface GroupMessage {
  id: string;
  group_id: string;
  sender: { id: string; name: string; initial: string; photo: string | null; is_me: boolean };
  body: string;
  created_at: string;
}

export interface Fest {
  id: string;
  campus_id: string;
  campus: string;
  name: string;
  tagline: string;
  image: string;
  starts_at: string;
  ends_at: string;
  lineup: { name: string; slot: string }[];
  passes: { id: string; name: string; price: number; perks: string }[];
  going: number;
  squads: number;
  i_am_going: boolean;
  my_pass: string | null;
  faces: PersonCard[];
  pro_night: string | null;
}

export interface CampusHome {
  me: { campus: Campus | null; verified: boolean; email: string | null };
  campuses: Campus[];
  groups: CampusGroup[];
  fests: Fest[];
  people: PersonCard[];
}

// ── Circle Presents (events Circle hosts) ────────────────────
export type CircleEventStatus = 'open' | 'applied' | 'confirmed' | 'waitlist' | 'attended';

export interface CircleEvent {
  id: string;
  series: string;
  title: string;
  tagline: string;
  image: string;
  starts_at: string;
  area: string;
  /** Kept secret until you're confirmed */
  venue: string | null;
  price: number;
  capacity: number;
  applied: number;
  /** The guest list is balanced: roughly even, matched on vibe */
  ratio: { women: number; men: number };
  how: string[];
  dress: string | null;
  status: CircleEventStatus;
  pass_code: string | null;
  badge: string;
  /** After the night: pick who you clicked with; mutual picks connect */
  sparks_open: boolean;
  attendees: PersonCard[];
  my_sparks: string[];
}
