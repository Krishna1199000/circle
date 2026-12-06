import React, { useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';

const COLORS = ['#2563EB', '#60A5FA', '#F472B6', '#A855F7', '#FBBF24', '#34D399', '#F43F5E'];

interface Particle {
  color: string;
  width: number;
  height: number;
  round: boolean;
  xs: number[];
  ys: number[];
  spin: number;
}

const STEPS = [0, 0.25, 0.5, 0.75, 1];

function makeParticles(count: number, spread: number): Particle[] {
  return Array.from({ length: count }, (_, i) => {
    // Mostly upward fan, then gravity pulls everything down
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
    const velocity = spread * (0.55 + Math.random() * 0.6);
    const gravity = spread * (1.3 + Math.random() * 0.5);
    const round = i % 3 === 0;
    return {
      color: COLORS[i % COLORS.length],
      width: round ? 8 : 6,
      height: round ? 8 : 12,
      round,
      xs: STEPS.map((t) => Math.cos(angle) * velocity * t),
      ys: STEPS.map((t) => Math.sin(angle) * velocity * t + gravity * t * t),
      spin: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540),
    };
  });
}

interface ConfettiBurstProps {
  /** Change this value to fire a new burst */
  trigger: number;
  count?: number;
  spread?: number;
  delay?: number;
}

/**
 * A single-origin confetti burst. Place it absolutely where the burst should start.
 */
export default function ConfettiBurst({ trigger, count = 36, spread = 220, delay = 0 }: ConfettiBurstProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const particles = useMemo(() => makeParticles(count, spread), [trigger, count, spread]);

  useEffect(() => {
    if (trigger <= 0) return;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 1500,
      delay,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [trigger]);

  if (trigger <= 0) return null;

  return (
    <View style={styles.origin} pointerEvents="none">
      {particles.map((p, i) => (
        <Animated.View
          key={`${trigger}-${i}`}
          style={{
            position: 'absolute',
            width: p.width,
            height: p.height,
            borderRadius: p.round ? p.width / 2 : 2,
            backgroundColor: p.color,
            opacity: progress.interpolate({ inputRange: [0, 0.05, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateX: progress.interpolate({ inputRange: STEPS, outputRange: p.xs }) },
              { translateY: progress.interpolate({ inputRange: STEPS, outputRange: p.ys }) },
              {
                rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  origin: {
    position: 'absolute',
    width: 1,
    height: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
