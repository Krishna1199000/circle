import React, { useCallback, useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, G, Image as SvgImage, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { color, font, radius, themedStyles } from '@/ui';
import type { ClubTable, FloorLayout, FloorShape, ShapeKind, TableState } from '@/types/clubs';

/** Drawing ink per part of the room. Soft fills, so tables (the things you book) stand out. */
function shapeInk(kind: ShapeKind): { fill: string; stroke: string; text: string } {
  switch (kind) {
    case 'stage':
    case 'dj':
      return { fill: color.sticker.pinkSoft, stroke: color.sticker.pink, text: color.sticker.pink };
    case 'dancefloor':
      return { fill: color.sticker.lilacSoft, stroke: color.sticker.lilac, text: color.sticker.lilac };
    case 'bar':
      return { fill: color.sticker.orangeSoft, stroke: color.sticker.orange, text: color.sticker.orange };
    case 'entry':
      return { fill: color.sticker.mintSoft, stroke: color.sticker.mint, text: color.sticker.mint };
    case 'lounge':
      return { fill: color.sticker.skySoft, stroke: color.sticker.sky, text: color.sticker.sky };
    case 'wall':
      return { fill: color.line.strong, stroke: color.line.strong, text: color.text.tertiary };
    default:
      return { fill: 'transparent', stroke: 'transparent', text: color.text.tertiary };
  }
}

function tableInk(state: TableState | undefined, selected: boolean) {
  if (selected) return { fill: color.accent.primary, stroke: color.accent.primary, text: color.accent.on, seat: color.accent.primary };
  switch (state) {
    case 'yours':
      return { fill: color.accent.soft, stroke: color.accent.text, text: color.accent.text, seat: color.accent.text };
    case 'taken':
      return { fill: color.fill.secondary, stroke: color.line.subtle, text: color.text.tertiary, seat: color.line.strong };
    case 'closed':
      return { fill: 'transparent', stroke: color.line.strong, text: color.text.tertiary, seat: color.line.subtle };
    default:
      return { fill: color.bg.elevated, stroke: color.text.secondary, text: color.text.primary, seat: color.text.secondary };
  }
}

const MAX_SEATS_DRAWN = 12;

/** Little chairs around a table, like seats on a cinema map: you can see how big it is at a glance. */
function seatsFor(t: Pick<ClubTable, 'shape' | 'w' | 'h' | 'seats_max'>) {
  const n = Math.min(t.seats_max, MAX_SEATS_DRAWN);
  const r = Math.max(3, Math.min(t.w, t.h) * 0.09);
  const out: { x: number; y: number; r: number }[] = [];
  if (t.shape === 'round') {
    const R = Math.min(t.w, t.h) / 2 + r * 1.7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      out.push({ x: t.w / 2 + Math.cos(a) * R, y: t.h / 2 + Math.sin(a) * R, r });
    }
  } else {
    const top = Math.ceil(n / 2);
    const bottom = n - top;
    const row = (count: number, y: number) => {
      for (let i = 0; i < count; i++) out.push({ x: ((i + 0.5) / count) * t.w, y, r });
    };
    row(top, -r * 1.7);
    row(bottom, t.h + r * 1.7);
  }
  return out;
}

export function FloorShapeView({ s, outline }: { s: FloorShape; outline?: boolean }) {
  const ink = shapeInk(s.kind);
  const size = Math.max(11, Math.min(22, Math.min(s.w, s.h) * 0.28));
  return (
    <G>
      {s.kind !== 'label' ? (
        <Rect
          x={s.x}
          y={s.y}
          width={s.w}
          height={s.h}
          rx={s.kind === 'wall' ? 2 : 10}
          fill={ink.fill}
          stroke={outline ? color.accent.text : ink.stroke}
          strokeWidth={outline ? 3 : 1.5}
          strokeOpacity={outline ? 1 : 0.6}
          strokeDasharray={s.kind === 'dancefloor' && !outline ? '6 6' : undefined}
        />
      ) : outline ? (
        <Rect x={s.x} y={s.y} width={s.w} height={s.h} rx={6} fill="transparent" stroke={color.accent.text} strokeWidth={2} />
      ) : null}
      {s.label && s.kind !== 'wall' ? (
        <SvgText
          x={s.x + s.w / 2}
          y={s.y + s.h / 2 + size * 0.35}
          fontSize={size}
          fontFamily={font.displayBold}
          fill={ink.text}
          textAnchor="middle"
        >
          {s.label.toUpperCase()}
        </SvgText>
      ) : null}
    </G>
  );
}

export function FloorTableView({
  t,
  state,
  selected,
  outline,
}: {
  t: Pick<ClubTable, 'label' | 'shape' | 'x' | 'y' | 'w' | 'h' | 'seats_max' | 'kind'>;
  state?: TableState;
  selected?: boolean;
  outline?: boolean;
}) {
  const ink = tableInk(state, !!selected);
  const size = Math.max(11, Math.min(24, Math.min(t.w, t.h) * 0.34));
  const seats = seatsFor(t);
  return (
    <G x={t.x} y={t.y}>
      {seats.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={p.r} fill={state === 'closed' ? 'transparent' : ink.seat} stroke={ink.seat} strokeWidth={1} opacity={0.85} />
      ))}
      {t.shape === 'round' ? (
        <Circle
          cx={t.w / 2}
          cy={t.h / 2}
          r={Math.min(t.w, t.h) / 2}
          fill={ink.fill}
          stroke={outline ? color.accent.text : ink.stroke}
          strokeWidth={outline || selected ? 3 : 1.5}
          strokeDasharray={state === 'closed' ? '4 4' : undefined}
        />
      ) : (
        <Rect
          width={t.w}
          height={t.h}
          rx={t.kind === 'booth' ? 16 : 8}
          fill={ink.fill}
          stroke={outline ? color.accent.text : ink.stroke}
          strokeWidth={outline || selected ? 3 : 1.5}
          strokeDasharray={state === 'closed' ? '4 4' : undefined}
        />
      )}
      {t.kind === 'vip' ? (
        <Line x1={t.w * 0.3} x2={t.w * 0.7} y1={t.h * 0.22} y2={t.h * 0.22} stroke={ink.text} strokeWidth={2} strokeLinecap="round" />
      ) : null}
      {state === 'taken' ? (
        <Line x1={t.w * 0.25} y1={t.h * 0.75} x2={t.w * 0.75} y2={t.h * 0.25} stroke={color.text.tertiary} strokeWidth={1.5} />
      ) : (
        <SvgText x={t.w / 2} y={t.h / 2 + size * 0.36} fontSize={size} fontFamily={font.sansBold} fill={ink.text} textAnchor="middle">
          {t.label}
        </SvgText>
      )}
    </G>
  );
}

type MapTable = Pick<ClubTable, 'id' | 'label' | 'shape' | 'x' | 'y' | 'w' | 'h' | 'seats_max' | 'kind'> & { state?: TableState };

interface FloorMapProps {
  layout: Pick<FloorLayout, 'width' | 'height' | 'shapes' | 'background'>;
  tables: MapTable[];
  selectedId?: string | null;
  onPressTable?: (id: string) => void;
  /** Show the uploaded floor-plan photo faintly underneath. */
  showBackground?: boolean;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 3.5;
const SPRING = { damping: 20, stiffness: 180 };

/**
 * The club from above, like a cinema seat map: pinch to zoom, drag to look around, tap a table.
 * Tap hit-testing is done here in canvas units (not per SVG element) so it works while zoomed.
 */
export function FloorMap({ layout, tables, selectedId, onPressTable, showBackground }: FloorMapProps) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  // Dragging only pans once zoomed in; at 1× a drag scrolls the screen as usual
  const [zoomed, setZoomed] = useState(false);
  const aspect = layout.height / layout.width;

  const scale = useSharedValue(1);
  const startScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setBox({ w, h: w * aspect });
  };

  const hit = useCallback(
    (sx: number, sy: number, s: number, ox: number, oy: number) => {
      if (!onPressTable || box.w === 0) return;
      const cx = box.w / 2;
      const cy = box.h / 2;
      const k = layout.width / box.w;
      const x = (cx + (sx - cx - ox) / s) * k;
      const y = (cy + (sy - cy - oy) / s) * k;
      const pad = 10; // generous fingers
      // Smallest table under the finger wins (a table drawn inside a VIP area)
      const under = tables
        .filter((t) => x >= t.x - pad && x <= t.x + t.w + pad && y >= t.y - pad && y <= t.y + t.h + pad)
        .sort((a, b) => a.w * a.h - b.w * b.h)[0];
      if (under) onPressTable(under.id);
    },
    [box, layout.width, onPressTable, tables],
  );

  const clampPan = (s: number, v: number, extent: number) => {
    'worklet';
    const max = ((s - 1) * extent) / 2;
    return Math.min(max, Math.max(-max, v));
  };

  const pinch = Gesture.Pinch()
    .onStart(() => {
      startScale.value = scale.value;
    })
    .onUpdate((e) => {
      scale.value = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM * 0.9, startScale.value * e.scale));
    })
    .onEnd(() => {
      const s = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale.value));
      scale.value = withSpring(s, SPRING);
      scheduleOnRN(setZoomed, s > 1.01);
      tx.value = withSpring(clampPan(s, tx.value, box.w), SPRING);
      ty.value = withSpring(clampPan(s, ty.value, box.h), SPRING);
    });

  const pan = Gesture.Pan()
    .enabled(zoomed)
    .minDistance(8)
    .minPointers(1)
    .onStart(() => {
      startX.value = tx.value;
      startY.value = ty.value;
    })
    .onUpdate((e) => {
      tx.value = clampPan(scale.value, startX.value + e.translationX, box.w);
      ty.value = clampPan(scale.value, startY.value + e.translationY, box.h);
    });

  const tap = Gesture.Tap()
    .maxDuration(400)
    .onEnd((e, ok) => {
      if (ok) scheduleOnRN(hit, e.x, e.y, scale.value, tx.value, ty.value);
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      const isZoomed = scale.value > 1.2;
      scale.value = withSpring(isZoomed ? 1 : 2, SPRING);
      scheduleOnRN(setZoomed, !isZoomed);
      tx.value = withSpring(0, SPRING);
      ty.value = withSpring(0, SPRING);
    });

  const gesture = Gesture.Exclusive(doubleTap, Gesture.Simultaneous(pinch, pan), tap);

  const zoomStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    <View style={styles.frame} onLayout={onLayout}>
      <GestureDetector gesture={gesture}>
        <View style={{ height: box.h || undefined, aspectRatio: box.h ? undefined : 1 / aspect }}>
          <Animated.View style={[styles.fill, zoomStyle]}>
            {box.w > 0 ? (
              <Svg width={box.w} height={box.h} viewBox={`0 0 ${layout.width} ${layout.height}`}>
                {showBackground && layout.background ? (
                  <SvgImage href={{ uri: layout.background }} x={0} y={0} width={layout.width} height={layout.height} opacity={0.18} preserveAspectRatio="xMidYMid meet" />
                ) : null}
                {layout.shapes.map((s) => (
                  <FloorShapeView key={s.id} s={s} />
                ))}
                {tables.map((t) => (
                  <FloorTableView key={t.id} t={t} state={t.state} selected={t.id === selectedId} />
                ))}
              </Svg>
            ) : null}
          </Animated.View>
        </View>
      </GestureDetector>
    </View>
  );
}

/** Key for the map: what the colours mean. */
export const TABLE_STATES: { state: TableState; label: string }[] = [
  { state: 'open', label: 'Available' },
  { state: 'taken', label: 'Booked' },
  { state: 'yours', label: 'Yours' },
];

const styles = themedStyles(() => ({
  frame: {
    borderRadius: radius.lg,
    overflow: 'hidden' as const,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  fill: {
    flex: 1,
  },
}));
