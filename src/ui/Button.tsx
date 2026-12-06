import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from './Text';
import { Spinner } from './Spinner';
import { usePressScale } from './motion';
import { color, radius, space, themedStyles } from './tokens';
import { haptics } from '@/lib/haptics';

type Variant = 'primary' | 'brand' | 'secondary' | 'ghost';

interface ButtonProps {
  title: string;
  onPress: () => void;
  /**
   * primary = ink pill (white on night, black on day). brand = acid lime (send, join, pay).
   * secondary = soft fill. One primary or brand button per screen.
   */
  variant?: Variant;
  size?: 'lg' | 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  loading = false,
  disabled = false,
  icon,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const press = usePressScale(0.96);
  const inactive = disabled || loading;

  const handlePress = () => {
    if (inactive) return;
    if (variant === 'primary' || variant === 'brand') haptics.light();
    onPress();
  };

  const labelTone = disabled
    ? 'tertiary'
    : variant === 'primary'
      ? 'inverse'
      : variant === 'brand'
        ? 'onAccent'
        : variant === 'ghost'
          ? 'secondary'
          : 'primary';

  return (
    <Animated.View style={[press.style, style]}>
      <Pressable
        onPress={handlePress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: inactive, busy: loading }}
        style={[
          styles.base,
          size === 'lg' ? styles.lg : size === 'md' ? styles.md : styles.sm,
          variant === 'primary' && (disabled ? styles.disabled : styles.primary),
          variant === 'brand' && (disabled ? styles.disabled : styles.brand),
          variant === 'secondary' && styles.secondary,
          variant === 'ghost' && styles.ghost,
        ]}
      >
        {loading ? (
          <Spinner
            size={20}
            tint={variant === 'primary' ? color.text.inverse : variant === 'brand' ? color.accent.on : color.text.primary}
          />
        ) : (
          <View style={styles.content}>
            {icon}
            <Text variant="button" tone={labelTone} style={size === 'sm' ? styles.smLabel : undefined}>
              {title}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  base: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  lg: {
    minHeight: 54,
  },
  md: {
    minHeight: 44,
    paddingHorizontal: space.lg + space.xs,
  },
  sm: {
    minHeight: 34,
    paddingHorizontal: space.md + space.xs,
  },
  smLabel: {
    fontSize: 13,
    lineHeight: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  primary: {
    backgroundColor: color.text.primary,
  },
  brand: {
    backgroundColor: color.accent.primary,
  },
  disabled: {
    backgroundColor: color.fill.secondary,
  },
  secondary: {
    backgroundColor: color.fill.secondary,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
}));
