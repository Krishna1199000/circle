/**
 * Circle design tokens. Every screen reads from here — no inline hex or magic numbers.
 *
 * Gen Z, clean and confident: an ink-or-paper canvas, one acid-lime signature colour for the things
 * that matter (primary actions, "you're in", live states), and a small set of sticker colours that
 * tag kinds of places. Two themes (night / day) share one shape; `color` always holds the active one.
 */
import { StyleSheet } from 'react-native';

export type ThemeName = 'dark' | 'light';

type Fade = [string, string];

const dark = {
  bg: {
    base: '#0D0D12',
    raised: '#17171F',
    elevated: '#202029',
  },
  line: {
    subtle: '#272731',
    strong: '#383846',
    onPhoto: 'rgba(255, 255, 255, 0.28)',
  },
  text: {
    primary: '#F7F6FB',
    secondary: '#ABAABB',
    tertiary: '#6F6E82',
    inverse: '#0D0D12',
  },
  /** Acid lime: the signature. Fill with `on` text; use `text` for lime words/icons on the canvas. */
  accent: {
    primary: '#D4FF3D',
    on: '#0D0D12',
    text: '#D4FF3D',
    dim: '#A9CC2E',
    soft: 'rgba(212, 255, 61, 0.14)',
    line: 'rgba(212, 255, 61, 0.55)',
  },
  /** Sticker colours: kinds of places and moods. Tag backgrounds use the matching `soft`. */
  sticker: {
    pink: '#FF6FAE',
    sky: '#5CB9FF',
    lilac: '#A98BFF',
    orange: '#FF9A4D',
    mint: '#3DDC97',
    pinkSoft: 'rgba(255, 111, 174, 0.16)',
    skySoft: 'rgba(92, 185, 255, 0.16)',
    lilacSoft: 'rgba(169, 139, 255, 0.16)',
    orangeSoft: 'rgba(255, 154, 77, 0.16)',
    mintSoft: 'rgba(61, 220, 151, 0.16)',
  },
  state: {
    live: '#3DDC97',
    danger: '#FF5A5F',
    warning: '#FFB547',
  },
  fill: {
    secondary: 'rgba(255, 255, 255, 0.08)',
    onPhoto: 'rgba(13, 13, 18, 0.55)',
    highlight: 'rgba(255, 255, 255, 0.10)',
  },
  chart: {
    context: '#7C7C8E',
  },
  scrim: 'rgba(6, 6, 10, 0.6)',
  glass: 'rgba(13, 13, 18, 0.8)',
  glassCard: 'rgba(30, 30, 40, 0.55)',
  glassLine: 'rgba(255, 255, 255, 0.12)',
  photoFade: ['rgba(13, 13, 18, 0)', 'rgba(13, 13, 18, 0.92)'] as Fade,
  topFade: ['rgba(13, 13, 18, 0.85)', 'rgba(13, 13, 18, 0)'] as Fade,
  shadow: '#000000',
  blur: 'dark' as 'dark' | 'light',
  statusBar: 'light' as 'light' | 'dark',
  /** Full-screen media (stories, live, camera) stays dark in both themes */
  media: {
    bg: '#000000',
    text: '#FFFFFF',
    muted: 'rgba(255, 255, 255, 0.72)',
    scrim: 'rgba(0, 0, 0, 0.45)',
    track: 'rgba(255, 255, 255, 0.3)',
    fade: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)'] as Fade,
    topFade: ['rgba(0, 0, 0, 0.55)', 'rgba(0, 0, 0, 0)'] as Fade,
  },
};

export type Palette = typeof dark;

const light: Palette = {
  bg: {
    base: '#F5F4F0',
    raised: '#FFFFFF',
    elevated: '#FFFFFF',
  },
  line: {
    subtle: '#E8E6E0',
    strong: '#D3D1C9',
    onPhoto: 'rgba(255, 255, 255, 0.6)',
  },
  text: {
    primary: '#111116',
    secondary: '#5C5B66',
    tertiary: '#9A98A3',
    inverse: '#FFFFFF',
  },
  accent: {
    primary: '#CBF236',
    on: '#111116',
    text: '#4A7800',
    dim: '#9CC21F',
    soft: 'rgba(203, 242, 54, 0.32)',
    line: 'rgba(74, 120, 0, 0.45)',
  },
  sticker: {
    pink: '#E94189',
    sky: '#2B8BE3',
    lilac: '#7A5AF8',
    orange: '#EE7420',
    mint: '#14A267',
    pinkSoft: 'rgba(233, 65, 137, 0.12)',
    skySoft: 'rgba(43, 139, 227, 0.12)',
    lilacSoft: 'rgba(122, 90, 248, 0.12)',
    orangeSoft: 'rgba(238, 116, 32, 0.12)',
    mintSoft: 'rgba(20, 162, 103, 0.12)',
  },
  state: {
    live: '#14A267',
    danger: '#E5484D',
    warning: '#D98300',
  },
  fill: {
    secondary: 'rgba(17, 17, 22, 0.06)',
    onPhoto: 'rgba(255, 255, 255, 0.8)',
    highlight: 'rgba(17, 17, 22, 0.07)',
  },
  chart: {
    context: '#B2B0BA',
  },
  scrim: 'rgba(17, 17, 22, 0.35)',
  glass: 'rgba(245, 244, 240, 0.86)',
  glassCard: 'rgba(255, 255, 255, 0.66)',
  glassLine: 'rgba(17, 17, 22, 0.08)',
  photoFade: ['rgba(245, 244, 240, 0)', 'rgba(245, 244, 240, 0.95)'],
  topFade: ['rgba(245, 244, 240, 0.9)', 'rgba(245, 244, 240, 0)'],
  shadow: '#3A3530',
  blur: 'light',
  statusBar: 'dark',
  media: dark.media,
};

const palettes: Record<ThemeName, Palette> = { dark, light };

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The active palette. Always read at render (or inside `themedStyles`), never cached. */
export const color: Palette = clone(dark);

let active: ThemeName = 'dark';
let version = 0;

export const getTheme = () => active;

/** Switch palettes in place; styles made with `themedStyles` rebuild on next read. */
export function setTheme(name: ThemeName) {
  if (name === active) return;
  active = name;
  const next = clone(palettes[name]);
  (Object.keys(next) as (keyof Palette)[]).forEach((k) => {
    (color as Record<string, unknown>)[k] = next[k];
  });
  version += 1;
}

/**
 * StyleSheet that follows the theme. Use exactly like StyleSheet.create, passing a function:
 *   const styles = themedStyles(() => ({ root: { backgroundColor: color.bg.base } }));
 */
export function themedStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(factory: () => T & StyleSheet.NamedStyles<any>): T {
  let cache: { v: number; s: T } | null = null;
  const resolve = () => {
    if (!cache || cache.v !== version) cache = { v: version, s: StyleSheet.create(factory()) as T };
    return cache.s;
  };
  return new Proxy({} as T, {
    get: (_t, key) => resolve()[key as keyof T],
    has: (_t, key) => key in (resolve() as object),
    ownKeys: () => Reflect.ownKeys(resolve() as object),
    getOwnPropertyDescriptor: (_t, key) => ({ ...Object.getOwnPropertyDescriptor(resolve(), key), configurable: true }),
  });
}

/** 8pt grid — only these values. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  huge: 64,
} as const;

export const screenPadding = space.xl - space.xs;

/** Soft and round: 8 thumbnails, 14 inputs/buttons, 22 cards, 28 hero panels, full pills. */
export const radius = {
  xs: 8,
  sm: 14,
  lg: 22,
  xl: 28,
  full: 999,
} as const;

export const hairline = StyleSheet.hairlineWidth;

/**
 * Figtree everywhere: a warm, round geometric sans, the closest open match to Bumble's
 * type (Circular, now the custom Bumble Sans). Anton is only for meme captions.
 */
export const font = {
  display: 'Figtree_800ExtraBold',
  displayBold: 'Figtree_700Bold',
  displaySemi: 'Figtree_600SemiBold',
  black: 'Figtree_900Black',
  sans: 'Figtree_400Regular',
  sansMedium: 'Figtree_500Medium',
  sansSemiBold: 'Figtree_600SemiBold',
  sansBold: 'Figtree_700Bold',
  meme: 'Anton_400Regular',
} as const;

export const typeScale = {
  display: { fontFamily: font.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  h1: { fontFamily: font.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  h2: { fontFamily: font.displayBold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  title: { fontFamily: font.displayBold, fontSize: 17, lineHeight: 22, letterSpacing: -0.15 },
  body: { fontFamily: font.sans, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  bodyMedium: { fontFamily: font.sansSemiBold, fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  secondary: { fontFamily: font.sans, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  secondaryMedium: { fontFamily: font.sansSemiBold, fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  button: { fontFamily: font.sansBold, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  caption: { fontFamily: font.sansMedium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  overline: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase' as const,
  },
} as const;

export type TypeVariant = keyof typeof typeScale;

/** Motion: lively, a little bounce, never cartoonish. */
export const motion = {
  spring: { damping: 18, stiffness: 210 },
  /** For things that should land softly (sheets, big panels) */
  soft: { damping: 26, stiffness: 180 },
  duration: {
    fast: 180,
    base: 280,
    slow: 600,
    reveal: 900,
  },
  typing: { min: 600, max: 900 },
} as const;

export const hitSlop = { top: space.sm, bottom: space.sm, left: space.sm, right: space.sm } as const;

/** Sticker colour for a kind of place */
export function categoryTint(kind: string): { fg: string; bg: string } {
  const s = color.sticker;
  switch (kind) {
    case 'club':
    case 'lounge':
    case 'bar':
      return { fg: s.lilac, bg: s.lilacSoft };
    case 'restaurant':
    case 'dining':
    case 'cafe':
      return { fg: s.orange, bg: s.orangeSoft };
    case 'games':
    case 'outdoor':
    case 'sports':
      return { fg: s.sky, bg: s.skySoft };
    case 'party':
    case 'house_party':
      return { fg: s.pink, bg: s.pinkSoft };
    default:
      return { fg: s.mint, bg: s.mintSoft };
  }
}
