/**
 * Held in memory only, between "Create account" and the emailed code being confirmed, so the
 * password can be remembered on this phone once the account really exists. Never persisted.
 */
export const pending: { password: string | null } = { password: null };
