import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';

interface ConnectionLineProps {
  targetX: number;
  targetY: number;
  progress: Animated.Value; // 0 (at center) -> 1 (reaches person)
  masterOpacity?: Animated.Value;
  color?: string;
  strokeWidth?: number;
}

/**
 * Step 4: Connection Lines
 * Subtle, visible lines extending outward from (0, 0) to (targetX, targetY).
 */
export default function ConnectionLine({
  targetX,
  targetY,
  progress,
  masterOpacity,
  color = 'rgba(37, 99, 235, 0.45)', // clearly visible blue line
  strokeWidth = 1.8,
}: ConnectionLineProps) {
  // Distance from center
  const length = Math.sqrt(targetX * targetX + targetY * targetY);

  // Rotation angle in degrees
  const angleRad = Math.atan2(targetY, targetX);
  const angleDeg = `${(angleRad * 180) / Math.PI}deg`;

  // Scale from center outward
  const scaleX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  // Keep left edge pinned at center (0, 0) as it scales
  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-length / 2, 0],
    extrapolate: 'clamp',
  });

  const baseOpacity = progress.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0.35, 0.65],
    extrapolate: 'clamp',
  });

  const lineOpacity = masterOpacity
    ? Animated.multiply(baseOpacity, masterOpacity)
    : baseOpacity;

  return (
    <View
      style={[
        styles.anchor,
        {
          transform: [{ rotate: angleDeg }],
        },
      ]}
    >
      <Animated.View
        style={[
          styles.line,
          {
            width: length,
            height: strokeWidth,
            backgroundColor: color,
            left: 0,
            top: -strokeWidth / 2,
            opacity: lineOpacity,
            transform: [
              { translateX },
              { scaleX },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  },
  line: {
    position: 'absolute',
    borderRadius: 1,
  },
});
