import React, { useCallback, useEffect, useRef } from 'react';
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
  const leaving = useSharedValue(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);

  // Exactly one hand-off per banner, whichever comes first: the timer, a swipe, or a tap
  const dismiss = useCallback(() => {
    if (done.current) return;
    done.current = true;
    if (timer.current) clearTimeout(timer.current);
    next();
  }, [next]);
  const hold = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const arm = useCallback(() => {
    hold();
    timer.current = setTimeout(dismiss, SHOW_MS);
  }, [hold, dismiss]);

  useEffect(() => {
    if (!current) return;
    done.current = false;
    leaving.value = false;
    y.value = 0;
    arm();
    return hold;
  }, [current, arm, hold, y, leaving]);

  // A finger on the banner pauses its timer, so it never vanishes from under the touch
  const swipe = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onBegin(() => {
      scheduleOnRN(hold);
    })
    .onUpdate((e) => {
      y.value = Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY < -30 || e.velocityY < -500) {
        leaving.value = true;
        y.value = withTiming(-200, { duration: 160 }, (finished) => {
          if (finished) scheduleOnRN(dismiss);
        });
      } else {
        y.value = withTiming(0, { duration: 160 });
      }
    })
    .onFinalize(() => {
      if (!leaving.value) scheduleOnRN(arm);
    });

  const drag = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  if (!current) return null;

  const open = () => {
    dismiss();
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
                <Icon name="bell" size={18} color={color.text.primary} />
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
    backgroundColor: color.fill.secondary,
  },
  text: {
    flex: 1,
    gap: 2,
  },
}));
