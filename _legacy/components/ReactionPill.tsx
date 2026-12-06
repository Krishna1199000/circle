import React, { useEffect, useRef, useState } from 'react';
import { Text, StyleSheet, Animated, Easing } from 'react-native';
import { Colors, Typography, Spacing, Radii } from '../constants/theme';

/**
 * A small pill that "answers back" to the user.
 * When the text changes it flips out and springs back in with the new message.
 */
export default function ReactionPill({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  const anim = useRef(new Animated.Value(0)).current;
  const isFirst = useRef(true);
  const latest = useRef(text);
  latest.current = text;

  useEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      Animated.spring(anim, { toValue: 1, friction: 6, tension: 90, delay: 500, useNativeDriver: true }).start();
      return;
    }
    if (text === shown) return;
    Animated.timing(anim, {
      toValue: 0,
      duration: 120,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      setShown(latest.current);
      Animated.spring(anim, { toValue: 1, friction: 5, tension: 110, useNativeDriver: true }).start();
    });
  }, [text]);

  return (
    <Animated.View
      style={[
        styles.pill,
        {
          opacity: anim,
          transform: [
            { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
          ],
        },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.text}>{shown}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    marginTop: Spacing.md,
    backgroundColor: Colors.accentMuted,
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.18)',
    borderRadius: Radii.full,
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
  },
  text: {
    color: Colors.accentDark,
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
});
