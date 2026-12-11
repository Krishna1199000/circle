import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Header, Input, Screen, Text, space, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function EmailScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Accounts that added a password in Settings (and test accounts) can skip the emailed code
  const [withPassword, setWithPassword] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  const submit = async () => {
    const clean = email.trim().toLowerCase();
    if (!EMAIL.test(clean)) {
      setError("That doesn't look like an email address.");
      return;
    }
    setError(undefined);
    setSending(true);

    if (withPassword) {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: clean, password });
      setSending(false);
      if (signInError) {
        haptics.warning();
        setError(signInError.status === 429 ? 'Too many attempts. Wait a minute and try again.' : "That email and password don't match.");
        return;
      }
      haptics.success();
      // The root gate decides where to go: onboarding or the app
      router.replace('/');
      return;
    }

    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: clean,
      options: { shouldCreateUser: true },
    });
    setSending(false);
    if (otpError) {
      setError(
        otpError.status === 429 ? 'Too many attempts. Wait a minute and try again.' : "We couldn't send a code. Try again.",
      );
      return;
    }
    router.push({ pathname: '/code', params: { email: clean } });
  };

  const clearError = () => error && setError(undefined);

  return (
    <Screen
      scroll
      footer={
        <Button
          title={withPassword ? 'Sign in' : 'Send code'}
          variant="brand"
          onPress={submit}
          loading={sending}
          disabled={!email.trim() || (withPassword && !password)}
        />
      }
    >
      <Header back title="What's your email?" />
      <Text variant="body" tone="secondary" style={styles.lead}>
        {withPassword ? 'Sign in with the password you set.' : "We'll send a six-digit code. No passwords to remember."}
      </Text>
      <Input
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          clearError();
        }}
        error={withPassword ? undefined : error}
        validates
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        autoCorrect={false}
        autoFocus
        returnKeyType={withPassword ? 'next' : 'send'}
        onSubmitEditing={withPassword ? undefined : submit}
        accessibilityLabel="Email address"
      />
      {withPassword ? (
        <View style={styles.password}>
          <Input
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              clearError();
            }}
            error={error}
            validates
            placeholder="Password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="current-password"
            textContentType="password"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={submit}
            accessibilityLabel="Password"
          />
        </View>
      ) : null}
      <Button
        title={withPassword ? 'Email me a code instead' : 'Use a password instead'}
        variant="ghost"
        size="md"
        onPress={() => {
          setWithPassword((v) => !v);
          setError(undefined);
        }}
        style={styles.toggle}
      />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  lead: {
    marginBottom: space.xxl,
  },
  password: {
    marginTop: space.lg,
  },
  toggle: {
    alignSelf: 'flex-start',
    marginLeft: -space.xl,
    marginTop: space.md,
  },
}));
