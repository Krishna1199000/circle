import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, Typography, Spacing, Radii } from '../constants/theme';
import { haptics } from '../utils/haptics';

function Slot({ filled, index }: { filled: boolean; index: number }) {
  const anim = useRef(new Animated.Value(filled ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: filled ? 1 : 0,
      friction: 4,
      tension: 160,
      useNativeDriver: true,
    }).start();
  }, [filled]);

  return (
    <View style={styles.slot} accessibilityLabel={`Pick ${index + 1} ${filled ? 'done' : 'to go'}`}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.slotFill, { opacity: anim, transform: [{ scale: anim }] }]}>
        <LinearGradient colors={Gradients.primary} style={StyleSheet.absoluteFill} />
        <Text style={styles.slotCheck}>✓</Text>
      </Animated.View>
    </View>
  );
}

/**
 * A row of circles that fill as the user reaches a minimum pick count,
 * with a success haptic the moment the goal is met.
 */
export default function GoalMeter({ count, goal }: { count: number; goal: number }) {
  const reached = count >= goal;
  const wasReached = useRef(reached);
  const glow = useRef(new Animated.Value(reached ? 1 : 0)).current;

  useEffect(() => {
    if (reached && !wasReached.current) haptics.success();
    wasReached.current = reached;
    Animated.timing(glow, { toValue: reached ? 1 : 0, duration: 300, useNativeDriver: false }).start();
  }, [reached]);

  const extra = count - goal;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          borderColor: glow.interpolate({
            inputRange: [0, 1],
            outputRange: [Colors.surfaceBorder, Colors.accentLight],
          }),
        },
      ]}
    >
      <View style={styles.slots}>
        {Array.from({ length: goal }, (_, i) => (
          <Slot key={i} index={i} filled={count > i} />
        ))}
      </View>
      <Text style={[styles.label, reached && styles.labelReached]}>
        {reached ? (extra > 0 ? `Unlocked · +${extra} bonus` : 'Unlocked!') : `${count} / ${goal} picked`}
      </Text>
    </Animated.View>
  );
}

const SLOT = 26;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1.5,
    borderRadius: Radii.full,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
  },
  slots: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  slot: {
    width: SLOT,
    height: SLOT,
    borderRadius: SLOT / 2,
    borderWidth: 2,
    borderColor: Colors.surfaceBorder,
    borderStyle: 'dashed',
    overflow: 'hidden',
  },
  slotFill: {
    borderRadius: SLOT / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotCheck: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '900',
  },
  label: {
    color: Colors.textSecondary,
    fontSize: Typography.size.sm,
    fontWeight: '700',
  },
  labelReached: {
    color: Colors.accentDark,
  },
});
