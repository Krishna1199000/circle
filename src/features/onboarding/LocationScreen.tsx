import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Header, Screen, Text, color, space, toast, themedStyles } from '@/ui';
import { errorCode, friendlyError } from '@/lib/errors';
import { profileKey } from '@/features/auth/session';
import { completeOnboarding } from './api';
import { OnboardingBackdrop } from './OnboardingBackdrop';

const SIZE = 220;

/** Quiet visual: you at the centre, distance as rings — no pins, no exact position. */
function Rings() {
  const c = SIZE / 2;
  return (
    <Svg width={SIZE} height={SIZE}>
      {[0.95, 0.7, 0.45].map((f) => (
        <Circle key={f} cx={c} cy={c} r={c * f} stroke={color.line.strong} strokeWidth={0.75} fill="none" />
      ))}
      <Circle cx={c} cy={c} r={4} fill={color.text.primary} />
    </Svg>
  );
}

export function LocationScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<'allow' | 'skip' | null>(null);

  const finish = async (mode: 'allow' | 'skip') => {
    setBusy(mode);
    try {
      if (mode === 'allow') {
        // Foreground only. Background is asked later, only for "Auto check-in at venues" (§7.1).
        // A failed prompt (e.g. no location services) shouldn't block finishing onboarding
        await Location.requestForegroundPermissionsAsync().catch(() => undefined);
      }
      await completeOnboarding();
      await qc.invalidateQueries({ queryKey: profileKey });
      router.replace('/home');
    } catch (e) {
      const code = errorCode(e);
      toast(friendlyError(e), 'danger');
      if (code === 'photos_required' || code === 'onboarding_incomplete') router.replace('/onboarding');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={styles.page}>
      <OnboardingBackdrop />
      <Screen
        footer={
          <View style={styles.footer}>
            <Button title="Allow location" onPress={() => finish('allow')} loading={busy === 'allow'} disabled={busy !== null} />
            <Button title="Not now" variant="ghost" size="md" onPress={() => finish('skip')} disabled={busy !== null} />
          </View>
        }
      >
        <Header back />
        <Animated.View entering={FadeIn.duration(600)} style={styles.visual}>
          <Rings />
        </Animated.View>
        <Text variant="h1">Circle works best when it knows where you are.</Text>
        <Text variant="body" tone="secondary" style={styles.body}>
          We never show your exact location, only roughly how far away you are.
        </Text>
      </Screen>
    </View>
  );
}

const styles = themedStyles(() => ({
  page: {
    flex: 1,
  },
  visual: {
    alignItems: 'flex-start',
    marginTop: space.xl,
    marginBottom: space.xxxl,
  },
  body: {
    marginTop: space.lg,
  },
  footer: {
    gap: space.sm,
  },
}));
