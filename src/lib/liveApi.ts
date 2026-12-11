import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { env } from './env';

/**
 * The live-data API (server/api.js): events, artists, movies, places, meme templates. Keys stay on the server.
 * During development it's served by the Expo dev server; set EXPO_PUBLIC_API_URL once it's hosted elsewhere.
 */
const hostUri = Constants.expoConfig?.hostUri;
const origin = env.apiUrl || (Platform.OS === 'web' ? '' : hostUri ? `http://${hostUri}` : null);
/** Where Circle's API lives, or null when there isn't one (then Edge Functions are called on Supabase). */
export const liveOrigin = origin;

export class NotConfigured extends Error {
  constructor(path: string) {
    super(`not_configured: ${path}`);
  }
}

/** GET /api/<path>. Resolves to null when that source has no key yet (503 not_configured). */
export async function liveGet<T>(path: string): Promise<T | null> {
  if (origin === null) return null;
  // Give up after 20s instead of hanging (e.g. the server waking up); the query retries and the
  // screen shows its error state with a retry button rather than loading forever.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20_000);
  let res: Response;
  try {
    res = await fetch(`${origin}/api/${path}`, { signal: abort.signal });
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 503) return null;
  if (!res.ok) throw new Error(`live_api_${res.status}`);
  return (await res.json()) as T;
}

/** Same, but a missing key is an error (detail screens). */
export async function liveGetOrThrow<T>(path: string): Promise<T> {
  const v = await liveGet<T>(path);
  if (v === null) throw new NotConfigured(path);
  return v;
}

export const qs = (params: Record<string, string | number | null | undefined>) =>
  Object.entries(params)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
