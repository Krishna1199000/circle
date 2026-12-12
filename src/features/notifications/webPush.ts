import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';

/**
 * Web push for the web app. The service worker (public/sw.js) shows notifications and opens
 * Circle on tap. On iPhone this only works once Circle is added to the Home Screen (iOS 16.4+),
 * and the browser only asks for permission after a tap, so it's switched on from a button.
 */
const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';

type WebPushState = 'unsupported' | 'needs-home-screen' | 'blocked' | 'off' | 'on';

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

function isIos() {
  return isWeb && /iPhone|iPad|iPod/.test(navigator.userAgent);
}

function isInstalled() {
  if (!isWeb) return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function keyBytes(b64url: string) {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const raw = atob((b64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export function webPushSupported() {
  return isWeb && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!VAPID_PUBLIC_KEY;
}

export async function webPushState(): Promise<WebPushState> {
  if (!isWeb) return 'unsupported';
  if (isIos() && !isInstalled()) return 'needs-home-screen';
  if (!webPushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted') return 'off';
  const reg = await navigator.serviceWorker.getRegistration('/');
  return (await reg?.pushManager.getSubscription()) ? 'on' : 'off';
}

let current: string | null = null;

async function save(sub: PushSubscription) {
  const token = JSON.stringify(sub.toJSON());
  current = token;
  await supabase.rpc('register_push_token', { push_token: token, device_platform: 'web' });
}

/** Asks for permission (must run from a tap) and subscribes this browser. */
export async function enableWebPush(): Promise<WebPushState> {
  if (!webPushSupported()) return webPushState();
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  await save(sub);
  return 'on';
}

/** Already allowed earlier: renew the subscription quietly when the app opens. */
export async function refreshWebPush() {
  if (!webPushSupported() || Notification.permission !== 'granted') return;
  const reg = await registration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) await save(sub);
}

/** On sign-out, so this browser stops getting the last account's notifications. */
export async function disableWebPush() {
  if (!isWeb || !current) return;
  await supabase.rpc('unregister_push_token', { push_token: current }).then(
    () => undefined,
    () => undefined,
  );
  current = null;
}

/** A notification tapped while Circle is already open in a tab: go to that screen. */
export function onWebNotificationOpen(open: (path: string) => void) {
  if (!isWeb || !('serviceWorker' in navigator)) return () => undefined;
  const handler = (e: MessageEvent) => {
    const data = e.data as { type?: string; url?: string } | undefined;
    if (data?.type !== 'circle:open' || !data.url) return;
    const u = new URL(data.url);
    open(u.pathname + u.search);
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => navigator.serviceWorker.removeEventListener('message', handler);
}
