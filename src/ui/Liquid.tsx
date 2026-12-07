import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { color, themedStyles } from './tokens';

/**
 * The water-drop material.
 *
 * - `Backdrop` is the light behind every screen: a violet glow from above (like a lamp over the page),
 *   indigo from the side, lavender haze from below, and a few drops of water resting on the glass.
 * - `Canvas` is a screen-sized holder for it; navigators wrap every screen in one, so screen roots
 *   stay transparent (`color.bg.canvas`) and the light runs continuously behind them.
 * - `DropFill` paints a violet drop (deep at the bottom, lit at the top, with a bright rim of light).
 * - `GlassFill` paints a clear drop: tinted glass with a highlight across the top.
 *
 * Fills sit absolutely inside a pressable or view; pass the same corner radius as the holder.
 */

/** rgba(…) → colour + opacity, so SVG stops render the same on every platform. */
function stop(c: string): { stopColor: string; stopOpacity: number } {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\s*\)$/.exec(c);
  if (!m) return { stopColor: c, stopOpacity: 1 };
  return { stopColor: `rgb(${m[1]}, ${m[2]}, ${m[3]})`, stopOpacity: m[4] === undefined ? 1 : Number(m[4]) };
}

/** Where the drops rest, as fractions of the screen, and how big they are. */
const DROPS: { x: string; y: string; r: number }[] = [
  { x: '86%', y: '14%', r: 18 },
  { x: '12%', y: '38%', r: 9 },
  { x: '78%', y: '62%', r: 12 },
  { x: '24%', y: '84%', r: 22 },
  { x: '92%', y: '90%', r: 7 },
];

export const Backdrop = React.memo(function Backdrop({ drops = true }: { drops?: boolean }) {
  const top = stop(color.ambient.top);
  const side = stop(color.ambient.side);
  const low = stop(color.ambient.low);
  const drop = stop(color.ambient.drop);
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
          {/* A drop: clear in the middle, catching light at the rim */}
          <RadialGradient id="lq-drop" cx="0.5" cy="0.5" r="0.5" fx="0.42" fy="0.38" gradientUnits="objectBoundingBox">
            <Stop offset="0" stopColor={drop.stopColor} stopOpacity={drop.stopOpacity * 0.15} />
            <Stop offset="0.7" stopColor={drop.stopColor} stopOpacity={drop.stopOpacity * 0.35} />
            <Stop offset="1" stopColor={drop.stopColor} stopOpacity={drop.stopOpacity} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lq-top)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lq-side)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#lq-low)" />
        {drops
          ? DROPS.map((d, i) => (
              <React.Fragment key={i}>
                <Circle cx={d.x} cy={d.y} r={d.r} fill="url(#lq-drop)" />
                {/* The glint: a tiny highlight up and to the left */}
                <Circle cx={d.x} cy={d.y} r={Math.max(1.5, d.r * 0.18)} fill={drop.stopColor} fillOpacity={Math.min(1, drop.stopOpacity * 4)} translateX={-d.r * 0.38} translateY={-d.r * 0.4} />
              </React.Fragment>
            ))
          : null}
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

/** A violet drop: lit at the top, deep at the bottom, with a shine across the upper half. */
export function DropFill({ corner, muted = false }: { corner: number; muted?: boolean }) {
  const round = { borderRadius: corner };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={muted ? [color.accent.soft, color.accent.soft] : [color.accent.sheen, color.accent.primary, color.accent.deep]}
        locations={muted ? undefined : [0, 0.45, 1]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[StyleSheet.absoluteFill, round]}
      />
      <LinearGradient
        colors={['rgba(255, 255, 255, 0.38)', 'rgba(255, 255, 255, 0.06)', 'rgba(255, 255, 255, 0)']}
        locations={[0, 0.42, 0.55]}
        style={[StyleSheet.absoluteFill, round]}
      />
      <View style={[StyleSheet.absoluteFill, round, styles.dropRim]} />
    </View>
  );
}

/** A clear drop: tinted glass with a highlight across the top and a bright rim. */
export function GlassFill({ corner, strong = false }: { corner: number; strong?: boolean }) {
  const round = { borderRadius: corner };
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, round, { backgroundColor: strong ? color.glass : color.glassCard }]} />
      <LinearGradient colors={[color.glassSheen, 'rgba(255, 255, 255, 0)']} locations={[0, 0.5]} style={[StyleSheet.absoluteFill, round]} />
      <View style={[StyleSheet.absoluteFill, round, styles.glassRim]} />
    </View>
  );
}

/**
 * The soft violet light a drop throws on the glass behind it. Put it on the holder of a DropFill:
 * it also gives the holder a violet background, which Android needs to cast the shadow at all.
 */
export const glow = (strength: 'soft' | 'strong' = 'strong'): ViewStyle => ({
  backgroundColor: color.accent.primary,
  shadowColor: color.accent.primary,
  shadowOpacity: strength === 'strong' ? 0.55 : 0.35,
  shadowRadius: strength === 'strong' ? 16 : 10,
  shadowOffset: { width: 0, height: strength === 'strong' ? 6 : 3 },
  elevation: strength === 'strong' ? 10 : 5,
});

const styles = themedStyles(() => ({
  flex: { flex: 1 },
  dropRim: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  glassRim: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: color.glassLine,
  },
}));

/** For a Stack's `screenLayout`: every screen gets its own lit canvas, so pushes slide over a full page. */
export function canvasLayout({ children }: { children: React.ReactNode }) {
  return <Canvas>{children}</Canvas>;
}
