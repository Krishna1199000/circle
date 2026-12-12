import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { EasedGradient, color, font, themedStyles } from '@/ui';

/** Real photos (Unsplash, see assets/vibes/CREDITS.txt), each with a scribbled caption. */
type Print = { source: number; caption: string };

const NIGHTS: Print[] = [
  { source: require('../../../assets/vibes/holi.jpg'), caption: 'holi was unreal' },
  { source: require('../../../assets/vibes/concert.jpg'), caption: 'front row fr' },
  { source: require('../../../assets/vibes/rooftop.jpg'), caption: 'rooftop szn' },
  { source: require('../../../assets/vibes/cheers.jpg'), caption: 'one more round' },
  { source: require('../../../assets/vibes/sunset.jpg'), caption: 'the squad' },
];

const CAMPUS: Print[] = [
  { source: require('../../../assets/campus/grads.jpg'), caption: 'convo day!!' },
  { source: require('../../../assets/campus/table.jpg'), caption: 'canteen gang' },
  { source: require('../../../assets/campus/wall.jpg'), caption: 'free period' },
  { source: require('../../../assets/campus/squad.jpg'), caption: 'day ones' },
  { source: require('../../../assets/campus/quad.jpg'), caption: 'main quad' },
];

const SETS = { nights: NIGHTS, campus: CAMPUS };

// Where each print lands, scattered like a photo dump on a bedroom wall: x/y as shares of the
// screen (some hang off the edge), the tilt, and how it sways.
const SPOTS = [
  { x: -0.08, y: 0.05, tilt: -9, sway: 2.2, drift: 9, period: 7400, delay: 0 },
  { x: 0.56, y: 0.13, tilt: 8, sway: 1.8, drift: 11, period: 8600, delay: 250 },
  { x: 0.08, y: 0.39, tilt: 5, sway: 2.4, drift: 8, period: 9200, delay: 500 },
  { x: 0.6, y: 0.53, tilt: -7, sway: 1.6, drift: 10, period: 7900, delay: 750 },
  { x: -0.12, y: 0.73, tilt: 10, sway: 2, drift: 9, period: 8800, delay: 1000 },
];

function Polaroid({ print, spot, size, width, height, reduce }: { print: Print; spot: (typeof SPOTS)[number]; size: number; width: number; height: number; reduce: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    t.set(withDelay(spot.delay, withRepeat(withTiming(1, { duration: spot.period / 2, easing: Easing.inOut(Easing.sin) }), -1, true)));
    return () => cancelAnimation(t);
  }, [reduce, spot, t]);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (t.get() - 0.5) * spot.drift * 2 }, { rotate: `${spot.tilt + (t.get() - 0.5) * spot.sway * 2}deg` }],
  }));
  return (
    <Animated.View
      entering={reduce ? undefined : FadeIn.delay(120 + spot.delay / 2).duration(700)}
      style={[styles.print, { left: spot.x * width, top: spot.y * height, width: size }, style]}
      renderToHardwareTextureAndroid
      shouldRasterizeIOS
    >
      <Image source={print.source} style={{ width: size - 16, height: (size - 16) * 1.15 }} contentFit="cover" transition={0} />
      <Animated.Text style={styles.caption} numberOfLines={1} allowFontScaling={false}>
        {print.caption}
      </Animated.Text>
    </Animated.View>
  );
}

/** A tilted strip of words sliding past forever, like a festival wristband (same as Welcome's). */
function Strip({ words, top, tilt }: { words: string; top: `${number}%`; tilt: number }) {
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!w || reduce) return;
    x.set(0);
    x.set(withRepeat(withTiming(-w, { duration: (w / 34) * 1000, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(x);
  }, [w, reduce, x]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  return (
    <View style={[styles.strip, { top, transform: [{ rotate: `${tilt}deg` }] }]} pointerEvents="none">
      <Animated.View style={[styles.stripRow, move]}>
        <Animated.Text onLayout={onLayout} style={styles.stripText} numberOfLines={1} allowFontScaling={false}>
          {words}
        </Animated.Text>
        <Animated.Text style={styles.stripText} numberOfLines={1} allowFontScaling={false}>
          {words}
        </Animated.Text>
      </Animated.View>
    </View>
  );
}

/** The same colour with no opacity, so a fade into it never passes through grey. */
const clear = (hex: string) => {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, 0)`;
};

/**
 * A photo dump behind the screen: real photos as tilted polaroids with scribbled captions, gently
 * swaying, and a wristband strip of words sliding across. A wash of the page colour sits on top so
 * the chat stays easy to read, and the bottom fades out under the answers. Onboarding shows nights
 * out; Campus shows college life. With Reduce Motion everything holds still.
 */
export function OnboardingBackdrop({ set = 'nights', words = 'YOUR NIGHT  ✦  YOUR PEOPLE  ✦  WHO’S OUT TONIGHT  ✦  ' }: { set?: keyof typeof SETS; words?: string }) {
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const size = Math.round(Math.min(width * 0.5, 240));
  const prints = SETS[set];
  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents="none">
      {prints.map((p, i) => (
        <Polaroid key={i} print={p} spot={SPOTS[i % SPOTS.length]} size={size} width={width} height={height} reduce={reduce} />
      ))}
      <Strip words={words} top="31%" tilt={-6} />
      <View style={[StyleSheet.absoluteFill, styles.wash]} />
      <EasedGradient colors={[clear(color.bg.base), color.bg.base]} style={styles.bottomFade} />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    backgroundColor: color.bg.base,
    overflow: 'hidden',
  },
  print: {
    position: 'absolute',
    padding: 8,
    paddingBottom: 0,
    backgroundColor: color.media.text,
    borderRadius: 3,
    shadowColor: color.shadow,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  caption: {
    fontFamily: font.black,
    fontSize: 13,
    lineHeight: 30,
    letterSpacing: 0.2,
    color: color.media.bg,
    textAlign: 'center',
  },
  strip: {
    position: 'absolute',
    left: -40,
    right: -40,
    height: 38,
    overflow: 'hidden',
    backgroundColor: color.accent.primary,
  },
  stripRow: {
    position: 'absolute',
    left: 0,
    top: 5,
    flexDirection: 'row',
  },
  stripText: {
    fontFamily: font.black,
    fontSize: 21,
    lineHeight: 27,
    letterSpacing: 1,
    color: color.accent.on,
    flexShrink: 0,
  },
  // Photos stay vivid enough to feel real, the chat on top stays easy to read
  wash: {
    backgroundColor: color.bg.base,
    opacity: 0.58,
  },
  bottomFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '30%',
  },
}));
