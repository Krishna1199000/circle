import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { color, themedStyles } from './tokens';

/** A violet arc spinning. For waits; typing uses LoadingDots and content uses Skeleton. */
export function Spinner({ size = 32, tint = color.text.secondary, stroke }: { size?: number; tint?: string; stroke?: number }) {
  const turn = useSharedValue(0);
  const w = stroke ?? Math.max(2, Math.round(size / 11));
  const r = (size - w) / 2;
  const c = 2 * Math.PI * r;

  useEffect(() => {
    turn.value = withRepeat(withTiming(1, { duration: 850, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(turn);
  }, [turn]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));

  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityLabel="Loading">
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={tint}
            strokeWidth={w}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c * 0.72} ${c}`}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Full-area loading state: one spinner, centred, nothing else. */
export function LoadingView() {
  return (
    <View style={styles.center}>
      <Spinner size={44} />
    </View>
  );
}

const styles = themedStyles(() => ({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.base,
  },
}));
