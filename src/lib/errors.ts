/**
 * Maps server error codes (raised in the SQL functions) to copy in Circle's voice.
 */
const COPY: Record<string, string> = {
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
};

export function errorCode(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const message = 'message' in error && typeof error.message === 'string' ? error.message : '';
  const match = Object.keys(COPY).find((code) => message.includes(code));
  return match ?? null;
}

export function friendlyError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const code = errorCode(error);
  return code ? COPY[code] : fallback;
}
