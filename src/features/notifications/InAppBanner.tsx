import React, { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeOutUp, SlideInUp, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Icon, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { useBanner } from './api';

const SHOW_MS = 4500;

/**
 * The foreground notification: slides in from the top like a system banner. Tap opens it,
 * swipe up dismisses it. Mounted once for the signed-in app.
 */
export function InAppBanner() {
  const { current, next } = useBanner();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const y = useSharedValue(0);

  useEffect(() => {
    if (!current) return;
    y.value = 0;
    const t = setTimeout(next, SHOW_MS);
    return () => clearTimeout(t);
  }, [current, next, y]);

  const swipe = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onUpdate((e) => {
      y.value = Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY < -30 || e.velocityY < -500) {
        y.value = withTiming(-200, { duration: 160 }, () => scheduleOnRN(next));
      } else {
        y.value = withTiming(0, { duration: 160 });
      }
    });

  const drag = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  if (!current) return null;

  const open = () => {
    next();
    if (current.href) router.push(current.href as never);
  };

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + space.sm }]}>
      <GestureDetector gesture={swipe}>
        <Animated.View
          key={current.id}
          entering={reduce ? undefined : SlideInUp.duration(280)}
          exiting={reduce ? undefined : FadeOutUp.duration(180)}
          style={[styles.card, drag]}
        >
          <Pressable onPress={open} style={styles.row} accessibilityRole="button" accessibilityLabel={`${current.title}. ${current.body}`} accessibilityLiveRegion="polite">
            {current.image ? (
              <Image source={{ uri: current.image }} style={styles.thumb} contentFit="cover" />
            ) : (
              <View style={[styles.thumb, styles.icon]}>
                <Icon name="bell" size={18} color={color.accent.on} />
              </View>
            )}
            <View style={styles.text}>
              <Text variant="secondaryMedium" numberOfLines={1}>
                {current.title}
              </Text>
              {current.body ? (
                <Text variant="caption" tone="secondary" numberOfLines={2}>
                  {current.body}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = themedStyles(() => ({
  host: {
    position: 'absolute',
    left: screenPadding - space.sm,
    right: screenPadding - space.sm,
    zIndex: 200,
  },
  card: {
    borderRadius: radius.lg,
    backgroundColor: color.bg.elevated,
    borderWidth: 1,
    borderColor: color.glassLine,
    shadowColor: color.shadow,
    shadowOpacity: 0.3,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  thumb: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  text: {
    flex: 1,
    gap: 2,
  },
}));
