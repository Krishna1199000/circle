import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { supabase } from '@/lib/supabase';

// In the foreground, realtime toasts already cover new messages and requests
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function registerToken() {
  if (!Device.isDevice || Platform.OS === 'web') return;

  const existing = await Notifications.getPermissionsAsync();
  const status = existing.granted ? existing : await Notifications.requestPermissionsAsync();
  if (!status.granted) return;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Circle',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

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

/** Called on sign-out so this phone stops receiving the previous account's notifications. */
export async function unregisterPushToken() {
  if (!currentToken) return;
  await supabase.rpc('unregister_push_token', { push_token: currentToken });
  currentToken = null;
}

/** Registers this device for push and routes notification taps (data.url) into the app. */
export function usePushNotifications(enabled: boolean) {
  const router = useRouter();

  useEffect(() => {
    // Push needs a native build; on web the in-app banners cover it
    if (!enabled || Platform.OS === 'web') return;
    registerToken().catch(() => undefined);

    const open = (response: Notifications.NotificationResponse | null) => {
      const url = response?.notification.request.content.data?.url;
      if (typeof url === 'string') router.push(url as never);
    };

    Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [enabled, router]);
}
