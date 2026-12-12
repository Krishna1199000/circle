import React, { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Header, OnMedia, Screen, Text, space, toast, themedStyles } from '@/ui';
import { errorCode, friendlyError } from '@/lib/errors';
import { profileKey } from '@/features/auth/session';
import { completeOnboarding } from './api';
import { OnboardingHero, useHeroHeight } from './OnboardingHero';


export function LocationScreen() {
  const heroH = useHeroHeight();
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
      <StatusBar style="light" />
      <OnboardingHero step={4} />
      <Screen
        footer={
          <View style={styles.footer}>
            <Button title="Allow location" onPress={() => finish('allow')} loading={busy === 'allow'} disabled={busy !== null} />
            <Button title="Not now" variant="ghost" size="md" onPress={() => finish('skip')} disabled={busy !== null} />
          </View>
        }
      >
        <OnMedia>
          <Header back />
        </OnMedia>
        <Animated.View entering={FadeIn.duration(600)} style={{ height: Math.round(heroH * 0.62) }} />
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
  body: {
    marginTop: space.lg,
  },
  footer: {
    gap: space.sm,
  },
}));
