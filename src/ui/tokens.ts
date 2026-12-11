/**
 * Circle design tokens. Every screen reads from here — no inline hex or magic numbers.
 *
 * Violet glass, in Apple's two layers:
 * - Content (cards, rows, chips, inputs): solid, violet-tinted surfaces with hairline edges.
 * - Functional (tab bar, sheets, toasts, bars floating over content): frosted glass with a
 *   thin bright edge; content scrolls under it.
 * The canvas is ink-violet lit by soft ambient glows, and one electric-violet signature colour
 * is saved for what matters (primary actions, selected state, "you're in").
 * Every text colour reads at least 4.5:1 on every surface it can sit on, in both themes.
 * Two themes (night / day) share one shape; `color` always holds the active one.
 */
import { StyleSheet } from 'react-native';

export type ThemeName = 'dark' | 'light';

type Fade = [string, string];

const dark = {
  bg: {
    base: '#0B0914',
    /** Cards and tiles: solid, violet-tinted. Content is never glass (Apple: glass is for floating controls only) */
    raised: '#17132A',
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
    secondary: '#B9B2CE',
    /** The faintest text that still reads 4.5:1 on every surface, the violet glow included */
    tertiary: '#9A93B2',
    inverse: '#0B0914',
  },
  /** Electric violet: the signature. Fill with `on` text; use `text` for violet words/icons on the canvas. */
  accent: {
    primary: '#7C3AED',
    on: '#FFFFFF',
    text: '#BC9CFF',
    dim: '#6D28D9',
    soft: 'rgba(124, 58, 237, 0.18)',
    line: 'rgba(167, 139, 250, 0.55)',
    /** The lighter corner of a violet fill, a deeper shade, and the light it throws */
    sheen: '#9B74FF',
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
    danger: '#FF6B7D',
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
  /**
   * Frosted glass is the functional layer only: tab bar, sheets, toasts, bars over content.
   * `glassCard` is the solid fill for controls that sit in content (chips, secondary buttons, inputs).
   */
  glass: 'rgba(36, 28, 62, 0.66)',
  glassCard: '#221C3A',
  glassLine: 'rgba(255, 255, 255, 0.24)',
  glassSheen: 'rgba(255, 255, 255, 0.22)',
  /** The light behind every screen: violet from above, lavender haze from below */
  ambient: {
    top: 'rgba(124, 58, 237, 0.36)',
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
    /** Apple's dimming layer under clear glass over bright media */
    dim: 'rgba(0, 0, 0, 0.35)',
    track: 'rgba(255, 255, 255, 0.3)',
    fade: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.6)'] as Fade,
    topFade: ['rgba(0, 0, 0, 0.55)', 'rgba(0, 0, 0, 0)'] as Fade,
  },
};

export type Palette = typeof dark;

const light: Palette = {
  bg: {
    base: '#F3F0FA',
    raised: '#FFFFFF',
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
    secondary: '#4F4966',
    tertiary: '#5D5773',
    inverse: '#FFFFFF',
  },
  accent: {
    primary: '#7C3AED',
    on: '#FFFFFF',
    text: '#5B21B6',
    dim: '#5B21B6',
    soft: 'rgba(124, 58, 237, 0.12)',
    line: 'rgba(109, 40, 217, 0.4)',
    sheen: '#9B74FF',
    deep: '#5B21B6',
    glow: 'rgba(124, 58, 237, 0.38)',
  },
  sticker: {
    // Darkened so tag text reads 4.5:1 on its own tint
    pink: '#B8195F',
    sky: '#0B63B0',
    lilac: '#6A35D9',
    orange: '#A34A00',
    mint: '#077046',
    pinkSoft: 'rgba(233, 65, 137, 0.12)',
    skySoft: 'rgba(43, 139, 227, 0.12)',
    lilacSoft: 'rgba(139, 92, 246, 0.12)',
    orangeSoft: 'rgba(238, 116, 32, 0.12)',
    mintSoft: 'rgba(20, 162, 103, 0.12)',
  },
  state: {
    live: '#086B40',
    danger: '#B82632',
    warning: '#804A00',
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
  glassCard: '#FFFFFF',
  glassLine: 'rgba(255, 255, 255, 0.95)',
  glassSheen: 'rgba(255, 255, 255, 0.85)',
  ambient: {
    top: 'rgba(167, 139, 250, 0.24)',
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
 * Reduce Transparency (iOS setting): the frosted panes turn opaque, so text never sits on a
 * see-through surface.
 */
const solidGlass: Record<ThemeName, Partial<Palette>> = {
  dark: { glass: '#1D1929', glassLine: '#3A3350', glassSheen: 'rgba(255, 255, 255, 0)' },
  light: { glass: '#FFFFFF', glassLine: '#D2CAE4', glassSheen: 'rgba(255, 255, 255, 0)' },
};

/**
 * Increase Contrast (iOS "Increase Contrast", Android "High contrast text"): everything goes
 * solid as above, edges get stronger, and the faintest text steps up to secondary.
 */
const highContrast: Record<ThemeName, Partial<Palette>> = {
  dark: {
    ...solidGlass.dark,
    glassLine: '#5A5275',
    line: { ...dark.line, subtle: '#3A3350', strong: '#5A5275' },
    text: { ...dark.text, secondary: '#D3CDE6', tertiary: '#B9B2CE' },
  },
  light: {
    ...solidGlass.light,
    glassLine: '#A59BC0',
    line: { ...light.line, subtle: '#C9C0DC', strong: '#A59BC0' },
    text: { ...light.text, secondary: '#2E2945', tertiary: '#4F4966' },
  },
};

/** What the OS accessibility settings ask of the palette. */
export interface Access {
  /** Reduce Transparency */
  opaque: boolean;
  /** Increase Contrast */
  contrast: boolean;
}

let active: ThemeName = 'dark';
let access: Access = { opaque: false, contrast: false };
let version = 0;

export const getTheme = () => active;
export const getAccess = () => access;
/** True while glass must be opaque (Reduce Transparency or Increase Contrast): skip BlurViews. */
export const isSolidGlass = () => access.opaque || access.contrast;

/** Switch palettes in place; styles made with `themedStyles` rebuild on next read. */
export function setTheme(name: ThemeName, next: Access = access) {
  if (name === active && next.opaque === access.opaque && next.contrast === access.contrast) return;
  active = name;
  access = next;
  const overrides = next.contrast ? highContrast[name] : next.opaque ? solidGlass[name] : {};
  const palette = clone({ ...palettes[name], ...overrides });
  (Object.keys(palette) as (keyof Palette)[]).forEach((k) => {
    (color as Record<string, unknown>)[k] = palette[k];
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

/**
 * Apple's iOS text sizes (Large Title 34, Title 1 28, Title 2 22, Headline/Body 17, Subhead 15,
 * Footnote 13, Caption 2 11), which is also CLAUDE.md's scale. Body is 17, nothing is under 11.
 * Tracking is size-specific: negative as type grows, a touch positive when it's small.
 * Leading is tight on headings and looser on reading text.
 */
export const typeScale = {
  display: { fontFamily: font.display, fontSize: 34, lineHeight: 41, letterSpacing: -0.8 },
  h1: { fontFamily: font.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  h2: { fontFamily: font.displayBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.35 },
  title: { fontFamily: font.displayBold, fontSize: 17, lineHeight: 22, letterSpacing: -0.15 },
  body: { fontFamily: font.sans, fontSize: 17, lineHeight: 24, letterSpacing: 0 },
  bodyMedium: { fontFamily: font.sansSemiBold, fontSize: 17, lineHeight: 24, letterSpacing: 0 },
  secondary: { fontFamily: font.sans, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  secondaryMedium: { fontFamily: font.sansSemiBold, fontSize: 15, lineHeight: 20, letterSpacing: 0 },
  button: { fontFamily: font.sansBold, fontSize: 17, lineHeight: 22, letterSpacing: 0 },
  caption: { fontFamily: font.sansMedium, fontSize: 13, lineHeight: 18, letterSpacing: 0.1 },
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
