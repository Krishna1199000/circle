import React, { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { BlurView } from 'expo-blur';
import { useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { EasedGradient, Text, color, isSolidGlass, radius, space, themedStyles } from '@/ui';

/** Real nights out (Unsplash, see assets/vibes/CREDITS.txt), each with its own little caption. */
const SHOTS = [
  { source: require('../../../assets/vibes/rooftop.jpg'), caption: 'rooftop szn' },
  { source: require('../../../assets/vibes/concert.jpg'), caption: 'front row, obviously' },
  { source: require('../../../assets/vibes/holi.jpg'), caption: 'holi was unreal' },
  { source: require('../../../assets/vibes/cheers.jpg'), caption: 'one more round' },
  { source: require('../../../assets/vibes/sunset.jpg'), caption: 'find your people' },
];

const FADE_MS = 900;
const PUSH_MS = 14000;

/** One photo: fades in when it's up, and pushes in slowly (Ken Burns) the whole time it shows. */
function Shot({ source, on, reduce }: { source: number; on: boolean; reduce: boolean }) {
  const opacity = useSharedValue(on ? 1 : 0);
  const zoom = useSharedValue(1.04);
  useEffect(() => {
    opacity.set(withTiming(on ? 1 : 0, { duration: reduce ? 0 : FADE_MS, easing: Easing.inOut(Easing.quad) }));
    if (on && !reduce) {
      zoom.set(1.04);
      zoom.set(withTiming(1.16, { duration: PUSH_MS, easing: Easing.out(Easing.quad) }));
    }
  }, [on, reduce, opacity, zoom]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: zoom.get() }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />
    </Animated.View>
  );
}

const clear = (hex: string) => {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, 0)`;
};

/** How tall the photo is; the chat starts a little above its bottom edge, where it has faded out. */
export function useHeroHeight() {
  const { height } = useWindowDimensions();
  return Math.round(height * 0.34);
}

/**
 * Onboarding's top: one real photo, full-bleed, pushing in slowly and melting into the page. Each
 * answer brings the next photo, so the screen moves with you. It sits above the chat, so older
 * messages fade away under it as the conversation grows. When the keyboard is up it slides mostly
 * out of the way. With Reduce Motion the photo still changes, without the push-in.
 */
export function OnboardingHero({ step }: { step: number }) {
  const reduce = useReducedMotion();
  const h = useHeroHeight();
  const i = ((step % SHOTS.length) + SHOTS.length) % SHOTS.length;
  const { progress } = useReanimatedKeyboardAnimation();
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(progress.value, [0, 1], [0, -h * 0.55]) }],
    opacity: interpolate(progress.value, [0, 1], [1, 0.6]),
  }));
  const solid = isSolidGlass();
  return (
    <Animated.View style={[styles.hero, { height: h }, lift]} pointerEvents="none">
      {SHOTS.map((s, n) => (
        <Shot key={n} source={s.source} on={n === i} reduce={reduce} />
      ))}
      <EasedGradient colors={color.media.topFade} style={styles.topFade} />
      <EasedGradient colors={[clear(color.bg.base), color.bg.base]} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
      <Animated.View key={i} entering={reduce ? undefined : FadeIn.duration(500).delay(250)} exiting={reduce ? undefined : FadeOut.duration(200)} style={styles.tagWrap}>
        <View style={styles.tag}>
          {solid ? null : <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />}
          <View style={[StyleSheet.absoluteFill, styles.tagTint]} />
          <View style={styles.dot} />
          <Text variant="caption" style={styles.tagText} numberOfLines={1}>
            {SHOTS[i].caption}
          </Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  hero: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    backgroundColor: color.bg.base,
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '30%',
  },
  tagWrap: {
    position: 'absolute',
    left: space.xl - space.xs,
    bottom: '42%',
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  tagTint: {
    backgroundColor: color.media.scrim,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.accent.primary,
  },
  tagText: {
    color: color.media.text,
  },
}));
