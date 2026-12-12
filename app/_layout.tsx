import React, { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Stack, usePathname, useRouter, type ErrorBoundaryProps, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  Figtree_400Regular,
  Figtree_500Medium,
  Figtree_600SemiBold,
  Figtree_700Bold,
  Figtree_800ExtraBold,
  Figtree_900Black,
} from '@expo-google-fonts/figtree';
import { Anton_400Regular } from '@expo-google-fonts/anton';
import { Button, ConfirmHost, Text, ThemeProvider, ToastHost, color, screenPadding, space, themedStyles } from '@/ui';
import { queryClient } from '@/lib/queryClient';
import { startAuthListener } from '@/features/auth/session';

SplashScreen.preventAutoHideAsync();

/** Re-opens the route the user was on after a theme switch remounts the navigator. */
function useRestoreOnThemeChange(theme: string) {
  const path = usePathname();
  const router = useRouter();
  const last = useRef(path);
  const prevTheme = useRef(theme);
  useEffect(() => {
    if (prevTheme.current === theme) {
      last.current = path;
      return;
    }
    prevTheme.current = theme;
    const target = last.current;
    if (target && target !== '/') requestAnimationFrame(() => router.replace(target as Href));
  }, [theme, path, router]);
}

function Navigator({ skin }: { skin: string }) {
  useRestoreOnThemeChange(skin);
  return (
    <GestureHandlerRootView key={skin} style={styles.root}>
      <StatusBar style={color.statusBar} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.bg.base },
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="new-password" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        <Stack.Screen name="(app)" options={{ animation: 'fade' }} />
        <Stack.Screen name="invite/[id]" options={{ animation: 'fade' }} />
      </Stack>
      <ToastHost />
      <ConfirmHost />
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
    Figtree_900Black,
    Anton_400Regular,
  });

  useEffect(() => startAuthListener(), []);

  // If fonts fail to load, still start the app (system fonts) rather than hang on a blank screen
  const ready = fontsLoaded || !!fontError;
  const hide = useCallback(() => {
    SplashScreen.hideAsync();
  }, []);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      {/* Drives keyboard-avoiding views from the keyboard's real position, frame by frame */}
      <KeyboardProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider onReady={hide}>{(_theme, skin) => <Navigator skin={skin} />}</ThemeProvider>
        </QueryClientProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  );
}

/**
 * Last line of defence: if any screen throws while drawing, show this instead of a blank screen
 * or the app closing. "Try again" re-renders the screen; most errors are a one-off bad response.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    // Hook for crash reporting (e.g. Sentry) once it's added
    console.error('[circle] screen error', error);
  }, [error]);
  return (
    <View style={styles.crash}>
      <Text variant="h1">Something went wrong.</Text>
      <Text variant="body" tone="secondary">
        This screen hit a problem. Try again, and if it keeps happening, restart the app.
      </Text>
      <Button title="Try again" onPress={retry} />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  crash: {
    flex: 1,
    justifyContent: 'center',
    gap: space.lg,
    padding: screenPadding,
    backgroundColor: color.bg.base,
  },
}));
