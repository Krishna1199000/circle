import type { InviteLink } from './explore';

/** Circle Stage: artists build a bookable profile; anyone can book them for a party or a night. */

export type ArtistKind = 'DJ' | 'Singer' | 'Band' | 'Musician' | 'Comedian' | 'Photographer' | 'Mixologist' | 'Host';

export const ARTIST_KINDS: ArtistKind[] = ['DJ', 'Singer', 'Band', 'Musician', 'Comedian', 'Photographer', 'Mixologist', 'Host'];

export interface ArtistPackage {
  id: string;
  name: string;
  /** "2 hours" */
  duration: string;
  price: number;
  description: string;
}

export interface ArtistReview {
  id: string;
  name: string;
  rating: number;
  body: string;
  created_at: string;
}

export type ArtistStatus = 'live' | 'review';

export interface Artist {
  id: string;
  user_id: string;
  stage_name: string;
  kind: ArtistKind;
  tags: string[];
  city: string;
  bio: string;
  /** Cover first; 1 to 8 */
  photos: string[];
  links: InviteLink[];
  packages: ArtistPackage[];
  price_from: number;
  rating: number;
  reviews_count: number;
  bookings_count: number;
  verified: boolean;
  status: ArtistStatus;
  travels: boolean;
  equipment: boolean;
  /** Days of the week they take bookings (0 = Sunday) */
  available_days: number[];
  /** Specific dates already booked (YYYY-MM-DD) */
  booked_dates: string[];
  reviews: ArtistReview[];
  is_mine: boolean;
}

export type ArtistEventType = 'House party' | 'Club night' | 'Birthday' | 'Wedding' | 'Corporate' | 'Other';
export const EVENT_TYPES: ArtistEventType[] = ['House party', 'Club night', 'Birthday', 'Wedding', 'Corporate', 'Other'];

export type ArtistBookingStatus = 'requested' | 'confirmed' | 'declined';

export interface ArtistBooking {
  id: string;
  artist: { id: string; stage_name: string; kind: ArtistKind; cover: string };
  package: ArtistPackage;
  date: string;
  event_type: ArtistEventType;
  place: string;
  guests: number;
  notes: string;
  status: ArtistBookingStatus;
  /** Package price + Circle's fee */
  total: number;
  fee: number;
  /** For the artist's inbox: who asked (first letter until connected) */
  client: { id: string; name: string; is_initial: boolean };
  created_at: string;
}

/** The artist's own view of Circle Stage */
export interface StageDashboard {
  artist: Artist | null;
  requests: ArtistBooking[];
  upcoming: ArtistBooking[];
  earnings_month: number;
  profile_views_week: number;
}

export interface ArtistInput {
  stage_name: string;
  kind: ArtistKind;
  tags: string[];
  city: string;
  bio: string;
  /** Local URIs or existing URLs, cover first */
  photos: string[];
  links: { title: string; url: string }[];
  packages: Omit<ArtistPackage, 'id'>[];
  travels: boolean;
  equipment: boolean;
  available_days: number[];
}
