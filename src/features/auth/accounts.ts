import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system/legacy';
import { create } from 'zustand';

/**
 * Accounts signed in on this device, for the Netflix-style "Who's vibing?" picker after sign-out.
 *
 * - The list (id, email, name, username, photo) lives in SecureStore on phones and localStorage on
 *   the web. The photo is a copy on the phone, so it shows while signed out.
 * - The password is kept only on phones, encrypted by the OS keychain / keystore, and only when the
 *   person ticked "Remember me". On the web it's never stored: the browser's own password manager
 *   fills it instead.
 */
export interface SavedAccount {
  id: string;
  email: string;
  name: string | null;
  username: string | null;
  /** Local file (phone) or a long-lived URL (web) */
  photo: string | null;
  /** Which profile photo `photo` is a copy of, so it's only fetched again when that changes */
  photoKey?: string | null;
  savedAt: number;
}

const LIST_KEY = 'circle.accounts';
const pwKey = (id: string) => `circle.pw.${id.replace(/[^A-Za-z0-9._-]/g, '')}`;
const web = Platform.OS === 'web';

async function readRaw(key: string): Promise<string | null> {
  try {
    if (web) return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeRaw(key: string, value: string | null) {
  try {
    if (web) {
      if (typeof localStorage === 'undefined') return;
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      return;
    }
    if (value === null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, value);
  } catch {
    // Losing a saved account only means typing the email again
  }
}

async function load(): Promise<SavedAccount[]> {
  const raw = await readRaw(LIST_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw) as SavedAccount[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export const useSavedAccounts = create<{ list: SavedAccount[]; loaded: boolean; refresh: () => Promise<void> }>((set) => ({
  list: [],
  loaded: false,
  refresh: async () => set({ list: (await load()).sort((a, b) => b.savedAt - a.savedAt), loaded: true }),
}));

async function save(list: SavedAccount[]) {
  // At most 5, most recent first (like Netflix profiles)
  const trimmed = list.sort((a, b) => b.savedAt - a.savedAt).slice(0, 5);
  await writeRaw(LIST_KEY, JSON.stringify(trimmed));
  useSavedAccounts.setState({ list: trimmed, loaded: true });
}

/** Add or update an account on this device. */
export async function rememberAccount(a: Pick<SavedAccount, 'id' | 'email'> & Partial<SavedAccount>) {
  const list = await load();
  const prev = list.find((x) => x.id === a.id);
  const next: SavedAccount = {
    id: a.id,
    email: a.email,
    name: a.name ?? prev?.name ?? null,
    username: a.username ?? prev?.username ?? null,
    photo: a.photo ?? prev?.photo ?? null,
    photoKey: a.photoKey ?? prev?.photoKey ?? null,
    savedAt: Date.now(),
  };
  await save([next, ...list.filter((x) => x.id !== a.id)]);
}

/** Copy the profile photo onto the phone so the picker can show it while signed out. */
export async function keepPhoto(id: string, url: string): Promise<string> {
  if (web) return url;
  const file = `${FileSystem.documentDirectory ?? ''}account-${id}.jpg`;
  try {
    await FileSystem.downloadAsync(url, file);
    // Bust expo-image's cache when the photo changes
    return `${file}?v=${Date.now()}`;
  } catch {
    return url;
  }
}

export async function forgetAccount(id: string) {
  await writeRaw(pwKey(id), null);
  if (!web) await FileSystem.deleteAsync(`${FileSystem.documentDirectory ?? ''}account-${id}.jpg`, { idempotent: true }).catch(() => undefined);
  await save((await load()).filter((x) => x.id !== id));
}

/** Phones only; a no-op on the web. */
export async function savePassword(id: string, password: string | null) {
  if (web) return;
  await writeRaw(pwKey(id), password);
}

export async function savedPassword(id: string): Promise<string | null> {
  if (web) return null;
  return readRaw(pwKey(id));
}

export const canRememberPassword = !web;
