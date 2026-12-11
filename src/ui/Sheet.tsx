import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, LayoutChangeEvent, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { ease, project, rubberband } from './motion';
import { color, isSolidGlass, motion, radius, screenPadding, space, themedStyles } from './tokens';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

/** Until the panel is measured it waits this far below the screen. */
const OFFSCREEN = 800;
/** The panel runs this far past the bottom edge, so pulling it up never shows a gap under it. */
const UNDERHANG = 120;

/**
 * Bottom sheet over a blurred backdrop: a frosted panel lit violet from the top edge.
 *
 * Feel (Apple's fluid-interface rules): it slides up on the iOS sheet curve and leaves faster
 * than it came. A grab mid-animation continues from where the panel is, not from a target.
 * On release, the flick's momentum decides (a quick short flick closes, a slow long drag
 * doesn't), and the finger's velocity carries into the settle, so there's no seam.
 * Pulling up resists instead of stopping dead. The backdrop is derived from the panel's
 * position, so the two can never drift apart. With Reduce Motion it cross-fades instead.
 */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const solid = isSolidGlass();
  const [mounted, setMounted] = useState(visible);
  const translateY = useSharedValue(OFFSCREEN);
  const height = useSharedValue(OFFSCREEN);
  const fade = useSharedValue(0);
  const context = useSharedValue(0);
  const measured = useRef(false);

  // Latest onClose without rebuilding the gesture mid-drag
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const close = useCallback(() => closeRef.current(), []);
  const unmount = useCallback(() => {
    measured.current = false;
    setMounted(false);
  }, []);

  const open = useCallback(() => {
    if (reduce) {
      translateY.set(0);
      fade.set(withTiming(1, { duration: motion.duration.fast }));
    } else {
      fade.set(1);
      translateY.set(withTiming(0, { duration: motion.duration.base + 140, easing: ease.sheet }));
    }
  }, [reduce, translateY, fade]);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      // First open waits for the panel to be measured (onLayout); a re-open mid-close goes now
      if (measured.current) open();
    } else if (mounted) {
      const done = (finished?: boolean) => {
        'worklet';
        if (finished) scheduleOnRN(unmount);
      };
      if (reduce) fade.set(withTiming(0, { duration: motion.duration.fast }, done));
      else translateY.set(withTiming(height.get(), { duration: motion.duration.base - 20, easing: ease.out }, done));
    }
  }, [visible, mounted, reduce, open, unmount, fade, translateY, height]);

  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height - UNDERHANG;
    height.set(h);
    if (!measured.current) {
      measured.current = true;
      if (!reduce) translateY.set(h);
      if (visible) open();
    }
  };

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-10, 10])
        .onStart(() => {
          cancelAnimation(translateY);
          context.set(translateY.get());
        })
        .onUpdate((e) => {
          const next = context.get() + e.translationY;
          translateY.set(next >= 0 ? next : Math.max(rubberband(next, UNDERHANG + 40), -UNDERHANG));
        })
        .onEnd((e) => {
          const h = height.get();
          if (translateY.get() + project(e.velocityY) > h * 0.4) {
            translateY.set(
              withSpring(h, { ...motion.momentum, dampingRatio: 1, velocity: e.velocityY, overshootClamping: true }, (finished) => {
                if (finished) scheduleOnRN(close);
              }),
            );
          } else {
            translateY.set(withSpring(0, { ...motion.momentum, velocity: e.velocityY }));
          }
        }),
    [translateY, context, height, close],
  );

  const panelStyle = useAnimatedStyle(() => ({
    opacity: reduce ? fade.get() : 1,
    transform: [{ translateY: translateY.get() }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: reduce ? fade.get() : interpolate(translateY.get(), [0, height.get()], [1, 0], Extrapolation.CLAMP),
  }));

  if (!mounted) return null;

  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.flex}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          {solid ? null : <BlurView intensity={24} tint={color.blur} style={StyleSheet.absoluteFill} />}
          <View style={[StyleSheet.absoluteFill, styles.scrim]} />
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.anchor}
          pointerEvents="box-none"
        >
          <GestureDetector gesture={pan}>
            <Animated.View
              onLayout={onLayout}
              style={[styles.panel, { paddingBottom: insets.bottom + space.xl + UNDERHANG }, panelStyle]}
              accessibilityViewIsModal
            >
              {solid ? null : (
                <BlurView intensity={Platform.OS === 'ios' ? 75 : 50} tint={color.blur} style={StyleSheet.absoluteFill} />
              )}
              <View style={[StyleSheet.absoluteFill, styles.panelTint]} pointerEvents="none" />
              <LinearGradient colors={[color.accent.soft, 'rgba(0, 0, 0, 0)']} locations={[0, 0.6]} style={styles.light} pointerEvents="none" />
              <View style={styles.handle} />
              {title ? (
                <Text variant="h2" style={styles.title}>
                  {title}
                </Text>
              ) : null}
              {children}
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  scrim: {
    backgroundColor: color.scrim,
  },
  anchor: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  panelTint: {
    backgroundColor: color.glass,
  },
  panel: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: color.glassLine,
    borderTopColor: color.accent.line,
    overflow: 'hidden',
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    marginBottom: -UNDERHANG,
  },
  light: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 160,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: color.glassLine,
    marginBottom: space.xl,
  },
  title: {
    marginBottom: space.lg,
  },
}));
