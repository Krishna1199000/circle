import { useCallback } from 'react';
import { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { motion } from './tokens';

export const spring = motion.spring;

/**
 * Curves. Never ease-in for UI: it starts slow, which reads as lag.
 * - out: things entering or responding (press, toast, fade-ins)
 * - inOut: something already on screen moving to a new place
 * - sheet: the iOS sheet curve, for panels sliding up from the edge
 */
export const ease = {
  out: Easing.bezier(0.23, 1, 0.32, 1),
  inOut: Easing.bezier(0.77, 0, 0.175, 1),
  sheet: Easing.bezier(0.32, 0.72, 0, 1),
};

/** Where a flick would come to rest (Apple's decay projection, not v²/2a). */
export function project(velocity: number, decelerationRate = 0.998) {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

/** Past an edge, follow the finger less and less instead of stopping dead. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55) {
  'worklet';
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/**
 * Press feedback on touch-down: a short ease-out scale (keep `to` at 0.94–0.98; this runs on
 * every tap, so it must be near-subliminal). Animates from the live value, so a quick
 * press-release-press never jumps. With Reduce Motion the scale becomes a gentle dim instead,
 * so there is still feedback, just no movement.
 */
export function usePressScale(to = 0.97) {
  const reduce = useReducedMotion();
  const pressed = useSharedValue(0);

  const onPressIn = useCallback(() => {
    pressed.set(withTiming(1, { duration: motion.duration.press, easing: ease.out }));
  }, [pressed]);

  const onPressOut = useCallback(() => {
    pressed.set(withTiming(0, { duration: motion.duration.fast, easing: ease.out }));
  }, [pressed]);

  const style = useAnimatedStyle(() => {
    const p = pressed.get();
    return reduce ? { opacity: 1 - p * 0.3 } : { transform: [{ scale: 1 - (1 - to) * p }] };
  });

  return { onPressIn, onPressOut, style };
}
