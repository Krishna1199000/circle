import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';

export interface NearbyPersonData {
  id: string;
  targetX: number; // final X relative to center (0, 0)
  targetY: number; // final Y relative to center (0, 0)
  startOffsetX: number; // initial offset when appearing
  startOffsetY: number;
}

interface NearbyPersonDotProps {
  person: NearbyPersonData;
  progress: Animated.Value; // 0 (hidden outside) -> 1 (settled at target)
  size?: number;
  color?: string;
}

/**
 * Step 3: Nearby People Dots
 * Anchored at center (0, 0) and translates to (targetX, targetY).
 * High-visibility styling with a vibrant blue core dot, white border, and halo aura.
 */
export default function NearbyPersonDot({
  person,
  progress,
  size = 10,
  color = '#2563EB', // vibrant royal blue
}: NearbyPersonDotProps) {
  const haloSize = size * 2.2;

  // Move from slightly outside to target coordinate
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [person.targetX + person.startOffsetX, person.targetX],
    extrapolate: 'clamp',
  });

  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [person.targetY + person.startOffsetY, person.targetY],
    extrapolate: 'clamp',
  });

  // Scale from 0.6 -> 1.0
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 1],
    extrapolate: 'clamp',
  });

  // Fade from 0 -> 1.0
  const opacity = progress.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [0, 0.8, 1],
    extrapolate: 'clamp',
  });

  return (
    <Animated.View
      style={[
        styles.container,
        {
          width: haloSize,
          height: haloSize,
          left: -haloSize / 2,
          top: -haloSize / 2,
          opacity,
          transform: [
            { translateX },
            { translateY },
            { scale },
          ],
        },
      ]}
    >
      {/* Outer location aura around person */}
      <View
        style={[
          styles.aura,
          {
            width: haloSize,
            height: haloSize,
            borderRadius: haloSize / 2,
          },
        ]}
      />

      {/* Core person dot */}
      <View
        style={[
          styles.dot,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
          },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aura: {
    position: 'absolute',
    backgroundColor: 'rgba(37, 99, 235, 0.16)',
    borderWidth: 1.5,
    borderColor: 'rgba(37, 99, 235, 0.32)',
  },
  dot: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 3,
  },
});
