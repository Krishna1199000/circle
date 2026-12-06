import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';

interface CircleRadiusProps {
  scale: Animated.Value;
  opacity: Animated.Value;
  radius?: number; // target radius in px
  color?: string;
  strokeWidth?: number;
}

/**
 * Step 2: Location Ring / Radius
 * Represents the user's nearby perimeter, anchored at (0, 0).
 * Expands cleanly from center outward with clear blue stroke.
 */
export default function CircleRadius({
  scale,
  opacity,
  radius = 105,
  color = 'rgba(37, 99, 235, 0.45)', // clearly visible blue
  strokeWidth = 2,
}: CircleRadiusProps) {
  const diameter = radius * 2;

  return (
    <Animated.View
      style={[
        styles.ring,
        {
          width: diameter,
          height: diameter,
          borderRadius: radius,
          borderWidth: strokeWidth,
          borderColor: color,
          left: -radius,
          top: -radius,
          opacity,
          transform: [{ scale }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    backgroundColor: 'rgba(37, 99, 235, 0.035)',
  },
});
