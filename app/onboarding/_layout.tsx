import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { canvasLayout, color } from '@/ui';
import { useOwnProfile, useSession } from '@/features/auth/session';

export default function OnboardingLayout() {
  const { session, ready } = useSession();
  const profile = useOwnProfile();

  if (ready && !session) return <Redirect href="/welcome" />;
  if (profile.data?.onboarding_completed) return <Redirect href="/home" />;

  return <Stack screenLayout={canvasLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.base } }} />;
}
