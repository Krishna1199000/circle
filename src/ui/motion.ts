import { useCallback } from 'react';
import { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { motion } from './tokens';

export const spring = motion.spring;

/** Subtle press feedback: scales to `to` with the house spring. Respects Reduce Motion. */
export function usePressScale(to = 0.98) {
  const reduce = useReducedMotion();
  const scale = useSharedValue(1);

  const onPressIn = useCallback(() => {
    if (!reduce) scale.value = withSpring(to, spring);
  }, [reduce, to, scale]);

  const onPressOut = useCallback(() => {
    if (!reduce) scale.value = withSpring(1, spring);
  }, [reduce, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return { onPressIn, onPressOut, style };
}
