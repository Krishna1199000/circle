import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Header, Input, Screen, Text, space, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';
import { EMAIL } from './EmailScreen';

/** "Forgot password?": email a six-digit code, then choose a new password. */
export function ForgotScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  const submit = async () => {
    const clean = email.trim().toLowerCase();
    if (!EMAIL.test(clean)) {
      setError("That doesn't look like an email address.");
      haptics.warning();
      return;
    }
    setError(undefined);
    setSending(true);
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(clean);
    setSending(false);
    if (sendError) {
      haptics.warning();
      setError(sendError.status === 429 ? 'Too many codes sent. Wait a few minutes, then try again.' : "We couldn't send a code. Try again.");
      return;
    }
    // Same screen whether or not the email has an account, so nobody can probe who's on Circle
    router.push({ pathname: '/code', params: { email: clean, mode: 'recovery' } });
  };

  return (
    <Screen scroll footer={<Button title="Send code" variant="brand" onPress={submit} loading={sending} disabled={!email.trim()} />}>
      <Header back title="Reset your password" />
      <Text variant="body" tone="secondary" style={styles.lead}>
        We'll email you a code. Enter it, choose a new password, and you're back in.
      </Text>
      <View>
        <Input
          label="Email"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            if (error) setError(undefined);
          }}
          error={error}
          validates
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          autoCorrect={false}
          autoFocus={!params.email}
          returnKeyType="send"
          onSubmitEditing={submit}
          accessibilityLabel="Email address"
        />
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  lead: {
    marginBottom: space.xl,
  },
}));
