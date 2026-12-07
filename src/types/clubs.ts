/** Club bookings: nights, entry types, the floor map and passes (supabase/migrations/…20_club_booking.sql). */

export type EntryKind = 'stag' | 'couple' | 'ladies' | 'group' | 'guestlist';
export type TableKind = 'table' | 'booth' | 'vip' | 'bar';
export type ShapeKind = 'stage' | 'dj' | 'dancefloor' | 'bar' | 'entry' | 'wall' | 'lounge' | 'label';
export type TableState = 'open' | 'taken' | 'yours' | 'closed';
export type ClubRole = 'owner' | 'manager' | 'door' | 'admin';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The room itself: not bookable. */
export interface FloorShape extends Box {
  id: string;
  kind: ShapeKind;
  label: string;
}

export interface FloorLayout {
  width: number;
  height: number;
  background: string | null;
  shapes: FloorShape[];
  updated_at?: string;
}

export interface ClubTable extends Box {
  id: string;
  label: string;
  kind: TableKind;
  zone: string;
  seats_min: number;
  seats_max: number;
  min_spend: number;
  shape: 'rect' | 'round';
  rotation: number;
}

export interface NightTable extends ClubTable {
  state: TableState;
}

export interface ClubVenue {
  id: string;
  name: string;
  area: string;
  category?: string;
}

export interface ClubNight {
  id: string;
  venue_id: string;
  title: string;
  lineup: string;
  notes: string;
  image: string | null;
  starts_at: string;
  ends_at: string;
  deposit_pct: number;
  tables_open: boolean;
  status: 'draft' | 'live' | 'cancelled';
  from_price: number | null;
  entries_left: number;
  tables_left: number;
}

export interface NightEntry {
  id: string;
  kind: EntryKind;
  label: string;
  people: number;
  price: number;
  redeemable: boolean;
  valid_until: string | null;
  left: number;
}

export interface ClubHome {
  venue: ClubVenue;
  is_staff: boolean;
  can_edit: boolean;
  has_layout: boolean;
  nights: ClubNight[];
}

export interface NightDetail {
  night: ClubNight;
  venue: ClubVenue;
  entries: NightEntry[];
  layout: FloorLayout | null;
  tables: NightTable[];
}

export interface ClubBooking {
  id: string;
  kind: 'entry' | 'table';
  status: 'held' | 'confirmed' | 'cancelled' | 'expired';
  qty: number;
  guests: number;
  amount: number;
  deposit: number;
  pay_mode: 'at_venue' | 'online';
  hold_expires_at: string | null;
  admitted: number;
  admitted_at: string | null;
  note: string;
  created_at: string;
  confirmed_at: string | null;
  item:
    | { id: string; kind: EntryKind; label: string; people: number; price: number; redeemable: boolean }
    | { id: string; kind: TableKind; label: string; zone: string; seats_min: number; seats_max: number }
    | null;
  night: ClubNight | null;
  venue: ClubVenue | null;
  /** Only on your own confirmed pass: turned into the rotating QR. */
  secret: string | null;
  /** Door scans and the guest list. */
  guest?: { name: string | null; photo: string | null; age?: number | null };
}

// ── staff ────────────────────────────────────────────────────
export interface AdminVenue extends ClubVenue {
  role: ClubRole;
  has_layout: boolean;
  upcoming: number;
}

export interface AdminEntry {
  id: string;
  kind: EntryKind;
  label: string;
  people: number;
  price: number;
  redeemable: boolean;
  quota: number;
  valid_until: string | null;
  sold: number;
}

export interface AdminNight extends ClubNight {
  entries: AdminEntry[];
  booked: number;
  guests: number;
  admitted: number;
}

export interface ClubStaff {
  user_id: string;
  name: string | null;
  username: string | null;
  role: 'owner' | 'manager' | 'door';
}

export interface ClubAdminHome {
  venue: ClubVenue;
  can_edit: boolean;
  is_admin: boolean;
  layout: FloorLayout | null;
  tables: ClubTable[];
  nights: AdminNight[];
  staff: ClubStaff[];
}

/** What the editor saves; new tables have no id yet. */
export interface LayoutDraft {
  width: number;
  height: number;
  background: string | null;
  shapes: FloorShape[];
  tables: (Omit<ClubTable, 'id'> & { id?: string })[];
}

export interface NightDraft {
  id?: string;
  title: string;
  lineup: string;
  notes: string;
  image: string | null;
  starts_at: string;
  ends_at: string;
  deposit_pct: number;
  tables_open: boolean;
  status: 'draft' | 'live' | 'cancelled';
  entries: (Omit<AdminEntry, 'id' | 'sold'> & { id?: string })[];
}
