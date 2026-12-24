/**
 * Maps server error codes (raised in the SQL functions) to copy in Circle's voice.
 */
const COPY: Record<string, string> = {
  // Club bookings (longer codes first: matching is by substring)
  user_not_found: 'No one on Circle has that username.',
  too_many_holds: 'You already have three bookings on hold. Finish or let one go first.',
  too_many_entries: 'A night can have at most 12 entry types.',
  table_taken: 'Someone just took that table. Pick another one?',
  sold_out: "That's sold out now.",
  hold_expired: 'Your 10 minutes ran out, so it was released. Try again?',
  entry_closed: "That entry isn't available any more tonight.",
  tables_closed: "Tables aren't open for booking tonight.",
  night_over: 'This night has already ended.',
  too_late: "The night has started (or you're already in), so it can't be cancelled now.",
  pass_expired: "That code has expired. It may be a screenshot. Ask them to open the pass in the app.",
  not_a_pass: "That isn't a Circle pass.",
  wrong_night: "This pass is for a different night.",
  not_confirmed: "This booking isn't confirmed.",
  too_many: "That's more people than the booking covers.",
  invalid_guests: "That's not the right number of people for this table.",
  duplicate_label: 'Two tables have the same label. Give each one its own.',
  invalid_layout: 'The floor map has too many items to save.',
  not_your_club: "You don't manage this club.",
  not_allowed: 'Only the owner can change who works here.',
  under_18: 'Circle is only for people 18 and over.',
  rate_limited: "You've sent a lot of requests today. Try again a little later.",
  note_too_long: 'Keep the note under 140 characters.',
  not_found: "That person isn't available right now.",
  not_at_venue: "You'll see who's here once you've checked in.",
  request_closed: 'That request has already closed.',
  invalid_handle: "That doesn't look like an Instagram username.",
  photos_required: 'Add at least two photos to continue.',
  onboarding_incomplete: 'A few answers are missing. Let\'s finish those first.',
  invalid_answer: "That answer didn't quite work. Try again?",
  not_authenticated: 'Your session ended. Please sign in again.',
  account_deleted: "This account isn't on Circle anymore.",
};

export function errorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const message = 'message' in error && typeof error.message === 'string' ? error.message : '';
  const match = Object.keys(COPY).find((code) => message.includes(code));
  return match ?? null;
}

export function friendlyError(error: unknown, fallback = "That didn't go through. Check your connection and try again."): string {
  const code = errorCode(error);
  return code ? COPY[code] : fallback;
}
