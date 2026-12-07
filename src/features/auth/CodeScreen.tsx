import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Header, Screen, Text, color, font, space, Spinner, toast, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';

const LENGTH = 6;
const RESEND_S = 30;

export function CodeScreen() {
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email: string }>();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(RESEND_S);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const verify = async (token: string) => {
    setVerifying(true);
    setError(null);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    setVerifying(false);
    if (verifyError) {
      haptics.warning();
      const expired = /expired/i.test(verifyError.message);
      setError(
        verifyError.status === 429
          ? 'Too many tries. Wait a minute, then try again.'
          : expired
            ? 'That code has expired. Tap “Resend code” for a new one.'
            : "That code didn't work. Check it and try again.",
      );
      setCode('');
      inputRef.current?.focus();
      return;
    }
    haptics.success();
    // The root gate decides where to go: onboarding or the app
    router.replace('/');
  };

  const onChange = (value: string) => {
    const digits = value.replace(/[^0-9]/g, '').slice(0, LENGTH);
    setCode(digits);
    if (error) setError(null);
    if (digits.length === LENGTH) verify(digits);
  };

  const resend = async () => {
    setResendIn(RESEND_S);
    setError(null);
    const { error: sendError } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (sendError) {
      setError(sendError.status === 429 ? 'Too many codes sent. Wait a few minutes, then try again.' : "We couldn't send a new code. Try again.");
      return;
    }
    toast('New code sent. Check your inbox (and spam).');
  };

  return (
    <Screen scroll>
      <Header back title="Enter the code" />
      <Text variant="body" tone="secondary">
        Sent to <Text variant="body">{email}</Text>. Not there? Check spam.
      </Text>

      <Pressable style={styles.slots} onPress={() => inputRef.current?.focus()} accessibilityLabel="Verification code">
        {Array.from({ length: LENGTH }, (_, i) => {
          const char = code[i];
          const active = i === code.length && !verifying;
          return (
            <View key={i} style={[styles.slot, active && styles.slotActive, !!error && styles.slotError]}>
              <Text style={styles.digit}>{char ?? ''}</Text>
            </View>
          );
        })}
        <TextInput
          ref={inputRef}
          value={code}
          onChangeText={onChange}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          maxLength={LENGTH}
          autoFocus
          caretHidden
          style={styles.hiddenInput}
          accessibilityLabel="Six digit code"
        />
      </Pressable>

      <View style={styles.status}>
        {verifying ? (
          <Spinner size={28} />
        ) : error ? (
          <Text variant="caption" tone="danger">
            {error}
          </Text>
        ) : null}
      </View>

      <Button
        title={resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
        variant="ghost"
        size="md"
        disabled={resendIn > 0}
        onPress={resend}
        style={styles.resend}
      />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  slots: {
    flexDirection: 'row',
    gap: space.md,
    marginTop: space.xxl,
  },
  slot: {
    flex: 1,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: color.line.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotActive: {
    borderBottomColor: color.text.primary,
  },
  slotError: {
    borderBottomColor: color.state.danger,
  },
  digit: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 44,
    color: color.text.primary,
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  status: {
    minHeight: 32,
    justifyContent: 'center',
    marginTop: space.lg,
  },
  resend: {
    alignSelf: 'flex-start',
    marginLeft: -space.xl,
  },
}));
