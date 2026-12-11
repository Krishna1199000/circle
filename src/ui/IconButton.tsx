import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { Icon, IconName } from './icons';
import { usePressScale } from './motion';
import { color, hairline, hitSlop, radius, themedStyles } from './tokens';

interface IconButtonProps {
  name: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  size?: number;
  tint?: string;
  /** Hairline ring around the icon. */
  outlined?: boolean;
  disabled?: boolean;
}

export function IconButton({
  name,
  onPress,
  accessibilityLabel,
  size = 22,
  tint,
  outlined,
  disabled,
}: IconButtonProps) {
  const press = usePressScale(0.94);
  return (
    <Animated.View style={press.style}>
      <Pressable
        // No haptic: icons are back/close/more, taps that happen all day. Haptics are kept for
        // moments that mean something (send, accept, select), or people learn to ignore them.
        onPress={onPress}
        pressRetentionOffset={16}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        hitSlop={hitSlop}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[styles.base, outlined && styles.outlined, disabled && styles.disabled]}
      >
        <Icon name={name} size={size} color={tint} />
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  base: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlined: {
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  disabled: {
    opacity: 0.35,
  },
}));
