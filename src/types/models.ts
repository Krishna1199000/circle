/**
 * Shapes returned by Supabase tables and RPCs.
 * Regenerate full DB types any time with: npx supabase gen types typescript --linked > src/types/database.ts
 */
import type { BadgeData } from '@/ui/Badge';

export interface OwnProfile {
  id: string;
  first_name: string | null;
  full_name: string | null;
  dob: string | null;
  gender: 'woman' | 'man' | 'nonbinary' | null;
  interested_in: string[];
  city: string | null;
  bio: string | null;
  ghost_mode: boolean;
  show_at_venues: boolean;
  username: string | null;
  instagram_handle: string | null;
  onboarding_completed: boolean;
  plan: 'free' | 'black';
}

export type QuestionType = 'text' | 'date' | 'single' | 'multi' | 'slider' | 'photos';

export interface QuestionOption {
  value: string;
  label: string;
}

export interface QuestionMeta {
  profile_field?: string;
  placeholder?: string;
  prefix?: string;
  optional?: boolean;
  /** Must be unique across Circle (usernames) */
  unique?: boolean;
  skip_label?: string;
  max_length?: number;
  autocapitalize?: 'none' | 'words' | 'sentences';
  min?: number;
  max?: number;
  min_label?: string;
  max_label?: string;
  labels?: string[];
  exclusive?: string[];
  reply?: string;
  min_count?: number;
  max_count?: number;
  min_age?: number;
}

export interface OnboardingQuestion {
  id: string;
  key: string;
  prompts: string[];
  type: QuestionType;
  options: QuestionOption[];
  meta: QuestionMeta;
  position: number;
}

export type AnswerValue = string | number | string[];

export interface ProfilePhoto {
  id: string;
  storage_path: string;
  position: number;
}

/** What the viewer is allowed to know about a pending request (declines are never revealed). */
export type RequestState = 'sent' | 'received' | null;

export interface NearbyPerson {
  user_id: string;
  initial: string;
  age: number | null;
  badges: BadgeData[];
  compatibility: number;
  distance_band: string;
  active_now: boolean;
  request_state: RequestState;
  photo_path?: string | null;
}

export interface CurrentVenue {
  venue_id: string;
  name: string;
  category: string;
  people_here: number;
}

export interface VenuePerson {
  user_id: string;
  first_name: string;
  age: number | null;
  badges: BadgeData[];
  compatibility: number;
  connected: boolean;
  request_state: RequestState;
  photo_path?: string | null;
}

export interface LimitedUserView {
  view: 'limited';
  id: string;
  display_name: string;
  is_initial: boolean;
  age: number | null;
  badges: BadgeData[];
  compatibility: number;
  distance_band: string | null;
  request_state: RequestState;
  incoming_request_id: string | null;
  at_same_venue: boolean;
  /** Profile photos are visible before a connection; name, Instagram and chat still wait */
  photos: string[];
}

export interface FullUserView {
  view: 'full';
  id: string;
  first_name: string;
  full_name: string | null;
  username: string | null;
  age: number | null;
  city: string | null;
  bio: string | null;
  instagram_handle: string | null;
  photos: string[];
  badges: BadgeData[];
  is_self: boolean;
  connected: boolean;
}

/** The account was deleted: nothing about them is left to show */
export interface DeletedUserView {
  view: 'deleted';
  id: string;
}

export type UserView = LimitedUserView | FullUserView | DeletedUserView;

export interface IncomingRequest {
  id: string;
  from_user: string;
  display_name: string;
  is_initial: boolean;
  age: number | null;
  badges: BadgeData[];
  compatibility: number;
  note: string | null;
  created_at: string;
  photo_path?: string | null;
}

export interface CirclePerson {
  user_id: string;
  first_name: string;
  full_name: string | null;
  photo_path: string | null;
  connected_at: string;
}

export interface ConversationSummary {
  conversation_id: string;
  user_id: string;
  first_name: string;
  photo_path: string | null;
  last_body: string | null;
  last_type: 'text' | 'image' | 'share' | 'deleted' | null;
  last_sender: string | null;
  last_at: string;
  unread: number;
  /** They deleted their account: the chat stays readable, shown from "Circle user" */
  deleted?: boolean;
}

export const REACTIONS = ['❤️', '😂', '😮', '🔥', '👏'] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  type: 'text' | 'image' | 'share' | 'deleted';
  body: string | null;
  media_path: string | null;
  created_at: string;
  read_at: string | null;
  edited_at?: string | null;
  deleted_at?: string | null;
  message_reactions?: { user_id: string; emoji: Reaction }[];
  /** On this phone only, while a message you sent is on its way (or didn't make it) */
  status?: 'sending' | 'failed';
  /** On this phone only: the photo you're sending, shown before (and after) it uploads */
  local_uri?: string;
}

// ── Posts & reels ──

export interface PostMedia {
  path: string;
  poster_path: string | null;
  media_type: 'photo' | 'video';
  width: number | null;
  height: number | null;
  duration_s: number | null;
}

export interface Post {
  id: string;
  user_id: string;
  first_name: string;
  avatar_path: string | null;
  type: 'photo' | 'reel';
  caption: string | null;
  created_at: string;
  venue_name: string | null;
  media: PostMedia[];
  like_count: number;
  liked: boolean;
  comment_count: number;
  is_mine: boolean;
}

export interface PostComment {
  id: string;
  user_id: string;
  display_name: string;
  is_initial: boolean;
  body: string;
  created_at: string;
}

// ── Snaps & stories ──

export interface SnapInboxItem {
  snap_id: string;
  sender_id: string;
  first_name: string;
  photo_path: string | null;
  media_type: 'photo' | 'video';
  created_at: string;
}

export interface StoryItem {
  id: string;
  media_key: string;
  media_type: 'photo' | 'video';
  created_at: string;
  /** Colour filter it was shared with (see snaps/filters.ts) */
  filter?: string | null;
  /** How many people have seen it: only present on your own stories */
  views?: number | null;
}

export interface StoryGroup {
  user_id: string;
  first_name: string;
  photo_path: string | null;
  is_self: boolean;
  all_viewed: boolean;
  stories: StoryItem[];
}

// ── Badges ──

export interface ClaimablePlace {
  venue_id: string;
  name: string;
  category: string;
  last_seen: string;
  event_id: string | null;
  event_name: string | null;
}
