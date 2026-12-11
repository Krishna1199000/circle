/**
 * Circle design tokens. Every screen reads from here — no inline hex or magic numbers.
 *
 * Violet glass: an ink-violet canvas lit by soft ambient glows, one electric-violet signature
 * colour for the things that matter (primary actions, selected state, "you're in"), and frosted
 * glass panes with a thin bright edge for everything else. Two themes
 * (night / day) share one shape; `color` always holds the active one.
 */
import { StyleSheet } from 'react-native';

export type ThemeName = 'dark' | 'light';

type Fade = [string, string];

const dark = {
  bg: {
    base: '#0B0914',
    /** Cards and tiles: milky frosted glass, so the light behind the screen glows through */
    raised: 'rgba(196, 181, 253, 0.09)',
    elevated: '#1D1929',
    /** Screen roots: see-through to the shared backdrop (ui/Liquid.tsx) */
    canvas: 'transparent',
  },
  line: {
    subtle: '#272236',
    strong: '#3A3350',
    onPhoto: 'rgba(255, 255, 255, 0.28)',
  },
  text: {
    primary: '#F6F3FF',
    secondary: '#B1AAC6',
    tertiary: '#716A88',
    inverse: '#0B0914',
  },
  /** Electric violet: the signature. Fill with `on` text; use `text` for violet words/icons on the canvas. */
  accent: {
    primary: '#7C3AED',
    on: '#FFFFFF',
    text: '#B794FF',
    dim: '#6D28D9',
    soft: 'rgba(124, 58, 237, 0.18)',
    line: 'rgba(167, 139, 250, 0.55)',
    /** The lighter corner of a violet fill, a deeper shade, and the light it throws */
    sheen: '#A98BFF',
    deep: '#5B21B6',
    glow: 'rgba(124, 58, 237, 0.6)',
  },
  /** Sticker colours: kinds of places and moods. Tag backgrounds use the matching `soft`. */
  sticker: {
    pink: '#FF6FAE',
    sky: '#5CB9FF',
    lilac: '#C4A1FF',
    orange: '#FF9A4D',
    mint: '#3DDC97',
    pinkSoft: 'rgba(255, 111, 174, 0.16)',
    skySoft: 'rgba(92, 185, 255, 0.16)',
    lilacSoft: 'rgba(196, 161, 255, 0.16)',
    orangeSoft: 'rgba(255, 154, 77, 0.16)',
    mintSoft: 'rgba(61, 220, 151, 0.16)',
  },
  state: {
    live: '#3DDC97',
    danger: '#FF5A6E',
    warning: '#FFB547',
  },
  fill: {
    secondary: 'rgba(255, 255, 255, 0.08)',
    onPhoto: 'rgba(11, 9, 20, 0.55)',
    highlight: 'rgba(255, 255, 255, 0.10)',
  },
  chart: {
    context: '#7E7896',
  },
  scrim: 'rgba(8, 5, 20, 0.6)',
  /** Frosted glass: bars and panels, cards, the edge, and the light washing across it */
  glass: 'rgba(36, 28, 62, 0.66)',
  glassCard: 'rgba(196, 181, 253, 0.11)',
  glassLine: 'rgba(255, 255, 255, 0.24)',
  glassSheen: 'rgba(255, 255, 255, 0.22)',
  /** The light behind every screen: violet from above, lavender haze from below */
  ambient: {
    top: 'rgba(124, 58, 237, 0.42)',
    side: 'rgba(91, 33, 182, 0.30)',
    low: 'rgba(192, 132, 252, 0.16)',
  },
  photoFade: ['rgba(11, 9, 20, 0)', 'rgba(11, 9, 20, 0.92)'] as Fade,
  topFade: ['rgba(11, 9, 20, 0.85)', 'rgba(11, 9, 20, 0)'] as Fade,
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
    base: '#F3F0FA',
    raised: 'rgba(255, 255, 255, 0.55)',
    elevated: '#FFFFFF',
    canvas: 'transparent',
  },
  line: {
    subtle: '#E5E0F0',
    strong: '#D2CAE4',
    onPhoto: 'rgba(255, 255, 255, 0.6)',
  },
  text: {
    primary: '#16122A',
    secondary: '#5E5874',
    tertiary: '#9A94AE',
    inverse: '#FFFFFF',
  },
  accent: {
    primary: '#7C3AED',
    on: '#FFFFFF',
    text: '#6D28D9',
    dim: '#5B21B6',
    soft: 'rgba(124, 58, 237, 0.12)',
    line: 'rgba(109, 40, 217, 0.4)',
    sheen: '#A98BFF',
    deep: '#5B21B6',
    glow: 'rgba(124, 58, 237, 0.38)',
  },
  sticker: {
    pink: '#E94189',
    sky: '#2B8BE3',
    lilac: '#8B5CF6',
    orange: '#EE7420',
    mint: '#14A267',
    pinkSoft: 'rgba(233, 65, 137, 0.12)',
    skySoft: 'rgba(43, 139, 227, 0.12)',
    lilacSoft: 'rgba(139, 92, 246, 0.12)',
    orangeSoft: 'rgba(238, 116, 32, 0.12)',
    mintSoft: 'rgba(20, 162, 103, 0.12)',
  },
  state: {
    live: '#14A267',
    danger: '#E5484D',
    warning: '#D98300',
  },
  fill: {
    secondary: 'rgba(22, 18, 42, 0.06)',
    onPhoto: 'rgba(255, 255, 255, 0.8)',
    highlight: 'rgba(22, 18, 42, 0.07)',
  },
  chart: {
    context: '#B4AEC6',
  },
  scrim: 'rgba(22, 18, 42, 0.35)',
  glass: 'rgba(255, 255, 255, 0.68)',
  glassCard: 'rgba(255, 255, 255, 0.50)',
  glassLine: 'rgba(255, 255, 255, 0.95)',
  glassSheen: 'rgba(255, 255, 255, 0.85)',
  ambient: {
    top: 'rgba(167, 139, 250, 0.45)',
    side: 'rgba(124, 58, 237, 0.16)',
    low: 'rgba(216, 180, 254, 0.40)',
  },
  photoFade: ['rgba(243, 240, 250, 0)', 'rgba(243, 240, 250, 0.95)'],
  topFade: ['rgba(243, 240, 250, 0.9)', 'rgba(243, 240, 250, 0)'],
  shadow: '#2A2040',
  blur: 'light',
  statusBar: 'dark',
  media: dark.media,
};

const palettes: Record<ThemeName, Palette> = { dark, light };

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The active palette. Always read at render (or inside `themedStyles`), never cached. */
export const color: Palette = clone(dark);

/**
 * Reduce Transparency (iOS accessibility setting): the frosted panes turn opaque and get a
 * defined edge, so text never sits on a see-through surface.
 */
const solidGlass: Record<ThemeName, Partial<Palette>> = {
  dark: {
    bg: { ...dark.bg, raised: '#17132A' },
    glass: '#1D1929',
    glassCard: '#17132A',
    glassLine: '#3A3350',
    glassSheen: 'rgba(255, 255, 255, 0)',
  },
  light: {
    bg: { ...light.bg, raised: '#FFFFFF' },
    glass: '#FFFFFF',
    glassCard: '#FFFFFF',
    glassLine: '#D2CAE4',
    glassSheen: 'rgba(255, 255, 255, 0)',
  },
};

let active: ThemeName = 'dark';
let solid = false;
let version = 0;

export const getTheme = () => active;
/** True while Reduce Transparency is on: skip BlurViews, the glass tokens are already opaque. */
export const isSolidGlass = () => solid;

/** Switch palettes in place; styles made with `themedStyles` rebuild on next read. */
export function setTheme(name: ThemeName, opaque = solid) {
  if (name === active && opaque === solid) return;
  active = name;
  solid = opaque;
  const next = clone({ ...palettes[name], ...(opaque ? solidGlass[name] : {}) });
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

/**
 * Motion, in Apple's two spring knobs (damping ratio + response) rather than mass/stiffness.
 * Default is critically damped: it settles without overshoot. Bounce is earned only when the
 * user's own gesture carried momentum into it (a flick, a drag release): that is `momentum`.
 * Easing curves live in ui/motion.ts (they need Reanimated).
 */
export const motion = {
  spring: { duration: 380, dampingRatio: 1 },
  /** After a flick or drag release: a touch of give, because the finger threw it */
  momentum: { duration: 320, dampingRatio: 0.8 },
  /** Big surfaces that should land softly (sheets, large panels) */
  soft: { duration: 450, dampingRatio: 1 },
  duration: {
    /** Press feedback: inside the 100–150ms budget, so it never feels like waiting */
    press: 120,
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
