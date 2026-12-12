import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

/**
 * Story / snap filters, Instagram style. Nothing is baked into the file: the app draws the filter
 * as blended colour layers over the photo or video, so it works the same for both, on every
 * platform, and costs nothing to apply.
 *
 * These colours grade a photo; they are not UI colours, so they live here and not in tokens.
 */
type Blend = NonNullable<ViewStyle['mixBlendMode']>;
interface Layer {
  color: string;
  blend: Blend;
  opacity: number;
}

export const FILTERS = [
  { key: null, name: 'Normal', layers: [] as Layer[] },
  {
    key: 'bright',
    name: 'Bright',
    layers: [
      { color: 'rgb(127,187,227)', blend: 'overlay', opacity: 0.28 },
      { color: 'rgb(255,255,255)', blend: 'soft-light', opacity: 0.18 },
    ],
  },
  { key: 'golden', name: 'Golden', layers: [{ color: 'rgb(255,153,51)', blend: 'soft-light', opacity: 0.5 }] },
  { key: 'ice', name: 'Ice', layers: [{ color: 'rgb(60,150,255)', blend: 'soft-light', opacity: 0.45 }] },
  {
    key: 'noir',
    name: 'Noir',
    layers: [
      { color: 'rgb(128,128,128)', blend: 'saturation', opacity: 1 },
      { color: 'rgb(0,0,0)', blend: 'soft-light', opacity: 0.35 },
    ],
  },
  {
    key: 'film',
    name: 'Film',
    layers: [
      { color: 'rgb(112,66,20)', blend: 'color', opacity: 0.42 },
      { color: 'rgb(255,236,210)', blend: 'screen', opacity: 0.12 },
    ],
  },
  {
    key: 'faded',
    name: 'Faded',
    layers: [
      { color: 'rgb(255,255,255)', blend: 'screen', opacity: 0.2 },
      { color: 'rgb(90,70,60)', blend: 'soft-light', opacity: 0.25 },
    ],
  },
  {
    key: 'club',
    name: 'Club',
    layers: [
      { color: 'rgb(255,60,130)', blend: 'soft-light', opacity: 0.4 },
      { color: 'rgb(30,10,80)', blend: 'multiply', opacity: 0.28 },
    ],
  },
] as const satisfies readonly { key: string | null; name: string; layers: readonly Layer[] }[];

export type FilterKey = Exclude<(typeof FILTERS)[number]['key'], null>;

export function filterIndex(key: string | null | undefined) {
  return Math.max(0, FILTERS.findIndex((f) => f.key === (key ?? null)));
}

/**
 * Draws a filter over whatever is behind it. Put it right after the photo/video, as a sibling in
 * the same box: the layers must not sit in a wrapper of their own, or they'd blend with the
 * (empty) wrapper instead of the picture.
 */
export function FilterLayer({ filter }: { filter: string | null | undefined }) {
  const f = FILTERS[filterIndex(filter)];
  return (
    <>
      {f.layers.map((l, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: l.color, opacity: l.opacity, mixBlendMode: l.blend }]}
        />
      ))}
    </>
  );
}
