import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, type Href } from 'expo-router';
import Animated, {
  Easing,
  FadeIn,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Spinner, StateView, Text, Wordmark, color, screenPadding, space, themedStyles } from '@/ui';
import { signOut, useOwnProfile, useSession } from '@/features/auth/session';

const INTRO_MS = 1100;
const SLOW_MS = 2600;

/**
 * Launch intro: the wordmark springs in, holds a beat, then fades into the app.
 * A spinner appears only if loading runs long.
 */
export default function Splash() {
  const reduce = useReducedMotion();
  const { session, ready } = useSession();
  const profile = useOwnProfile();
  const [introDone, setIntroDone] = useState(false);
  const [slow, setSlow] = useState(false);
  const [leaving, setLeaving] = useState<Href | null>(null);
  const [gone, setGone] = useState(false);

  const scale = useSharedValue(reduce ? 1 : 0.86);
  const opacity = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) return;
    opacity.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) });
    scale.value = withSequence(withSpring(1, { damping: 12, stiffness: 180 }), withTiming(1.02, { duration: 1200 }));
  }, [reduce, scale, opacity]);

  useEffect(() => {
    const a = setTimeout(() => setIntroDone(true), reduce ? 250 : INTRO_MS);
    const b = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [reduce]);

  // Where to go once we know
  const destination: Href | null = !ready
    ? null
    : !session
      ? '/welcome'
      : profile.data
        ? profile.data.onboarding_completed
          ? '/home'
          : '/onboarding'
        : null;

  // Fade out, then hand over
  useEffect(() => {
    if (!introDone || !destination || leaving) return;
    setLeaving(destination);
    if (reduce) {
      setGone(true);
      return;
    }
    const finish = () => setGone(true);
    scale.value = withTiming(0.96, { duration: 280, easing: Easing.in(Easing.cubic) });
    opacity.value = withTiming(0, { duration: 280, easing: Easing.in(Easing.quad) }, (done) => {
      if (done) runOnJS(finish)();
    });
  }, [introDone, destination, leaving, reduce, scale, opacity]);

  const markStyle = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));

  if (gone && leaving) return <Redirect href={leaving} />;

  if (introDone && ready && session && profile.isError) {
    return (
      <View style={styles.error}>
        <StateView
          title="We couldn't reach Circle."
          body="Check your connection and try again."
          actionLabel="Try again"
          onAction={() => profile.refetch()}
        />
        <Text variant="caption" tone="tertiary" onPress={signOut}>
          Sign out
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Animated.View style={markStyle}>
        <Wordmark size={52} />
      </Animated.View>
      {slow && !leaving ? (
        <Animated.View entering={FadeIn.duration(300)} style={styles.spinner}>
          <Spinner size={36} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: {
    position: 'absolute',
    bottom: space.huge * 2,
  },
  error: {
    flex: 1,
    backgroundColor: color.bg.base,
    justifyContent: 'center',
    paddingHorizontal: screenPadding,
  },
}));
