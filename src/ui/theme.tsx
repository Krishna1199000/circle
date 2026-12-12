import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { getAccess, getTheme, setTheme, type ThemeName } from './tokens';

export type ThemeMode = 'system' | ThemeName;

const KEY = 'circle.theme';

const store = {
  get: async (): Promise<string | null> => {
    try {
      if (Platform.OS === 'web') return typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
      return await SecureStore.getItemAsync(KEY);
    } catch {
      return null;
    }
  },
  set: async (v: string) => {
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, v);
      } else await SecureStore.setItemAsync(KEY, v);
    } catch {
      // a lost preference just falls back to the system theme
    }
  },
};

interface ThemeValue {
  mode: ThemeMode;
  resolved: ThemeName;
  setMode: (m: ThemeMode) => void;
}

const Ctx = createContext<ThemeValue>({ mode: 'system', resolved: 'dark', setMode: () => undefined });

export const useTheme = () => useContext(Ctx);

/**
 * Light / dark / system. The palette is swapped in place and the tree below is remounted with the
 * new theme as its key, so every `themedStyles` sheet and inline `color.*` read picks it up.
 * `onSwitch` lets the host restore the current route after the remount.
 */
export function ThemeProvider({
  children,
  onReady,
}: {
  /** `skin` changes whenever the palette does (theme, Reduce Transparency, Increase Contrast): key the tree on it. */
  children: (theme: ThemeName, skin: string) => React.ReactNode;
  onReady?: () => void;
}) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode | null>(null);
  const opaque = useA11ySetting('ios', 'isReduceTransparencyEnabled', 'reduceTransparencyChanged');
  const contrastIos = useA11ySetting('ios', 'isDarkerSystemColorsEnabled', 'darkerSystemColorsChanged');
  const contrastAndroid = useA11ySetting('android', 'isHighTextContrastEnabled', 'highTextContrastChanged');
  const contrast = contrastIos || contrastAndroid;

  useEffect(() => {
    // Day (warm cream) is the default look until someone picks otherwise in Settings › Appearance
    store.get().then((v) => setModeState(v === 'light' || v === 'dark' || v === 'system' ? v : 'light'));
  }, []);

  const resolved: ThemeName = (mode ?? 'system') === 'system' ? (system === 'light' ? 'light' : 'dark') : (mode as ThemeName);
  // Swap before children render, so the very first frame is in the right theme
  const access = getAccess();
  if (getTheme() !== resolved || access.opaque !== opaque || access.contrast !== contrast) setTheme(resolved, { opaque, contrast });
  const skin = `${resolved}${opaque ? '-solid' : ''}${contrast ? '-contrast' : ''}`;

  useEffect(() => {
    if (mode) onReady?.();
  }, [mode, onReady]);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    store.set(m);
  }, []);

  const value = useMemo(() => ({ mode: mode ?? 'system', resolved, setMode }), [mode, resolved, setMode]);
  if (!mode) return null;
  return <Ctx.Provider value={value}>{children(resolved, skin)}</Ctx.Provider>;
}

type A11yQuery = 'isReduceTransparencyEnabled' | 'isDarkerSystemColorsEnabled' | 'isHighTextContrastEnabled';
type A11yEvent = 'reduceTransparencyChanged' | 'darkerSystemColorsChanged' | 'highTextContrastChanged';

/** One OS accessibility switch, live. False on platforms that don't have it. */
function useA11ySetting(platform: 'ios' | 'android', query: A11yQuery, event: A11yEvent) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS !== platform) return;
    let live = true;
    AccessibilityInfo[query]()
      .then((v) => live && setOn(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(event, (v: boolean) => setOn(v));
    return () => {
      live = false;
      sub.remove();
    };
  }, [platform, query, event]);
  return on;
}