/**
 * Memories: Circle's private record of where you've been. Check-in photos, snaps you sent and
 * photos taken with Circle's camera collect here on their own, grouped into trips and nights,
 * and each group becomes a mini vlog you can add to your Vlogs.
 */

export type MomentKind = 'checkin' | 'snap' | 'photo' | 'clip';

export interface Moment {
  id: string;
  kind: MomentKind;
  /** Photo, or the poster frame for a clip */
  image: string;
  video: string | null;
  duration_s: number | null;
  place: string;
  area: string | null;
  city: string;
  taken_at: string;
  /** Verified at the venue, with a badge */
  verified: boolean;
}

/** One shot in a mini vlog: a photo shown with slow camera motion, or a video clip. */
export interface MontageClip {
  id: string;
  type: 'photo' | 'video';
  uri: string;
  /** For video clips, the poster frame */
  poster?: string | null;
  duration_s: number;
  caption?: string | null;
}

export type MemoryKind = 'trip' | 'night' | 'day';

export interface Memory {
  id: string;
  kind: MemoryKind;
  title: string;
  /** "4 days · 6 places · 14 moments" */
  subtitle: string;
  city: string;
  cover: string;
  starts_at: string;
  ends_at: string;
  places: string[];
  moments: Moment[];
  clips: MontageClip[];
  /** Set once you've added it to your Vlogs */
  vlog_id: string | null;
}

export interface PlaceVisit {
  name: string;
  city: string;
  visits: number;
  last_at: string;
  cover: string;
  verified: boolean;
}

export interface MemoriesHome {
  memories: Memory[];
  moments: Moment[];
  places: PlaceVisit[];
  counts: { moments: number; places: number; cities: number };
}
