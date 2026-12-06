import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GradientStops } from '../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface OrbSpec {
  size: number;
  top: number;
  left: number;
  colors: GradientStops;
  driftX: number;
  driftY: number;
  duration: number;
}

const ORBS: OrbSpec[] = [
  { size: 320, top: -120, left: -110, colors: ['#93C5FD', '#C4B5FD'], driftX: 40, driftY: 30, duration: 9000 },
  { size: 260, top: 180, left: SCREEN_WIDTH - 150, colors: ['#FBCFE8', '#BFDBFE'], driftX: -36, driftY: 44, duration: 11000 },
  { size: 300, top: 520, left: -140, colors: ['#A5F3FC', '#DDD6FE'], driftX: 50, driftY: -30, duration: 13000 },
];

function Orb({ spec, intensity }: { spec: OrbSpec; intensity: number }) {
  const drift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, {
          toValue: 1,
          duration: spec.duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(drift, {
          toValue: 0,
          duration: spec.duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const translateX = drift.interpolate({ inputRange: [0, 1], outputRange: [0, spec.driftX] });
  const translateY = drift.interpolate({ inputRange: [0, 1], outputRange: [0, spec.driftY] });
  const scale = drift.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.08, 1] });

  return (
    <Animated.View
      style={[
        styles.orb,
        {
          width: spec.size,
          height: spec.size,
          borderRadius: spec.size / 2,
          top: spec.top,
          left: spec.left,
          opacity: intensity,
          transform: [{ translateX }, { translateY }, { scale }],
        },
      ]}
    >
      <LinearGradient
        colors={spec.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

/**
 * Soft, slowly drifting gradient orbs behind a screen.
 * Gives flat white screens depth without competing with content.
 */
export default function AmbientBackground({ intensity = 0.35 }: { intensity?: number }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {ORBS.map((spec, i) => (
        <Orb key={i} spec={spec} intensity={intensity} />
      ))}
      {/* Frosted wash keeps the orbs soft and the text readable */}
      <View style={styles.wash} />
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: 'absolute',
    overflow: 'hidden',
  },
  wash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
});
