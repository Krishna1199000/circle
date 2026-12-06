import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Text } from './Text';
import { color, hairline, motion, radius, space, themedStyles } from './tokens';
import { haptics } from '@/lib/haptics';

interface ToggleRowProps {
  title: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

const TRACK_W = 50;
const KNOB = 24;

export function ToggleRow({ title, description, value, onChange, disabled }: ToggleRowProps) {
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: withSpring(value ? TRACK_W - KNOB - 4 : 0, motion.spring) }],
    backgroundColor: value ? color.accent.on : color.text.tertiary,
  }));

  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={title}
      style={styles.row}
    >
      <View style={styles.text}>
        <Text variant="body">{title}</Text>
        {description ? (
          <Text variant="caption" tone="tertiary">
            {description}
          </Text>
        ) : null}
      </View>
      <View style={[styles.track, value && styles.trackOn]}>
        <Animated.View style={[styles.knob, knob]} />
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.lg,
  },
  text: {
    flex: 1,
    gap: space.xs,
  },
  track: {
    width: TRACK_W,
    height: KNOB + 4,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
    padding: 2,
    justifyContent: 'center',
  },
  trackOn: {
    backgroundColor: color.accent.primary,
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
  },
}));
