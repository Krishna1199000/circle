import React, { useEffect, useState } from "react";
import {
  LayoutChangeEvent,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { EasedGradient, color, font, themedStyles } from "@/ui";

type Orb = {
  id: string;
  tint: () => string;
  /** Size as a share of the screen width */
  size: number;
  /** Resting centre, as shares of the screen */
  x: number;
  y: number;
  /** How far it wanders, in shares of the screen width */
  dx: number;
  dy: number;
  /** One full drift there and back, ms */
  period: number;
  delay: number;
};

// Big soft lights that drift like a lava lamp in a dark club. Each takes its own slow path so
// the mix never repeats the same way twice.
const ORBS: Orb[] = [
  {
    id: "a",
    tint: () => color.sticker.pink,
    size: 1.25,
    x: 0.1,
    y: 0.12,
    dx: 0.28,
    dy: 0.18,
    period: 17000,
    delay: 0,
  },
  {
    id: "b",
    tint: () => color.accent.primary,
    size: 1.15,
    x: 0.95,
    y: 0.38,
    dx: -0.3,
    dy: 0.22,
    period: 21000,
    delay: 1200,
  },
  {
    id: "c",
    tint: () => color.sticker.lilac,
    size: 1.35,
    x: 0.25,
    y: 0.78,
    dx: 0.32,
    dy: -0.2,
    period: 19000,
    delay: 600,
  },
  {
    id: "d",
    tint: () => color.sticker.sky,
    size: 0.9,
    x: 0.85,
    y: 0.95,
    dx: -0.24,
    dy: -0.26,
    period: 23000,
    delay: 2000,
  },
];

function OrbView({
  orb,
  width,
  height,
  reduce,
  strength,
}: {
  orb: Orb;
  width: number;
  height: number;
  reduce: boolean;
  strength: number;
}) {
  const t = useSharedValue(0);
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    const half = orb.period / 2;
    const ease = Easing.inOut(Easing.sin);
    t.set(
      withDelay(
        orb.delay,
        withRepeat(withTiming(1, { duration: half, easing: ease }), -1, true),
      ),
    );
    pulse.set(
      withDelay(
        orb.delay,
        withRepeat(
          withSequence(
            withTiming(1.18, { duration: half * 0.8, easing: ease }),
            withTiming(0.92, { duration: half * 0.8, easing: ease }),
          ),
          -1,
          true,
        ),
      ),
    );
    return () => {
      cancelAnimation(t);
      cancelAnimation(pulse);
    };
  }, [reduce, orb, t, pulse]);

  const d = orb.size * width;
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: orb.x * width - d / 2 + orb.dx * width * t.get() },
      { translateY: orb.y * height - d / 2 + orb.dy * width * t.get() },
      { scale: pulse.get() },
    ],
  }));
  const id = `orb-${orb.id}`;
  return (
    <Animated.View style={[styles.orb, { width: d, height: d }, style]}>
      <Svg width={d} height={d}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={orb.tint()} stopOpacity={strength} />
            <Stop
              offset="0.45"
              stopColor={orb.tint()}
              stopOpacity={strength * 0.45}
            />
            <Stop offset="1" stopColor={orb.tint()} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={d} height={d} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** The same colour with no opacity, so a fade into it never passes through grey. */
const clear = (hex: string) => {
  const h = hex.replace("#", "");
  return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, 0)`;
};

/** Huge faint words sliding slowly behind everything. */
function Drift({
  words,
  speed,
  top,
  reverse,
}: {
  words: string;
  speed: number;
  top: string;
  reverse?: boolean;
}) {
  const reduce = useReducedMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!w || reduce) return;
    x.set(reverse ? -w : 0);
    x.set(
      withRepeat(
        withTiming(reverse ? 0 : -w, {
          duration: (w / speed) * 1000,
          easing: Easing.linear,
        }),
        -1,
        false,
      ),
    );
    return () => cancelAnimation(x);
  }, [w, reduce, reverse, speed, x]);
  const move = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }));
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  return (
    <View
      style={[styles.drift, { top: top as `${number}%` }]}
      pointerEvents="none"
    >
      <Animated.View style={[styles.driftRow, move]}>
        <Animated.Text
          onLayout={onLayout}
          style={styles.driftText}
          numberOfLines={1}
          allowFontScaling={false}
        >
          {words}
        </Animated.Text>
        <Animated.Text
          style={styles.driftText}
          numberOfLines={1}
          allowFontScaling={false}
        >
          {words}
        </Animated.Text>
      </Animated.View>
    </View>
  );
}

/**
 * Onboarding's backdrop: soft club lights drifting and breathing behind the chat, two giant
 * faint word strips gliding past, and a fade at the bottom so answers and chips stay crisp.
 * With Reduce Motion everything holds still.
 */
export function OnboardingBackdrop() {
  const reduce = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const strength = color.blur === "dark" ? 0.5 : 0.3;
  return (
    <View style={[StyleSheet.absoluteFill, styles.root]} pointerEvents="none">
      {ORBS.map((o) => (
        <OrbView
          key={o.id}
          orb={o}
          width={width}
          height={height}
          reduce={reduce}
          strength={strength}
        />
      ))}
      <Drift words="YOUR NIGHT  ✦  YOUR PEOPLE  ✦  " speed={18} top="20%" />
      <Drift words="WHO'S OUT TONIGHT  ✦  " speed={13} top="58%" reverse />
      <EasedGradient
        colors={[clear(color.bg.base), color.bg.base]}
        style={styles.bottomFade}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    backgroundColor: color.bg.base,
    overflow: "hidden",
  },
  orb: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  drift: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 120,
    overflow: "hidden",
  },
  driftRow: {
    position: "absolute",
    left: 0,
    top: 0,
    flexDirection: "row",
  },
  driftText: {
    fontFamily: font.black,
    fontSize: 92,
    lineHeight: 112,
    letterSpacing: -2,
    color: color.text.primary,
    opacity: 0.05,
    flexShrink: 0,
  },
  bottomFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "34%",
  },
}));
