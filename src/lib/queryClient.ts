import { QueryClient, focusManager, onlineManager } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { AppState, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import Constants from 'expo-constants';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Kept long enough to be saved to the phone and shown instantly on the next open
      gcTime: 24 * 60 * 60_000,
      // Two retries with growing gaps (1s, 2s): rides out a busy moment on the server instead of
      // showing an error on the first hiccup, without hammering it when it's struggling
      retry: 2,
    },
  },
});

// Refetch on app foreground, like a browser tab regaining focus
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
}

onlineManager.setOnline(true);

/**
 * The last thing every screen showed, saved on the phone. On the next open the app draws it at once
 * (like Instagram) and refreshes in the background, instead of a blank screen while the server
 * wakes up. Cleared on sign-out (session.ts) so the next account never sees the previous one's data.
 */
const FILE = `${FileSystem.documentDirectory ?? ''}circle-query-cache.json`;
const storage =
  Platform.OS === 'web'
    ? {
        getItem: async (k: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(k)),
        setItem: async (k: string, v: string) => {
          try {
            localStorage.setItem(k, v);
          } catch {
            // storage full: the app still works, it just won't open instantly next time
          }
        },
        removeItem: async (k: string) => {
          if (typeof localStorage !== 'undefined') localStorage.removeItem(k);
        },
      }
    : {
        getItem: async () => {
          try {
            const info = await FileSystem.getInfoAsync(FILE);
            return info.exists ? await FileSystem.readAsStringAsync(FILE) : null;
          } catch {
            return null;
          }
        },
        setItem: async (_k: string, v: string) => {
          await FileSystem.writeAsStringAsync(FILE, v).catch(() => undefined);
        },
        removeItem: async () => {
          await FileSystem.deleteAsync(FILE, { idempotent: true }).catch(() => undefined);
        },
      };

const persister = createAsyncStoragePersister({ storage, key: 'circle.queries', throttleTime: 2000 });

// Only data worth drawing on open: never live media links that expire, chat drafts or one-off lookups
const SKIP = new Set(['snaps', 'snap', 'story-media', 'search', 'upload']);

export const [unsubscribePersist, restored] = persistQueryClient({
  queryClient,
  persister,
  maxAge: 24 * 60 * 60_000,
  // A new app version may change data shapes: start fresh rather than draw old shapes
  buster: String(Constants.expoConfig?.version ?? '1'),
  dehydrateOptions: {
    shouldDehydrateQuery: (q) => q.state.status === 'success' && !SKIP.has(String(q.queryKey[0])),
  },
});

/** Sign-out: forget everything, in memory and on the phone. */
export async function clearQueryCache() {
  queryClient.clear();
  await persister.removeClient();
}
