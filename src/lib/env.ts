/**
 * Public runtime config. Only EXPO_PUBLIC_* values are bundled into the app —
 * never put the secret key or other secrets here.
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  /** Optional: Google Maps Platform key for static map previews. Restrict it to your app. */
  googleMapsKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '',
  /** Where shared links point (invites). Falls back to the current site on web. */
  appUrl: process.env.EXPO_PUBLIC_APP_URL ?? '',
  /** Live-data API (server/api.js). Empty = the Expo dev server that serves the app. */
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, ''),
} as const;
