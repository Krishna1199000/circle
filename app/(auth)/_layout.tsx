import React from 'react';
import { Redirect, Stack } from 'expo-router';
import { canvasLayout, color } from '@/ui';
import { useSession } from '@/features/auth/session';

export default function AuthLayout() {
  const session = useSession((s) => s.session);
  const recovering = useSession((s) => s.recovering);
  // Signed in → let the root gate pick onboarding or the app (unless they're mid password reset)
  if (session && !recovering) return <Redirect href="/" />;
  return <Stack screenLayout={canvasLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg.base } }} />;
}
