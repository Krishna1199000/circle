import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { color, space, themedStyles } from './tokens';

function Dot({ index, tint }: { index: number; tint: string }) {
  const reduce = useReducedMotion();
  const opacity = useSharedValue(0.3);

  useEffect(() => {
    if (reduce) {
      opacity.value = 0.7;
      return;
    }
    opacity.value = withDelay(
      index * 160,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.3, { duration: 420, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      ),
    );
  }, [reduce, index, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: tint }, style]} />;
}

/** Quiet three-dot pulse. Used for typing and in-button loading — never a spinner. */
export function LoadingDots({ tint = color.text.secondary }: { tint?: string }) {
  return (
    <View style={styles.row} accessibilityLabel="Loading">
      <Dot index={0} tint={tint} />
      <Dot index={1} tint={tint} />
      <Dot index={2} tint={tint} />
    </View>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
}));
