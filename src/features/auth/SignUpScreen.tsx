import React, { useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Header, Input, Screen, Text, ToggleRow, space, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';
import { EMAIL, EyeToggle } from './EmailScreen';
import { canRememberPassword, rememberAccount, savePassword } from './accounts';
import { pending } from './pending';

/** "+91 98765 43210" / "9876543210" / "+44 7700 900123" → "+919876543210", or null if it isn't a phone number. */
export function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) {
    const rest = digits.slice(1).replace(/\D/g, '');
    return rest.length >= 8 && rest.length <= 15 ? `+${rest}` : null;
  }
  const local = digits.replace(/\D/g, '').replace(/^0/, '');
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

/**
 * Create an account: email, phone and a password. Circle emails a six-digit code to confirm the
 * address (the next screen), then onboarding takes over. The phone number is kept private on the
 * account; it's never shown to anyone.
 */
export function SignUpScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ email?: string; phone?: string; password?: string }>({});
  const [sending, setSending] = useState(false);
  const phoneRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const submit = async () => {
    const clean = email.trim().toLowerCase();
    const tel = normalisePhone(phone);
    const next: typeof errors = {};
    if (!EMAIL.test(clean)) next.email = "That doesn't look like an email address.";
    if (!tel) next.phone = 'Enter a 10-digit mobile number (or one starting with +country code).';
    if (password.length < 8) next.password = 'Use at least 8 characters.';
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) next.password = 'Mix letters and numbers.';
    setErrors(next);
    if (Object.keys(next).length) {
      haptics.warning();
      return;
    }

    setSending(true);
    const { data, error } = await supabase.auth.signUp({ email: clean, password, options: { data: { phone: tel } } });
    setSending(false);
    if (error) {
      haptics.warning();
      setErrors(
        /registered|exists/i.test(error.message)
          ? { email: 'There’s already an account with this email. Sign in instead.' }
          : error.status === 429
            ? { email: 'Too many attempts. Wait a minute and try again.' }
            : /password/i.test(error.message)
              ? { password: error.message }
              : { email: "We couldn't create your account. Try again." },
      );
      return;
    }
    // Supabase hides whether an email is taken: an existing account comes back with no identities
    if (data.user && !data.user.identities?.length) {
      haptics.warning();
      setErrors({ email: 'There’s already an account with this email. Sign in instead.' });
      return;
    }
    if (data.session && data.user) {
      // Email confirmation is off for this project: straight in
      haptics.success();
      await rememberAccount({ id: data.user.id, email: clean });
      await savePassword(data.user.id, remember ? password : null);
      router.replace('/');
      return;
    }
    // Saved once the code is confirmed (next screen), never written anywhere before that
    pending.password = remember ? password : null;
    router.push({ pathname: '/code', params: { email: clean, mode: 'signup' } });
  };

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          <Button title="Create account" variant="brand" onPress={submit} loading={sending} disabled={!email.trim() || !phone.trim() || !password} />
          <Button title="Already on Circle? Sign in" variant="ghost" size="md" onPress={() => router.replace('/email')} />
        </View>
      }
    >
      <Header back title="Create your account" />
      <Text variant="body" tone="secondary" style={styles.lead}>
        We'll email you a code to confirm it's you. Your number stays private.
      </Text>
      <View style={styles.fields}>
        <Input
          label="Email"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            if (errors.email) setErrors((e) => ({ ...e, email: undefined }));
          }}
          error={errors.email}
          validates
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          autoCorrect={false}
          autoFocus
          returnKeyType="next"
          onSubmitEditing={() => phoneRef.current?.focus()}
          accessibilityLabel="Email address"
        />
        <Input
          ref={phoneRef}
          label="Phone number"
          value={phone}
          onChangeText={(v) => {
            setPhone(v);
            if (errors.phone) setErrors((e) => ({ ...e, phone: undefined }));
          }}
          error={errors.phone}
          validates
          prefix={phone.trim().startsWith('+') ? undefined : '+91'}
          placeholder="98765 43210"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          accessibilityLabel="Phone number"
        />
        <Input
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (errors.password) setErrors((e) => ({ ...e, password: undefined }));
          }}
          error={errors.password}
          hint={errors.password ? undefined : 'At least 8 characters, letters and numbers.'}
          validates
          placeholder="Choose a password"
          secureTextEntry={!shown}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          autoCorrect={false}
          returnKeyType="go"
          onSubmitEditing={submit}
          trailing={<EyeToggle shown={shown} onPress={() => setShown((s) => !s)} />}
          accessibilityLabel="Password"
        />
      </View>
      {canRememberPassword ? (
        <View style={styles.remember}>
          <ToggleRow title="Remember me on this phone" value={remember} onChange={setRemember} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  lead: {
    marginBottom: space.xl,
  },
  fields: {
    gap: space.lg,
  },
  remember: {
    marginTop: space.xl,
  },
  footer: {
    gap: space.xs,
  },
}));
