import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { disableWebPush, onWebNotificationOpen, refreshWebPush } from './webPush';

// In the foreground, the in-app banners (Realtime) already show new messages, requests and
// alerts, so the system banner would only double them up; it still lands in the tray.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Android channel the server sends to (push function: channelId 'circle'). High = heads-up banner. */
const CHANNEL = 'circle';

async function registerToken() {
  if (!Device.isDevice || Platform.OS === 'web') return;

  if (Platform.OS === 'android') {
    // Before asking: on Android 13+ the permission prompt only appears once a channel exists
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Messages and activity',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 120, 180],
      enableVibrate: true,
      showBadge: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  const status = existing.granted ? existing : await Notifications.requestPermissionsAsync();
  if (!status.granted) return;

  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) {
    console.warn('Push disabled: run `eas init` so app.json has extra.eas.projectId.');
    return;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await supabase.rpc('register_push_token', { push_token: token, device_platform: Platform.OS });
  currentToken = token;
}

let currentToken: string | null = null;
/** Notifications already acted on, so a remount doesn't open the same screen again */
const handled = new Set<string>();

/** Called on sign-out so this phone stops receiving the previous account's notifications. */
export async function unregisterPushToken() {
  await disableWebPush().catch(() => undefined);
  if (!currentToken) return;
  await supabase.rpc('unregister_push_token', { push_token: currentToken });
  currentToken = null;
}

/** Registers this device for push and routes notification taps (data.url) into the app. */
export function usePushNotifications(enabled: boolean) {
  const router = useRouter();

  useEffect(() => {
    if (!enabled) return;

    if (Platform.OS === 'web') {
      refreshWebPush().catch(() => undefined);
      return onWebNotificationOpen((path) => router.push(path as never));
    }

    registerToken().catch(() => undefined);

    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const id = response.notification.request.identifier;
      if (handled.has(id)) return;
      handled.add(id);
      const url = response.notification.request.content.data?.url;
      if (typeof url === 'string' && url.startsWith('/')) router.push(url as never);
      Notifications.clearLastNotificationResponseAsync?.().catch(() => undefined);
    };

    Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener(open);

    // Opening Circle clears the app icon's count
    const clearBadge = () => Notifications.setBadgeCountAsync(0).catch(() => undefined);
    clearBadge();
    const state = AppState.addEventListener('change', (s) => s === 'active' && clearBadge());

    return () => {
      sub.remove();
      state.remove();
    };
  }, [enabled, router]);
}
