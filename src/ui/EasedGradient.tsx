import React, { useMemo } from 'react';
import { LinearGradient, type LinearGradientProps } from 'expo-linear-gradient';

type Props = Omit<LinearGradientProps, 'colors' | 'locations'> & {
  /** Two colours (start, end), as the fade tokens give them */
  colors: readonly [string, string];
  /** Where the fade starts and ends (0–1); defaults to the whole height */
  locations?: readonly [number, number];
};

const parse = (c: string): [number, number, number, number] => {
  if (c === 'transparent') return [0, 0, 0, 0];
  if (c.startsWith('#')) {
    const h = c.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const m = c.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 1];
  return [m[0], m[1], m[2], m[3] ?? 1];
};

// Positions along the fade, and how far the colour has travelled at each (an ease-in-out curve)
const STOPS = [0, 0.19, 0.34, 0.47, 0.565, 0.65, 0.73, 0.802, 0.861, 0.91, 0.952, 0.982, 1];
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * A fade with no visible edge. A plain two-stop gradient changes opacity at a constant rate, which
 * the eye reads as a hard line where it starts. This spreads the same two colours over many stops
 * along an ease curve. Same props as LinearGradient, with 2 colours.
 */
export function EasedGradient({ colors, locations = [0, 1], ...rest }: Props) {
  const stops = useMemo(() => {
    const [a, b] = [parse(colors[0]), parse(colors[1])];
    const [from, to] = locations;
    const cs = STOPS.map((s) => {
      const k = ease(s);
      const mix = a.map((v, i) => v + (b[i] - v) * k);
      return `rgba(${Math.round(mix[0])}, ${Math.round(mix[1])}, ${Math.round(mix[2])}, ${mix[3].toFixed(3)})`;
    });
    return { colors: cs as unknown as readonly [string, string, ...string[]], locations: STOPS.map((s) => from + (to - from) * s) as unknown as readonly [number, number, ...number[]] };
  }, [colors, locations]);
  return <LinearGradient {...rest} colors={stops.colors} locations={stops.locations} />;
}
