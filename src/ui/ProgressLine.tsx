import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { color, motion, themedStyles } from './tokens';

/** A thin progress line — no step numbers (claude.md §5). */
export function ProgressLine({ progress }: { progress: number }) {
  const reduce = useReducedMotion();
  const value = useSharedValue(progress);

  useEffect(() => {
    const clamped = Math.max(0, Math.min(1, progress));
    value.value = reduce ? clamped : withTiming(clamped, { duration: motion.duration.slow });
  }, [progress, reduce, value]);

  const fill = useAnimatedStyle(() => ({ width: `${value.value * 100}%` }));

  return (
    <View
      style={styles.track}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
    >
      <Animated.View style={[styles.fill, fill]} />
    </View>
  );
}

const styles = themedStyles(() => ({
  track: {
    height: 1,
    backgroundColor: color.line.subtle,
    overflow: 'hidden',
  },
  // Out of flow and childless, so animating its width lays nothing else out again
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: color.accent.primary,
  },
}));
