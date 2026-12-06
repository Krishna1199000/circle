import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, GradientStops, Typography, Spacing } from '../constants/theme';

export interface OrbVibe {
  id: string;
  label: string;
  icon: string;
  color: string;
}

const ORB = 132;
const ORBIT_RADIUS = 96;
const EMPTY_STOPS: GradientStops = ['#CBD5E1', '#E2E8F0', '#F1F5F9'];

/**
 * A swirling "aura" whose colours are mixed from the vibes the user picks.
 * Picked emojis orbit around it.
 */
export default function VibeOrb({ vibes }: { vibes: OrbVibe[] }) {
  const swirl = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const isMounted = useRef(false);

  useEffect(() => {
    const loops = [
      Animated.loop(Animated.timing(swirl, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(Animated.timing(orbit, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true })),
      Animated.loop(
        Animated.sequence([
          Animated.timing(breathe, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(breathe, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      ),
    ];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, []);

  const signature = vibes.map((v) => v.id).join('|');
  useEffect(() => {
    if (!isMounted.current) {
      isMounted.current = true;
      return;
    }
    pop.setValue(0.82);
    Animated.spring(pop, { toValue: 1, friction: 3.5, tension: 140, useNativeDriver: true }).start();
  }, [signature]);

  const stops: GradientStops =
    vibes.length === 0
      ? EMPTY_STOPS
      : vibes.length === 1
        ? [vibes[0].color, '#FFFFFF', vibes[0].color]
        : (vibes.map((v) => v.color) as unknown as GradientStops);

  const glowColor = vibes[0]?.color ?? Colors.accentSoft;

  const swirlRotate = swirl.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const orbitRotate = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const counterRotate = orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] });
  const breatheScale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] });
  const haloScale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1.05, 1.3] });
  const haloOpacity = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.08] });

  return (
    <View style={styles.stage}>
      {/* Halo */}
      <Animated.View
        style={[
          styles.halo,
          { backgroundColor: glowColor, opacity: haloOpacity, transform: [{ scale: haloScale }] },
        ]}
      />

      {/* Orb */}
      <Animated.View
        style={[
          styles.orb,
          { shadowColor: glowColor, transform: [{ scale: Animated.multiply(breatheScale, pop) }] },
        ]}
      >
        <Animated.View style={[styles.swirl, { transform: [{ rotate: swirlRotate }] }]}>
          <LinearGradient colors={stops} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={styles.gloss} />
        <Text style={styles.orbText}>{vibes.length === 0 ? '?' : ''}</Text>
      </Animated.View>

      {/* Orbiting emojis */}
      <Animated.View style={[styles.orbit, { transform: [{ rotate: orbitRotate }] }]} pointerEvents="none">
        {vibes.map((v, i) => {
          const angle = (i / Math.max(vibes.length, 1)) * Math.PI * 2 - Math.PI / 2;
          return (
            <Animated.View
              key={v.id}
              style={[
                styles.satellite,
                {
                  transform: [
                    { translateX: Math.cos(angle) * ORBIT_RADIUS },
                    { translateY: Math.sin(angle) * ORBIT_RADIUS },
                    { rotate: counterRotate },
                  ],
                },
              ]}
            >
              <Text style={styles.satelliteText}>{v.icon}</Text>
            </Animated.View>
          );
        })}
      </Animated.View>

      <Text style={styles.caption} numberOfLines={1}>
        {vibes.length === 0 ? 'Your aura is waiting…' : vibes.map((v) => v.label).join('  ·  ')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    height: ORBIT_RADIUS * 2 + 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  halo: {
    position: 'absolute',
    width: ORB,
    height: ORB,
    borderRadius: ORB / 2,
  },
  orb: {
    width: ORB,
    height: ORB,
    borderRadius: ORB / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.9)',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 10,
    backgroundColor: Colors.surfaceElevated,
  },
  swirl: {
    position: 'absolute',
    width: ORB * 1.5,
    height: ORB * 1.5,
  },
  gloss: {
    position: 'absolute',
    top: 14,
    left: 28,
    width: ORB * 0.45,
    height: ORB * 0.22,
    borderRadius: ORB,
    backgroundColor: 'rgba(255,255,255,0.35)',
    transform: [{ rotate: '-20deg' }],
  },
  orbText: {
    color: Colors.textTertiary,
    fontSize: 44,
    fontWeight: '800',
  },
  orbit: {
    position: 'absolute',
    width: 1,
    height: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  satellite: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  satelliteText: {
    fontSize: 22,
  },
  caption: {
    position: 'absolute',
    bottom: 0,
    color: Colors.textPrimary,
    fontSize: Typography.size.sm,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});
