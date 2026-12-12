import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Button, Header, Icon, Input, Screen, Text, ToggleRow, color, font, radius, space, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';
import { initialOf } from '@/lib/initial';
import { canRememberPassword, rememberAccount, savePassword, savedPassword, useSavedAccounts } from './accounts';

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Show/hide for a password field. */
export function EyeToggle({ shown, onPress }: { shown: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={space.md} accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'}>
      <Icon name={shown ? 'eyeOff' : 'eye'} size={20} color={color.text.tertiary} />
    </Pressable>
  );
}

/**
 * Sign in: email and password. Coming from a saved account on the welcome screen, both are
 * already filled in (the password only if it was remembered on this phone). "Forgot password?"
 * emails a code and lets you choose a new one.
 */
export function EmailScreen() {
  const router = useRouter();
  const { account: accountId } = useLocalSearchParams<{ account?: string }>();
  const account = useSavedAccounts((s) => s.list.find((a) => a.id === accountId));
  const [email, setEmail] = useState(account?.email ?? '');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const passwordRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!account) return;
    setEmail(account.email);
    savedPassword(account.id).then((pw) => {
      if (pw) setPassword(pw);
      else passwordRef.current?.focus();
    });
  }, [account]);

  const submit = async () => {
    const clean = email.trim().toLowerCase();
    if (!EMAIL.test(clean)) {
      setError("That doesn't look like an email address.");
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setError(undefined);
    setSending(true);
    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email: clean, password });
    if (signInError || !data.user) {
      setSending(false);
      haptics.warning();
      setError(
        signInError?.status === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : /confirm/i.test(signInError?.message ?? '')
            ? 'Confirm your email first: check your inbox for the code.'
            : "That email and password don't match. Joined with a code before? Tap “Forgot password?” to set one.",
      );
      return;
    }
    haptics.success();
    await rememberAccount({ id: data.user.id, email: clean });
    await savePassword(data.user.id, remember ? password : null);
    setSending(false);
    // The root gate decides where to go: onboarding or the app
    router.replace('/');
  };

  const clearError = () => error && setError(undefined);

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <Button title="Sign in" variant="brand" onPress={submit} loading={sending} disabled={!email.trim() || !password} />
          <Button title="New here? Create an account" variant="ghost" size="md" onPress={() => router.replace('/signup')} />
        </View>
      }
    >
      <Header back title={account ? `Welcome back${account.name ? `, ${account.name}` : ''}` : 'Sign in'} />
      {account ? (
        <View style={styles.who}>
          <View style={styles.face}>
            {account.photo ? (
              <Image source={{ uri: account.photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
            ) : (
              <Text style={styles.initial}>{initialOf(account.name ?? account.email)}</Text>
            )}
          </View>
          <Text variant="secondary" tone="secondary" numberOfLines={1} style={styles.flex}>
            {account.username ? `@${account.username}` : account.email}
          </Text>
        </View>
      ) : (
        <Text variant="body" tone="secondary" style={styles.lead}>
          Use the email and password you joined with.
        </Text>
      )}
      <View style={styles.fields}>
        <Input
          label="Email"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            clearError();
          }}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          autoCorrect={false}
          autoFocus={!account}
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          accessibilityLabel="Email address"
        />
        <Input
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            clearError();
          }}
          error={error}
          validates
          placeholder="Your password"
          secureTextEntry={!shown}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={submit}
          trailing={<EyeToggle shown={shown} onPress={() => setShown((s) => !s)} />}
          accessibilityLabel="Password"
        />
      </View>
      <Pressable
        onPress={() => router.push({ pathname: '/forgot', params: { email: email.trim().toLowerCase() } })}
        hitSlop={space.md}
        style={styles.forgot}
        accessibilityRole="button"
      >
        <Text variant="secondaryMedium" tone="accent">
          Forgot password?
        </Text>
      </Pressable>
      {canRememberPassword ? (
        <View style={styles.remember}>
          <ToggleRow title="Remember me on this phone" description="Next time, just tap your photo to sign in." value={remember} onChange={setRemember} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  lead: {
    marginBottom: space.xl,
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.xl,
  },
  face: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  initial: {
    fontFamily: font.black,
    fontSize: 26,
    lineHeight: 30,
    color: color.accent.on,
  },
  fields: {
    gap: space.lg,
  },
  forgot: {
    alignSelf: 'flex-end',
    paddingVertical: space.xs,
  },
  remember: {
    marginTop: space.xl,
  },
  footer: {
    gap: space.xs,
  },
}));
