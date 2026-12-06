import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { Colors } from '../constants/theme';

interface LocationPulseProps {
  opacity: Animated.Value;
  scale: Animated.Value;
  pulseScale?: Animated.Value;
  pulseOpacity?: Animated.Value;
  size?: number;
  color?: string;
}

/**
 * Step 1: Center Point ("YOU")
 * Anchored directly at (0, 0) of the center container.
 * Bold, prominent royal blue center point with smooth location aura.
 */
export default function LocationPulse({
  opacity,
  scale,
  pulseScale,
  pulseOpacity,
  size = 12,
  color = '#2563EB', // vibrant blue
}: LocationPulseProps) {
  const haloSize = size * 2.8;

  return (
    <View style={styles.origin}>
      {/* Outer location radar pulse */}
      {pulseScale && pulseOpacity && (
        <Animated.View
          style={[
            styles.pulseRing,
            {
              width: haloSize,
              height: haloSize,
              borderRadius: haloSize / 2,
              left: -haloSize / 2,
              top: -haloSize / 2,
              opacity: pulseOpacity,
              transform: [{ scale: pulseScale }],
            },
          ]}
        />
      )}

      {/* Center user dot ("YOU") */}
      <Animated.View
        style={[
          styles.centerDot,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
            left: -size / 2,
            top: -size / 2,
            opacity,
            transform: [{ scale }],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  origin: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  },
  pulseRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(37, 99, 235, 0.45)',
    backgroundColor: 'rgba(37, 99, 235, 0.1)',
  },
  centerDot: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
});
