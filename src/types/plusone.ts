import type { BadgeData } from '@/ui/Badge';

/**
 * Plus One: most clubs let couples in free and charge (or turn away) stags. Someone heading to a
 * club posts that they need a +1; people it fits are notified and say "I'm in"; the poster picks one.
 * Picking is mutual consent, so it connects you (chat opens) and both get a couple pass.
 */

export type LookingFor = 'women' | 'men' | 'anyone';

/** What a club charges at the door. null stag = stags aren't let in. */
export interface EntryPrices {
  couple: number;
  stag: number | null;
  ladies: number;
  /** "Stag entry covers ₹2,000 in drinks" */
  note: string | null;
}

/** Someone you aren't connected to: first letter, age, badges, vibe. Never a photo. */
export interface PlusOnePerson {
  id: string;
  name: string;
  is_initial: boolean;
  age: number | null;
  badges: BadgeData[];
  vibe: number;
  photo: string | null;
}

export type PlusOneStatus = 'open' | 'matched' | 'expired' | 'cancelled';
export type MyPlusOneStatus = 'none' | 'volunteered' | 'matched' | 'passed';

export interface PlusOneRequest {
  id: string;
  venue: { id: string; name: string; area: string; image: string; entry: EntryPrices };
  starts_at: string;
  note: string;
  looking_for: LookingFor;
  host: PlusOnePerson;
  is_mine: boolean;
  status: PlusOneStatus;
  /** Your part in someone else's request */
  my_status: MyPlusOneStatus;
  volunteer_count: number;
  /** Only on your own request */
  volunteers: PlusOnePerson[];
  matched_with: PlusOnePerson | null;
  /** Booking id of the couple pass, once matched */
  pass_id: string | null;
  /** What going as a couple saves each of you (vs a stag entry), in rupees */
  saves: number;
  created_at: string;
}

export interface PlusOneBoard {
  mine: PlusOneRequest[];
  open: PlusOneRequest[];
  /** How many people nearby a new request would reach */
  reach: number;
}
