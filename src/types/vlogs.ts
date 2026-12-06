/** Vlogs: mini YouTube / Kick-style long-form clips and live streams. */
import type { MontageClip } from './memories';

/**
 * Until you're connected you see a creator's first letter only (no photo, name or username),
 * the same rule as everywhere else in Circle.
 */
export interface Creator {
  id: string;
  name: string;
  username: string | null;
  photo: string | null;
  connected: boolean;
  verified: boolean;
  followers: number;
}

export type VlogCategory = 'Nightlife' | 'Concerts' | 'Food' | 'Travel' | 'House parties' | 'Sports';

export interface Vlog {
  id: string;
  title: string;
  description: string;
  creator: Creator;
  thumbnail: string;
  video: string;
  duration_s: number;
  views: number;
  likes: number;
  liked: boolean;
  comment_count: number;
  created_at: string;
  category: VlogCategory;
  /** Vlogs promote events and venues (client brief) */
  tagged: { kind: 'event' | 'venue'; id: string; title: string } | null;
  sponsored: boolean;
  is_mine: boolean;
  /** Made from photos and clips: played as a montage instead of `video` */
  montage: MontageClip[] | null;
}

export interface LiveStream {
  id: string;
  title: string;
  creator: Creator;
  thumbnail: string;
  video: string;
  viewers: number;
  category: VlogCategory;
  started_at: string;
  tagged: { kind: 'event' | 'venue'; id: string; title: string } | null;
}

export interface VlogComment {
  id: string;
  /** First letter only unless you're connected */
  name: string;
  is_initial: boolean;
  photo: string | null;
  body: string;
  created_at: string;
}

export interface LiveChatMessage {
  id: string;
  name: string;
  body: string;
  mine?: boolean;
  /** Sent by the person streaming */
  host?: boolean;
}
