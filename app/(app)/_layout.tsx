import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { canvasLayout, color } from '@/ui';
import { useOwnProfile, useSession } from '@/features/auth/session';
import { useLocationSync } from '@/features/location/useLocationSync';
import { useRealtimeInbox } from '@/features/circle/api';
import { usePushNotifications } from '@/features/notifications/usePushNotifications';
import { useLiveNotifications } from '@/features/notifications/api';
import { InAppBanner } from '@/features/notifications/InAppBanner';
import { useRememberAccount } from '@/features/auth/useRememberAccount';

export default function AppLayout() {
  const { session, ready } = useSession();
  const profile = useOwnProfile();
  const active = !!session && !!profile.data?.onboarding_completed;
  // Reduce Motion: pushes and rising modals become cross-fades (no sliding across the screen)
  const reduced = useReducedMotion();
  const rise = reduced ? 'fade' : 'slide_from_bottom';

  useLocationSync(active);
  useRealtimeInbox();
  usePushNotifications(active);
  useLiveNotifications();
  useRememberAccount(active);

  if (ready && !session) return <Redirect href="/welcome" />;
  if (profile.data && !profile.data.onboarding_completed) return <Redirect href="/onboarding" />;

  return (
    <>
    <Stack
      screenLayout={canvasLayout}
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.base }, animation: reduced ? 'fade' : 'default' }}
    >
      <Stack.Screen name="camera" options={{ presentation: 'fullScreenModal', animation: rise }} />
      <Stack.Screen name="checkin" options={{ presentation: 'fullScreenModal' }} />
      <Stack.Screen name="vlogs/upload" options={{ presentation: 'modal' }} />
      <Stack.Screen name="vlogs/go-live" options={{ presentation: 'fullScreenModal', animation: rise }} />
      <Stack.Screen name="vlogs/live/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="highlight/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="games/play" options={{ gestureEnabled: false }} />
      <Stack.Screen name="host/party" options={{ presentation: 'modal' }} />
      <Stack.Screen name="host/club" options={{ presentation: 'modal' }} />
      <Stack.Screen name="view-snap/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="story/[userId]" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="memes/create" options={{ presentation: 'modal' }} />
      <Stack.Screen name="feed/view" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <Stack.Screen name="feed/memes" options={{ animation: rise }} />
      <Stack.Screen name="club-admin/door" options={{ presentation: 'fullScreenModal', animation: rise }} />
      <Stack.Screen name="club-admin/layout/[id]" options={{ gestureEnabled: false }} />
    </Stack>
    <InAppBanner />
    </>
  );
}
