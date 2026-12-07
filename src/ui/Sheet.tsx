import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Text';
import { color, motion, radius, screenPadding, space, themedStyles } from './tokens';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}

const OFFSCREEN = 800;

/**
 * Bottom sheet over a blurred backdrop: a dark glass panel lit violet from the top edge, with a
 * bright rim. Drag down or tap outside to dismiss.
 */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const translateY = useSharedValue(OFFSCREEN);
  const backdrop = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      backdrop.value = withTiming(1, { duration: reduce ? 0 : motion.duration.base });
      translateY.value = reduce ? 0 : withSpring(0, motion.spring);
    } else if (mounted) {
      backdrop.value = withTiming(0, { duration: reduce ? 0 : motion.duration.fast });
      translateY.value = withTiming(OFFSCREEN, { duration: reduce ? 0 : motion.duration.base }, (done) => {
        if (done) runOnJS(setMounted)(false);
      });
    }
  }, [visible, reduce, mounted, backdrop, translateY]);

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      translateY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > 120 || e.velocityY > 900) {
        runOnJS(onClose)();
      } else {
        translateY.value = withSpring(0, motion.spring);
      }
    });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));

  if (!mounted) return null;

  return (
    <Modal transparent visible statusBarTranslucent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.flex}>
        <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
          <BlurView intensity={24} tint={color.blur} style={StyleSheet.absoluteFill} />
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
              style={[styles.panel, { paddingBottom: insets.bottom + space.xl }, panelStyle]}
              accessibilityViewIsModal
            >
              <BlurView intensity={Platform.OS === 'ios' ? 60 : 40} tint={color.blur} style={StyleSheet.absoluteFill} />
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
