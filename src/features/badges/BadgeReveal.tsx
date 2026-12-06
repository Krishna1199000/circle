import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Badge, BadgeData, motion, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';

const SIZE = 64;
const SCALE = 1.75;
const SHEEN = ['rgba(200,169,106,0)', 'rgba(200,169,106,0.55)', 'rgba(200,169,106,0)'] as const;

/**
 * Badge earned (claude.md §4.6): a slow, elegant reveal — the medallion settles in,
 * then a single gold sweep passes across it (~900 ms). No confetti.
 */
export function BadgeReveal({ badge }: { badge: BadgeData }) {
  const reduce = useReducedMotion();
  const appear = useSharedValue(reduce ? 1 : 0);
  const sweep = useSharedValue(0);

  useEffect(() => {
    haptics.success();
    if (reduce) return;
    appear.value = withSpring(1, motion.spring);
    sweep.value = withDelay(350, withTiming(1, { duration: motion.duration.reveal, easing: Easing.inOut(Easing.cubic) }));
  }, [reduce, appear, sweep]);

  const medallion = useAnimatedStyle(() => ({
    opacity: appear.value,
    transform: [{ scale: SCALE * (0.92 + 0.08 * appear.value) }],
  }));
  const sheen = useAnimatedStyle(() => ({
    transform: [{ translateX: -SIZE + sweep.value * SIZE * 2 }, { rotate: '20deg' }],
    opacity: sweep.value > 0 && sweep.value < 1 ? 1 : 0,
  }));

  return (
    <View style={styles.stage}>
      <Animated.View style={medallion}>
        <View style={styles.clip}>
          <Badge badge={badge} size="shelf" />
          <View style={styles.sheenMask} pointerEvents="none">
            <Animated.View style={[styles.sheen, sheen]}>
              <LinearGradient colors={SHEEN} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() => ({
  stage: {
    height: SIZE * SCALE + 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clip: {
    alignItems: 'center',
  },
  sheenMask: {
    position: 'absolute',
    top: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    overflow: 'hidden',
  },
  sheen: {
    width: SIZE * 0.6,
    height: SIZE * 1.6,
    marginTop: -SIZE * 0.3,
  },
}));
