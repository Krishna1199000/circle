import type { BadgeData } from '@/ui/Badge';

export type PlaceKind = 'club' | 'bar' | 'restaurant' | 'sports' | 'games' | 'house_party' | 'cafe';

/**
 * Someone with a verified check-in at a place. Before a connection only the first letter, age,
 * badges, vibe and photo are sent; the name arrives once you're in each other's circle.
 */
export interface ScenePerson {
  user_id: string;
  initial: string;
  first_name: string | null;
  photo: string | null;
  age: number | null;
  gender: 'woman' | 'man' | 'nonbinary';
  compatibility: number;
  badges: BadgeData[];
  here_min: number;
  connected: boolean;
  request_state: 'sent' | 'received' | null;
  incoming_request_id: string | null;
}

export interface ScenePlace {
  id: string;
  name: string;
  kind: PlaceKind;
  area: string;
  image: string;
  /** Venues are public places, so their distance is fine to show. People only ever get bands. */
  distance_m: number;
  vibe: string;
  open_until: string | null;
  here: number;
  women: number;
  men: number;
  squad_here: number;
  /** Which gender the list leads with for this viewer */
  first_gender: 'woman' | 'man' | null;
  people: ScenePerson[];
}

/** One of your circle, wherever they are tonight (distance doesn't matter here). */
export interface SquadMember {
  user_id: string;
  first_name: string;
  photo: string | null;
  place_id: string | null;
  place_name: string | null;
  kind: PlaceKind | null;
  area: string | null;
  image: string | null;
  distance_m: number | null;
  min: number | null;
  live: boolean;
  crowd: number | null;
}

interface RequestCard {
  user_id: string;
  initial: string;
  first_name: string | null;
  photo: string | null;
  age: number | null;
  badges: BadgeData[];
  compatibility: number;
  place_name: string | null;
}

export interface IncomingCard extends RequestCard {
  id: string;
  note: string | null;
  created_at: string;
}

export interface SentCard extends RequestCard {
  status: 'pending' | 'accepted';
  at: string;
  conversation_id: string | null;
}

export interface RequestsOverview {
  incoming: IncomingCard[];
  sent: SentCard[];
}
