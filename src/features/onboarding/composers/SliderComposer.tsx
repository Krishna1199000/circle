import React, { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Button, Text, color, hairline, motion, space, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import type { OnboardingQuestion } from '@/types/models';

interface Props {
  question: OnboardingQuestion;
  initial?: number;
  onSubmit: (value: number) => void;
}

const KNOB = 28;

/** Calm ↔ wild, 1–5. Drag or tap along a hairline; snaps to stops with the house spring. */
export function SliderComposer({ question, initial, onSubmit }: Props) {
  const min = question.meta.min ?? 1;
  const max = question.meta.max ?? 5;
  const stops = max - min + 1;
  const [value, setValue] = useState(initial ?? Math.ceil((min + max) / 2));
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const step = stops > 1 ? width / (stops - 1) : 0;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width - KNOB;
    setWidth(w);
    x.value = ((value - min) / (stops - 1)) * w;
  };

  const commit = (index: number) => {
    const next = min + index;
    if (next !== value) haptics.selection();
    setValue(next);
  };

  const snap = (px: number) => {
    'worklet';
    if (step <= 0) return;
    const index = Math.max(0, Math.min(stops - 1, Math.round(px / step)));
    x.value = withSpring(index * step, motion.spring);
    scheduleOnRN(commit, index);
  };

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      x.value = Math.max(0, Math.min(width, e.x - KNOB / 2));
    })
    .onEnd(() => snap(x.value));

  const tap = Gesture.Tap().onEnd((e) => snap(e.x - KNOB / 2));

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: x.value + KNOB / 2 }));

  const label = question.meta.labels?.[value - min] ?? String(value);

  return (
    <View style={styles.wrap}>
      <Text variant="h2" accessibilityLiveRegion="polite">
        {label}
      </Text>

      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          style={styles.area}
          onLayout={onLayout}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={`${question.meta.min_label} to ${question.meta.max_label}`}
          accessibilityValue={{ text: label }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            const next = Math.max(min, Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? 1 : -1)));
            setValue(next);
            x.value = withSpring((next - min) * step, motion.spring);
          }}
        >
          <View style={styles.track} />
          <Animated.View style={[styles.fill, fillStyle]} />
          {Array.from({ length: stops }, (_, i) => (
            <View key={i} style={[styles.tick, { left: KNOB / 2 + i * step - 2 }]} />
          ))}
          <Animated.View style={[styles.knob, knobStyle]} />
        </View>
      </GestureDetector>

      <View style={styles.ends}>
        <Text variant="caption" tone="tertiary">
          {question.meta.min_label}
        </Text>
        <Text variant="caption" tone="tertiary">
          {question.meta.max_label}
        </Text>
      </View>

      <Button title="Continue" variant="secondary" size="md" onPress={() => onSubmit(value)} />
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.lg,
  },
  area: {
    height: 44,
    justifyContent: 'center',
  },
  track: {
    position: 'absolute',
    left: KNOB / 2,
    right: KNOB / 2,
    height: hairline * 2,
    backgroundColor: color.line.strong,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: 1,
    backgroundColor: color.accent.primary,
  },
  tick: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.text.tertiary,
  },
  knob: {
    position: 'absolute',
    left: 0,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: color.text.primary,
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: -space.sm,
  },
}));
