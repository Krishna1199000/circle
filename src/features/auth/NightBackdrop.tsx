import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { EasedGradient, color, font, themedStyles } from '@/ui';

const PHOTOS = [
  require('../../../assets/auth/night1.jpg'),
  require('../../../assets/auth/night2.jpg'),
  require('../../../assets/auth/night3.jpg'),
  require('../../../assets/auth/night4.jpg'),
  require('../../../assets/auth/night5.jpg'),
];

const HOLD_MS = 4200;
const FADE_MS = 1100;

/** One photo: fades in when it's up, and slowly pushes in (Ken Burns) while it's showing. */
function Slide({ source, on, reduce }: { source: number; on: boolean; reduce: boolean }) {
  const opacity = useSharedValue(on ? 1 : 0);
  const zoom = useSharedValue(1);
  useEffect(() => {
    opacity.set(withTiming(on ? 1 : 0, { duration: reduce ? 0 : FADE_MS, easing: Easing.inOut(Easing.quad) }));
    if (on && !reduce) {
      zoom.set(1);
      zoom.set(withTiming(1.14, { duration: HOLD_MS + FADE_MS * 2, easing: Easing.linear }));
    }
  }, [on, reduce, opacity, zoom]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get(), transform: [{ scale: zoom.get() }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={source} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Animated.View>
  );
}

/** A tilted strip of words sliding past forever, like a festival wristband. */
function Marquee({ words, speed, reverse, style }: { words: string; speed: number; reverse?: boolean; style?: object }) {
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!w || reduce) return;
    x.set(reverse ? -w : 0);
    x.set(withRepeat(withTiming(reverse ? 0 : -w, { duration: (w / speed) * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [w, reduce, reverse, speed, x]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  return (
    <View style={[styles.strip, style]} pointerEvents="none">
      <Animated.View style={[styles.stripRow, move]}>
        <Animated.Text onLayout={onLayout} style={styles.stripText} numberOfLines={1}>
          {words}
        </Animated.Text>
        <Animated.Text style={styles.stripText} numberOfLines={1}>
          {words}
        </Animated.Text>
      </Animated.View>
    </View>
  );
}

/**
 * The welcome screen's backdrop: real nights out (DJ booth, festival, confetti) cross-fading with a
 * slow push-in, two tilted word strips sliding in opposite directions, and a dark fade so the
 * buttons stay readable. With Reduce Motion it's one still photo.
 */
export function NightBackdrop() {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setI((n) => (n + 1) % PHOTOS.length), HOLD_MS);
    return () => clearInterval(t);
  }, [reduce]);

  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents="none">
      {PHOTOS.map((p, n) => (
        <Slide key={n} source={p} on={n === i} reduce={reduce} />
      ))}
      <EasedGradient colors={color.media.topFade} style={styles.topFade} />
      <Marquee words="CLUBS â€¢ GIGS â€¢ HOUSE PARTIES â€¢ ROOFTOPS â€¢ AFTERS â€¢ " speed={42} style={styles.stripA} />
      <Marquee words="WHO'S OUT TONIGHT? â€¢ WHO'S OUT TONIGHT? â€¢ " speed={30} reverse style={styles.stripB} />
      <EasedGradient colors={color.media.heavyFade} style={styles.bottomFade} />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    backgroundColor: color.media.bg,
    overflow: 'hidden',
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '22%',
  },
  bottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '72%',
  },
  strip: {
    position: 'absolute',
    left: -40,
    right: -40,
    height: 40,
    overflow: 'hidden',
  },
  stripA: {
    top: '26%',
    transform: [{ rotate: '-7deg' }],
    backgroundColor: color.accent.primary,
  },
  stripB: {
    top: '34%',
    transform: [{ rotate: '5deg' }],
    backgroundColor: color.media.text,
  },
  // Absolute, so the row can be wider than the screen (the words never wrap or cut off)
  stripRow: {
    position: 'absolute',
    left: 0,
    top: 6,
    flexDirection: 'row',
  },
  stripText: {
    fontFamily: font.black,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: 1,
    color: color.media.bg,
    flexShrink: 0,
  },
}));
