import React from 'react';
import { Pressable } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from './Text';
import { usePressScale } from './motion';
import { AccentFill, GlassFill, glow } from './Liquid';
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
  const press = usePressScale(0.97);

  // Selected: solid violet. Not selected: frosted glass.
  const content = (
    <>
      {selected ? <AccentFill corner={radius.full} /> : <GlassFill corner={radius.full} />}
      <Text variant={size === 'sm' ? 'caption' : 'secondaryMedium'} tone={selected ? 'onAccent' : 'primary'} style={size === 'sm' ? styles.smText : undefined}>
        {label}
      </Text>
    </>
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
        // Small chips are 32pt tall: stretch the touch area to the 44pt minimum without growing them
        hitSlop={size === 'sm' ? 6 : 1}
        pressRetentionOffset={16}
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
  selected: glow('soft'),
  disabled: {
    opacity: 0.4,
  },
}));
