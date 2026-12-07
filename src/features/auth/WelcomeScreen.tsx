import React from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { Icon, Text, Wordmark, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';

/** "Who's vibing?" Sign in (or sign up) with email. */
export function WelcomeScreen() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();
  const tile = Math.min(150, (width - screenPadding * 2 - space.xl) / 2);

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <SafeAreaView style={styles.flex}>
        <Animated.View entering={reduce ? undefined : FadeIn.duration(500)} style={styles.top}>
          <Wordmark size={26} />
        </Animated.View>

        <View style={styles.center}>
          <Animated.View entering={reduce ? undefined : FadeInDown.duration(500).delay(100)}>
            <Text variant="display" align="center">
              Who's vibing?
            </Text>
            <Text variant="secondary" tone="secondary" align="center" style={styles.sub}>
              sign in to pick up where you left off
            </Text>
          </Animated.View>

          <View style={styles.grid}>
            <Animated.View entering={reduce ? undefined : FadeInDown.delay(220).duration(400)}>
              <Pressable
                onPress={() => {
                  haptics.light();
                  router.push('/email');
                }}
                style={styles.profile}
                accessibilityRole="button"
                accessibilityLabel="Sign in with email"
              >
                <View style={[styles.box, styles.add, { width: tile, height: tile }]}>
                  <View style={styles.addCircle}>
                    <Icon name="at" size={30} color={color.text.secondary} />
                  </View>
                </View>
                <Text variant="title" align="center" tone="secondary">
                  Sign in
                </Text>
                <Text variant="caption" tone="tertiary" align="center">
                  new here? same button
                </Text>
              </Pressable>
            </Animated.View>
          </View>
        </View>

        <Text variant="caption" tone="tertiary" align="center" style={styles.legal}>
          Circle is 18+. By continuing you agree to our Terms and Privacy Policy.
        </Text>
      </SafeAreaView>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  flex: {
    flex: 1,
  },
  top: {
    alignItems: 'center',
    paddingTop: space.lg,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: screenPadding,
  },
  sub: {
    marginTop: space.sm,
  },
  grid: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: space.xxl,
  },
  profile: {
    alignItems: 'center',
    gap: 4,
  },
  box: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: space.sm,
  },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: color.line.strong,
  },
  addCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.secondary,
  },
  legal: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.lg,
  },
}));
