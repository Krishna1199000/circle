import { QueryClient, focusManager, onlineManager } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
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
