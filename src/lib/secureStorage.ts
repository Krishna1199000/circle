import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Session storage for Supabase auth, backed by the device keychain / keystore (claude.md §3).
 * SecureStore values are limited to ~2 KB and a Supabase session is larger, so values are
 * split across numbered keys.
 */
const CHUNK = 1800;
const countKey = (key: string) => `${key}.count`;
const partKey = (key: string, i: number) => `${key}.${i}`;

async function removeItem(key: string): Promise<void> {
  const count = Number((await SecureStore.getItemAsync(countKey(key))) ?? 0);
  await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(partKey(key, i))));
  await SecureStore.deleteItemAsync(countKey(key));
}

async function getItem(key: string): Promise<string | null> {
  const raw = await SecureStore.getItemAsync(countKey(key));
  if (!raw) return null;
  const parts = await Promise.all(
    Array.from({ length: Number(raw) }, (_, i) => SecureStore.getItemAsync(partKey(key, i))),
  );
  if (parts.some((p) => p === null)) return null;
  return parts.join('');
}

async function setItem(key: string, value: string): Promise<void> {
  await removeItem(key);
  const parts = Math.ceil(value.length / CHUNK);
  await Promise.all(
    Array.from({ length: parts }, (_, i) =>
      SecureStore.setItemAsync(partKey(key, i), value.slice(i * CHUNK, (i + 1) * CHUNK)),
    ),
  );
  await SecureStore.setItemAsync(countKey(key), String(parts));
}

// SecureStore isn't available on web (used only for quick previews); fall back to localStorage there.
const webStorage = {
  getItem: async (key: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(key)),
  setItem: async (key: string, value: string) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  },
};

export const secureSessionStorage = Platform.OS === 'web' ? webStorage : { getItem, setItem, removeItem };
