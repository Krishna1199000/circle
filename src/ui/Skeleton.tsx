import React, { useEffect } from 'react';
import { DimensionValue, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { color, radius, space, themedStyles } from './tokens';

interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  round?: boolean;
  corner?: number;
  /** Fill the parent (for image placeholders). */
  fill?: boolean;
}

/** A calm grey pulse for content that has a known shape (rows, cards). Waits use Spinner. */
export function Skeleton({ width = '100%', height = 14, round, corner = radius.sm, fill }: SkeletonProps) {
  const reduce = useReducedMotion();
  const opacity = useSharedValue(0.5);

  useEffect(() => {
    if (reduce) return;
    opacity.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [reduce, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[
        styles.block,
        fill ? StyleSheet.absoluteFill : { width, height, borderRadius: round ? height / 2 : corner },
        style,
      ]}
    />
  );
}

/**
 * Skeleton for a person row (avatar + two lines). `dense` matches the chat list row
 * (12pt padding) so rows don't shrink when the real ones arrive.
 */
export function SkeletonPersonRow({ dense = false }: { dense?: boolean }) {
  return (
    <View style={[styles.row, dense && styles.dense]}>
      <Skeleton width={56} height={56} round />
      <View style={styles.lines}>
        <Skeleton width="45%" height={16} />
        <Skeleton width="70%" height={12} />
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  block: {
    backgroundColor: color.bg.elevated,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.lg,
  },
  dense: {
    gap: space.md,
    paddingVertical: space.md,
  },
  lines: {
    flex: 1,
    gap: space.sm,
  },
}));
