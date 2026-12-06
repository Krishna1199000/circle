import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';

const EMBLEM_IMAGE = require('../assets/circle_emblem.png');

interface CircleLogoProps {
  size?: number; // width of emblem
  symbolOnly?: boolean;
  style?: ViewStyle;
}

/**
 * Circle One Brand Logo
 * Displays the authentic interlocking circles emblem with clean margins and no cut-offs.
 * Contains no external or internal "Circle" text.
 */
export default function CircleLogo({
  size = 120,
  style,
}: CircleLogoProps) {
  // Aspect ratio: 478 x 335 (approx 1.427:1)
  const height = Math.round(size / 1.427);

  return (
    <View style={[styles.container, { width: size, height }, style]}>
      <Image
        source={EMBLEM_IMAGE}
        style={{ width: size, height }}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
