import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { color, themedStyles } from './tokens';

/**
 * The frosted-glass material.
 *
 * - `Backdrop` is the plain system background behind every screen (Apple: no tint, no glow).
 *   It can still draw soft ambient light if a theme sets `color.ambient`.
 * - `Canvas` is a screen-sized holder for it; navigators wrap every screen in one, so screen roots
 *   stay transparent (`color.bg.canvas`) and the light runs continuously behind them.
 * - `AccentFill` paints solid violet (selected state, primary actions), with a faint rim.
 * - `GlassFill` paints an unselected control: frosted glass on the functional layer (`strong`),
 *   a solid tinted fill in content.
 *
 * Fills sit absolutely inside a pressable or view; pass the same corner radius as the holder.
 */

/** rgba(…) → colour + opacity, so SVG stops render the same on every platform. */
function stop(c: string): { stopColor: string; stopOpacity: number } {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)$/.exec(c);
  if (!m) return { stopColor: c, stopOpacity: 1 };
  return { stopColor: `rgb(${m[1]}, ${m[2]}, ${m[3]})`, stopOpacity: m[4] === undefined ? 1 : Number(m[4]) };
}

export const Backdrop = React.memo(function Backdrop() {
  const top = stop(color.ambient.top);
  const side = stop(color.ambient.side);
  const low = stop(color.ambient.low);
  // Apple: plain system backgrounds. The glow only draws if a theme sets an ambient colour.
  if (top.stopOpacity === 0 && side.stopOpacity === 0 && low.stopOpacity === 0) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.bg.base }]} />;
  }
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color.bg.base }]}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="lq-top" cx="0.5" cy="0" rx="0.95" ry="0.48" fx="0.5" fy="0" gradientUnits="objectBoundingBox">
            <Stop offset="0" {...top} />
            <Stop offset="0.55" stopColor={top.stopColor} stopOpacity={top.stopOpacity * 0.35} />
            <Stop offset="1" stopColor={top.stopColor} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lq-side" cx="1" cy="0.45" rx="0.7" ry="0.35" fx="1" fy="0.45" gradientUnits="objectBoundingBox">
            <Stop offset="0" {...side} />
            <Stop offset="1" stopColor={side.stopColor} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="lq-low" cx="0.1" cy="1" rx="0.9" ry="0.4" fx="0.1" fy="1" gradientUnits="objectBoundingBox">
            <Stop offset="0" {...low} />
            <Stop offset="1" stopColor={low.stopColor} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lq-top)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lq-side)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lq-low)" />
      </Svg>
    </View>
  );
});

/** A screen-sized holder with the shared light behind it. */
export function Canvas({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.flex, style]}>
      <Backdrop />
      {children}
    </View>
  );
}

/** Flat violet, like Apple's prominent buttons: the accent colour on the background, nothing else. */
export function AccentFill({ corner }: { corner: number }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: corner, backgroundColor: color.accent.primary }]} />;
}

/**
 * The fill for an unselected control.
 * - `strong` (functional layer: the tab bar, bars floating over content): a frosted pane, a
 *   translucent tint with light washing in from the top-left and a thin bright edge.
 * - default (a control sitting in content: chips, secondary buttons, segmented controls): a solid
 *   grey fill with a hairline edge. Apple keeps glass off the content layer.
 */
export function GlassFill({ corner, strong = false }: { corner: number; strong?: boolean }) {
  const round = { borderRadius: corner };
  if (!strong) {
    return <View pointerEvents="none" style={[StyleSheet.absoluteFill, round, styles.solid]} />;
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, round, { backgroundColor: color.glass }]} />
      <LinearGradient
        colors={[color.glassSheen, 'rgba(255, 255, 255, 0)']}
        locations={[0, 0.7]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, round]}
      />
      <View style={[StyleSheet.absoluteFill, round, styles.glassRim]} />
    </View>
  );
}

/**
 * The holder style for an AccentFill. Apple's prominent buttons cast no coloured light, so this
 * is the violet background only; the strength argument stays for existing callers.
 */
export const glow = (_strength: 'soft' | 'strong' = 'strong'): ViewStyle => ({
  backgroundColor: color.accent.primary,
});

const styles = themedStyles(() => ({
  flex: { flex: 1 },
  glassRim: {
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  solid: {
    backgroundColor: color.glassCard,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
}));

/** For a Stack's `screenLayout`: every screen gets its own lit canvas, so pushes slide over a full page. */
export function canvasLayout({ children }: { children: React.ReactNode }) {
  return <Canvas>{children}</Canvas>;
}
