import React, { useEffect, useRef, useState } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
  Easing,
  ViewStyle,
  TextStyle,
  ActivityIndicator,
  AccessibilityProps,
  LayoutChangeEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, Typography, Spacing, Radii } from '../constants/theme';
import { haptics } from '../utils/haptics';

interface PrimaryButtonProps extends AccessibilityProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}

/**
 * Gradient CTA with a periodic light sweep, press spring and haptic tap.
 * Pops briefly when it goes from disabled to enabled so users notice they can continue.
 */
export default function PrimaryButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  style,
  textStyle,
  ...accessibilityProps
}: PrimaryButtonProps) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const shimmer = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);

  const isDisabled = disabled || loading;
  const wasDisabled = useRef(isDisabled);

  useEffect(() => {
    if (isDisabled) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1800),
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isDisabled]);

  // Unlock pop
  useEffect(() => {
    if (wasDisabled.current && !isDisabled && !loading) {
      Animated.sequence([
        Animated.timing(scaleAnim, { toValue: 1.04, duration: 120, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }),
      ]).start();
    }
    wasDisabled.current = isDisabled;
  }, [isDisabled]);

  const handlePressIn = () => {
    haptics.light();
    Animated.spring(scaleAnim, {
      toValue: 0.96,
      useNativeDriver: true,
      speed: 50,
      bounciness: 4,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 30,
      bounciness: 10,
    }).start();
  };

  const shimmerX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, width + 120],
  });

  return (
    <Animated.View
      style={[
        { transform: [{ scale: scaleAnim }] },
        !isDisabled && styles.glow,
        style,
      ]}
    >
      <TouchableOpacity
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={isDisabled}
        activeOpacity={0.92}
        style={[styles.button, isDisabled && styles.buttonDisabled]}
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        role="button"
        accessibilityLabel={accessibilityProps.accessibilityLabel ?? title}
        {...accessibilityProps}
      >
        {!isDisabled || loading ? (
          <LinearGradient
            colors={Gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ) : null}

        {!isDisabled && width > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.shimmer, { transform: [{ translateX: shimmerX }, { skewX: '-20deg' }] }]}
          >
            <LinearGradient
              colors={Gradients.shimmer}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={Colors.white} size="small" />
        ) : (
          <Text style={[styles.text, isDisabled && styles.textDisabled, textStyle]}>
            {title}
          </Text>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    overflow: 'hidden',
    backgroundColor: Colors.accent,
  },
  glow: {
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 6,
    borderRadius: Radii.lg,
  },
  buttonDisabled: {
    backgroundColor: Colors.surfaceElevated,
  },
  shimmer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 80,
  },
  text: {
    color: Colors.white,
    fontSize: Typography.size.lg,
    fontWeight: '700',
    letterSpacing: Typography.letterSpacing.wide,
  },
  textDisabled: {
    color: Colors.textTertiary,
  },
});
