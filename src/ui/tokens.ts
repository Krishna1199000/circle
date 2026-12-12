/**
 * Circle design tokens. Every screen reads from here — no inline hex or magic numbers.
 *
 * Apple's colour model (HIG › Color, Dark Mode, Materials):
 * - Neutral surfaces: the iOS system backgrounds and greys (base, then brighter elevated
 *   layers), and neutral label colours. No tint and no ambient glow behind content.
 * - One app accent, Circle peach (terracotta in Day), used only on things you can act on or that are selected:
 *   prominent buttons, links, selected tabs and toggles. Never on plain text.
 * - Two layers: solid content (cards, rows, chips, inputs) and frosted glass only on the
 *   functional layer floating above it (tab bar, sheets, toasts, bars over content).
 * - Every colour has light, dark and Increase Contrast variants.
 * Every text colour reads at least 4.5:1 on every surface it can sit on, in both themes.
 * Two themes (night / day) share one shape; `color` always holds the active one.
 */
import { StyleSheet } from 'react-native';

export type ThemeName = 'dark' | 'light';

type Fade = [string, string];

const dark = {
  bg: {
    /** systemBackground */
    base: '#000000',
    /** secondarySystemBackground: cards and tiles. Content is never glass. */
    raised: '#1C1C1E',
    /** tertiarySystemBackground: menus, popovers, things above cards */
    elevated: '#2C2C2E',
    /** Screen roots: see-through to the shared backdrop (ui/Liquid.tsx) */
    canvas: 'transparent',
  },
  line: {
    /** separator */
    subtle: '#38383A',
    strong: '#48484A',
    onPhoto: 'rgba(255, 255, 255, 0.28)',
  },
  text: {
    /** label */
    primary: '#FFFFFF',
    /** secondaryLabel, as a solid colour so it reads 4.5:1 on every surface */
    secondary: '#AEAEB2',
    tertiary: '#98989F',
    inverse: '#000000',
  },
  /** Circle peach, the app accent. Fill with `on` text; use `text` for peach links and selected icons. */
  accent: {
    primary: '#E8A07A',
    on: '#2B1408',
    text: '#F2B894',
    dim: '#C98260',
    soft: 'rgba(232, 160, 122, 0.2)',
    line: 'rgba(242, 184, 148, 0.5)',
    sheen: '#F4C2A2',
    deep: '#B9714C',
    glow: 'rgba(232, 160, 122, 0.45)',
    /** Opaque soft peach for pills over photos ("View event"), with `onPill` text */
    pill: '#F7E3D3',
    onPill: '#7A3C1E',
  },
  /** Kinds of places, in iOS system hues (pink, cyan, purple, orange, green). Tag backgrounds use `soft`. */
  sticker: {
    pink: '#FF6482',
    sky: '#64D2FF',
    lilac: '#C38CFF',
    orange: '#FFA94D',
    mint: '#30D158',
    pinkSoft: 'rgba(255, 55, 95, 0.16)',
    skySoft: 'rgba(100, 210, 255, 0.16)',
    lilacSoft: 'rgba(191, 90, 242, 0.16)',
    orangeSoft: 'rgba(255, 159, 10, 0.16)',
    mintSoft: 'rgba(48, 209, 88, 0.16)',
  },
  /** systemGreen, systemRed (lightened to 4.5:1), systemOrange */
  state: {
    live: '#30D158',
    danger: '#FF6961',
    warning: '#FF9F0A',
  },
  /** Apple's fill colours: grey at low opacity */
  fill: {
    secondary: 'rgba(120, 120, 128, 0.24)',
    onPhoto: 'rgba(0, 0, 0, 0.55)',
    highlight: 'rgba(120, 120, 128, 0.32)',
  },
  chart: {
    context: '#636366',
  },
  scrim: 'rgba(0, 0, 0, 0.6)',
  /**
   * Frosted glass is the functional layer only: tab bar, sheets, toasts, bars over content.
   * `glassCard` is the solid fill for controls that sit in content (chips, secondary buttons, inputs).
   */
  glass: 'rgba(37, 37, 40, 0.72)',
  glassCard: '#2C2C2E',
  glassLine: 'rgba(255, 255, 255, 0.16)',
  glassSheen: 'rgba(255, 255, 255, 0.10)',
  /** No ambient light: Apple's backgrounds are plain. Kept as tokens so a screen can opt in later. */
  ambient: {
    top: 'rgba(0, 0, 0, 0)',
    side: 'rgba(0, 0, 0, 0)',
    low: 'rgba(0, 0, 0, 0)',
  },
  photoFade: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.92)'] as Fade,
  topFade: ['rgba(0, 0, 0, 0.85)', 'rgba(0, 0, 0, 0)'] as Fade,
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
    /** For big text on a photo (featured cards) */
    heavyFade: ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.82)'] as Fade,
    topFade: ['rgba(0, 0, 0, 0.55)', 'rgba(0, 0, 0, 0)'] as Fade,
  },
};

export type Palette = typeof dark;

/**
 * Day: the default look. Warm cream paper with white cards, near-black text and a peach /
 * terracotta accent (the founder's reference design). Every text colour still reads 4.5:1 on the
 * cream and on white; the accent fill carries white text at 4.7:1.
 */
const light: Palette = {
  bg: {
    /** Warm cream page, white cards on it */
    base: '#F7F3EE',
    raised: '#FFFFFF',
    elevated: '#FFFFFF',
    canvas: 'transparent',
  },
  line: {
    subtle: '#ECE5DD',
    strong: '#D6CBBF',
    onPhoto: 'rgba(255, 255, 255, 0.6)',
  },
  text: {
    primary: '#15110E',
    secondary: '#5C544E',
    tertiary: '#6B635C',
    inverse: '#FFFFFF',
  },
  accent: {
    primary: '#AD5F36',
    on: '#FFFFFF',
    text: '#A0552D',
    dim: '#8A4524',
    soft: 'rgba(217, 138, 95, 0.18)',
    line: 'rgba(173, 95, 54, 0.4)',
    sheen: '#D98A5F',
    deep: '#8A4524',
    glow: 'rgba(217, 138, 95, 0.35)',
    pill: '#F7E3D3',
    onPill: '#7A3C1E',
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
    secondary: 'rgba(120, 100, 85, 0.1)',
    onPhoto: 'rgba(255, 255, 255, 0.8)',
    highlight: 'rgba(120, 100, 85, 0.14)',
  },
  chart: {
    context: '#C9BDB1',
  },
  scrim: 'rgba(20, 12, 6, 0.35)',
  glass: 'rgba(255, 255, 255, 0.82)',
  glassCard: '#FFFFFF',
  glassLine: 'rgba(236, 229, 221, 0.95)',
  glassSheen: 'rgba(255, 255, 255, 0.6)',
  ambient: {
    top: 'rgba(0, 0, 0, 0)',
    side: 'rgba(0, 0, 0, 0)',
    low: 'rgba(0, 0, 0, 0)',
  },
  photoFade: ['rgba(247, 243, 238, 0)', 'rgba(247, 243, 238, 0.95)'],
  topFade: ['rgba(247, 243, 238, 0.92)', 'rgba(247, 243, 238, 0)'],
  shadow: '#5A3A22',
  blur: 'light',
  statusBar: 'dark',
  media: dark.media,
};

const palettes: Record<ThemeName, Palette> = { dark, light };

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The active palette. Always read at render (or inside `themedStyles`), never cached. */
export const color: Palette = clone(light);

/**
 * Reduce Transparency (iOS setting): the frosted panes turn opaque, so text never sits on a
 * see-through surface.
 */
const solidGlass: Record<ThemeName, Partial<Palette>> = {
  dark: { glass: '#1C1C1E', glassLine: '#38383A', glassSheen: 'rgba(255, 255, 255, 0)' },
  light: { glass: '#FFFFFF', glassLine: '#D6CBBF', glassSheen: 'rgba(255, 255, 255, 0)' },
};

/**
 * Increase Contrast (iOS "Increase Contrast", Android "High contrast text"): everything goes
 * solid as above, edges get stronger, and the faintest text steps up to secondary.
 */
const highContrast: Record<ThemeName, Partial<Palette>> = {
  dark: {
    ...solidGlass.dark,
    glassLine: '#636366',
    line: { ...dark.line, subtle: '#48484A', strong: '#636366' },
    text: { ...dark.text, secondary: '#D1D1D6', tertiary: '#AEAEB2' },
  },
  light: {
    ...solidGlass.light,
    glassLine: '#8F8378',
    line: { ...light.line, subtle: '#CFC3B6', strong: '#8F8378' },
    text: { ...light.text, secondary: '#2E2925', tertiary: '#3B3530' },
  },
};

/** What the OS accessibility settings ask of the palette. */
export interface Access {
  /** Reduce Transparency */
  opaque: boolean;
  /** Increase Contrast */
  contrast: boolean;
}

let active: ThemeName = 'light';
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
 * A soft, warm lift for white cards on the cream page (Day). In Night the cards already separate
 * by tone, so the shadow is faint. Put it on the card's outer view (not one that clips).
 */
export const lift = (level: 1 | 2 = 1) => ({
  shadowColor: color.shadow,
  shadowOpacity: getTheme() === 'light' ? (level === 1 ? 0.08 : 0.14) : 0.25,
  shadowRadius: level === 1 ? 12 : 22,
  shadowOffset: { width: 0, height: level === 1 ? 4 : 10 },
  elevation: level === 1 ? 3 : 8,
});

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
 * Two steps under Apple's iOS sizes (body 14.5 instead of 17): Apple's scale read zoomed-in on
 * Android phones, where most apps (Instagram included) set body text around 14–15. Nothing is under 11.
 * Tracking is size-specific: negative as type grows, a touch positive when it's small.
 * Leading is tight on headings and looser on reading text.
 */
export const typeScale = {
  display: { fontFamily: font.display, fontSize: 27, lineHeight: 33, letterSpacing: -0.6 },
  h1: { fontFamily: font.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  h2: { fontFamily: font.displayBold, fontSize: 18, lineHeight: 24, letterSpacing: -0.25 },
  title: { fontFamily: font.displayBold, fontSize: 15, lineHeight: 20, letterSpacing: -0.1 },
  body: { fontFamily: font.sans, fontSize: 14.5, lineHeight: 21, letterSpacing: 0 },
  bodyMedium: { fontFamily: font.sansSemiBold, fontSize: 14.5, lineHeight: 21, letterSpacing: 0 },
  secondary: { fontFamily: font.sans, fontSize: 13.5, lineHeight: 18, letterSpacing: 0 },
  secondaryMedium: { fontFamily: font.sansSemiBold, fontSize: 13.5, lineHeight: 18, letterSpacing: 0 },
  button: { fontFamily: font.sansBold, fontSize: 14.5, lineHeight: 20, letterSpacing: 0 },
  caption: { fontFamily: font.sansMedium, fontSize: 11.5, lineHeight: 15, letterSpacing: 0.1 },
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
