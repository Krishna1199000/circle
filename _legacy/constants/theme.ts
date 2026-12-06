/**
 * Circle — Design System Tokens
 *
 * Clean, modern, light-mode palette.
 * White background with light blue accent — fresh and inviting.
 */

export const Colors = {
  // Core
  background: '#FFFFFF',
  surface: '#F8FAFC',
  surfaceElevated: '#F1F5F9',
  surfaceBorder: '#E2E8F0',

  // Text
  textPrimary: '#1E293B',
  textSecondary: '#64748B',
  textTertiary: '#94A3B8',
  textInverse: '#FFFFFF',

  // Accent — light blue / sky
  accent: '#3B82F6',
  accentLight: '#60A5FA',
  accentSoft: '#93C5FD',
  accentDark: '#2563EB',
  accentMuted: 'rgba(59, 130, 246, 0.08)',
  accentSubtle: 'rgba(59, 130, 246, 0.04)',

  // Gradient stops
  gradientStart: '#3B82F6',
  gradientMiddle: '#60A5FA',
  gradientEnd: '#93C5FD',

  // Semantic
  error: '#EF4444',
  errorMuted: 'rgba(239, 68, 68, 0.08)',
  success: '#22C55E',
  successMuted: 'rgba(34, 197, 94, 0.08)',

  // Utility
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.3)',
  transparent: 'transparent',
} as const;

export type GradientStops = readonly [string, string, ...string[]];

export const Gradients = {
  primary: ['#2563EB', '#3B82F6', '#60A5FA'],
  ocean: ['#2563EB', '#06B6D4'],
  violet: ['#6366F1', '#A855F7'],
  rose: ['#F43F5E', '#F472B6'],
  sunset: ['#F97316', '#FBBF24'],
  forest: ['#059669', '#34D399'],
  midnight: ['#1E3A8A', '#6366F1'],
  candy: ['#EC4899', '#8B5CF6'],
  sky: ['#0EA5E9', '#818CF8'],
  shimmer: ['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)'],
} as const satisfies Record<string, GradientStops>;

export const Typography = {
  // Font families — system defaults for reliability
  fontFamily: {
    regular: 'System',
    medium: 'System',
    semibold: 'System',
    bold: 'System',
  },

  // Font sizes
  size: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
    '4xl': 36,
    '5xl': 48,
  },

  // Line heights
  lineHeight: {
    tight: 1.1,
    snug: 1.25,
    normal: 1.5,
    relaxed: 1.625,
  },

  // Letter spacing
  letterSpacing: {
    tight: -0.5,
    normal: 0,
    wide: 0.5,
    wider: 1,
    widest: 2,
  },
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 64,
  '6xl': 80,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
} as const;

export const Shadows = {
  sm: {
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  glow: {
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 6,
  },
} as const;

export const Animation = {
  fast: 200,
  normal: 300,
  slow: 500,
  spring: {
    damping: 15,
    stiffness: 150,
    mass: 1,
  },
} as const;
