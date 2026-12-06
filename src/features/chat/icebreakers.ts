import type { ThisOrThat } from '@/types/social';

/** This-or-that questions. Sent into a chat as "tot:<id>"; the other person taps their pick. */
export const GAMES: ThisOrThat[] = [
  { id: 'tt-1', a: 'Rooftop bar', b: 'Sweaty club' },
  { id: 'tt-2', a: 'Coldplay', b: 'Arijit live' },
  { id: 'tt-3', a: '3 AM maggi', b: '3 AM biryani' },
  { id: 'tt-4', a: 'Goa', b: 'Manali' },
  { id: 'tt-5', a: 'Text back instantly', b: 'Leave on seen for vibes' },
  { id: 'tt-6', a: 'House party', b: 'Club night' },
  { id: 'tt-7', a: 'Early bird gym', b: 'Night owl gigs' },
];
