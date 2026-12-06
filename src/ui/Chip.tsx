import React from 'react';
import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from './Text';
import { usePressScale } from './motion';
import { color, font, radius, space, themedStyles } from './tokens';
import { haptics } from '@/lib/haptics';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  /** Multi-select chips use checkbox semantics; single-select use radio. */
  kind?: 'radio' | 'checkbox' | 'static';
  size?: 'md' | 'sm';
}

export function Chip({ label, selected = false, onPress, disabled, kind = 'radio', size = 'md' }: ChipProps) {
  const press = usePressScale(0.95);

  const content = (
    <Text variant={size === 'sm' ? 'caption' : 'secondaryMedium'} tone={selected ? 'inverse' : 'primary'} style={size === 'sm' ? styles.smText : undefined}>
      {label}
    </Text>
  );

  const shape = [styles.chip, size === 'sm' && styles.sm, selected && styles.selected];

  if (kind === 'static' || !onPress) {
    return <Animated.View style={shape}>{content}</Animated.View>;
  }

  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={() => {
          haptics.selection();
          onPress();
        }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={disabled}
        accessibilityRole={kind}
        accessibilityState={{ checked: selected, disabled }}
        style={[...shape, disabled && styles.disabled]}
      >
        {content}
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  chip: {
    minHeight: 42,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sm: {
    minHeight: 32,
    paddingHorizontal: space.md,
  },
  smText: {
    fontFamily: font.sansBold,
  },
  selected: {
    backgroundColor: color.text.primary,
  },
  disabled: {
    opacity: 0.4,
  },
}));
