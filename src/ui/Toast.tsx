import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { Text } from './Text';
import { color, hairline, radius, screenPadding, space, themedStyles } from './tokens';

type Tone = 'neutral' | 'danger' | 'success';

interface ToastState {
  message: string | null;
  tone: Tone;
  key: number;
  show: (message: string, tone?: Tone) => void;
  hide: () => void;
}

export const useToast = create<ToastState>((set) => ({
  message: null,
  tone: 'neutral',
  key: 0,
  show: (message, tone = 'neutral') => set((s) => ({ message, tone, key: s.key + 1 })),
  hide: () => set({ message: null }),
}));

/** Imperative helper for non-component code (mutations, realtime handlers). */
export const toast = (message: string, tone?: Tone) => useToast.getState().show(message, tone);

/** Mounted once at the root. */
export function ToastHost() {
  const { message, tone, key, hide } = useToast();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(hide, 3200);
    return () => clearTimeout(t);
  }, [message, key, hide]);

  if (!message) return null;

  return (
    <View pointerEvents="none" style={[styles.host, { top: insets.top + space.sm }]}>
      <Animated.View
        key={key}
        entering={FadeInUp.springify().damping(16).stiffness(220)}
        exiting={FadeOutUp.duration(180)}
        style={styles.toast}
        accessibilityLiveRegion="polite"
      >
        {tone !== 'neutral' ? (
          <View
            style={[styles.mark, { backgroundColor: tone === 'danger' ? color.state.danger : color.state.live }]}
          />
        ) : null}
        <Text variant="secondaryMedium" style={styles.text}>
          {message}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() => ({
  host: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
    alignItems: 'center',
    zIndex: 100,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.bg.elevated,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.accent.line,
    shadowColor: color.accent.primary,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
    paddingVertical: space.md,
    paddingHorizontal: space.xl,
  },
  mark: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  text: {
    flexShrink: 1,
  },
}));
