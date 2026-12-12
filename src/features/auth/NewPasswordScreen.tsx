import React, { useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Button, Header, Input, Screen, Text, ToggleRow, space, themedStyles, toast } from '@/ui';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';
import { EyeToggle } from './EmailScreen';
import { canRememberPassword, rememberAccount, savePassword } from './accounts';
import { signOut, useSession } from './session';

/** After a reset code: choose the new password. Also reachable from Settings while signed in. */
export function NewPasswordScreen() {
  const router = useRouter();
  const session = useSession((s) => s.session);
  const recovering = useSession((s) => s.recovering);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [shown, setShown] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [saving, setSaving] = useState(false);
  const confirmRef = useRef<TextInput>(null);

  if (!session) return <Redirect href="/" />;

  const submit = async () => {
    const next: typeof errors = {};
    if (password.length < 8) next.password = 'Use at least 8 characters.';
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) next.password = 'Mix letters and numbers.';
    if (!next.password && confirm !== password) next.confirm = "These don't match.";
    setErrors(next);
    if (Object.keys(next).length) {
      haptics.warning();
      return;
    }
    setSaving(true);
    const { data, error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error || !data.user) {
      haptics.warning();
      setErrors({
        password: /different|same/i.test(error?.message ?? '')
          ? 'Pick a password you haven’t used here before.'
          : /weak|short|characters/i.test(error?.message ?? '')
            ? (error?.message ?? 'Choose a stronger password.')
            : "We couldn't save it. Try again.",
      });
      return;
    }
    haptics.success();
    if (data.user.email) await rememberAccount({ id: data.user.id, email: data.user.email });
    await savePassword(data.user.id, remember ? password : null);
    useSession.setState({ recovering: false });
    toast('Password updated.');
    router.replace('/');
  };

  const leave = async () => {
    // Backing out of a reset shouldn't leave them signed in without a password they know
    if (recovering) {
      useSession.setState({ recovering: false });
      await signOut();
      router.replace('/welcome');
    } else router.back();
  };

  return (
    <Screen scroll footer={<Button title="Save password" variant="brand" onPress={submit} loading={saving} disabled={!password || !confirm} />}>
      <Header back onBack={leave} title="Choose a new password" />
      <Text variant="body" tone="secondary" style={styles.lead}>
        You'll use it with {session.user.email ?? 'your email'} to sign in.
      </Text>
      <View style={styles.fields}>
        <Input
          label="New password"
          value={password}
          onChangeText={(v) => {
            setPassword(v);
            if (errors.password) setErrors((e) => ({ ...e, password: undefined }));
          }}
          error={errors.password}
          hint={errors.password ? undefined : 'At least 8 characters, letters and numbers.'}
          validates
          secureTextEntry={!shown}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          autoCorrect={false}
          autoFocus
          returnKeyType="next"
          onSubmitEditing={() => confirmRef.current?.focus()}
          trailing={<EyeToggle shown={shown} onPress={() => setShown((s) => !s)} />}
          accessibilityLabel="New password"
        />
        <Input
          ref={confirmRef}
          label="Type it again"
          value={confirm}
          onChangeText={(v) => {
            setConfirm(v);
            if (errors.confirm) setErrors((e) => ({ ...e, confirm: undefined }));
          }}
          error={errors.confirm}
          validates
          secureTextEntry={!shown}
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={submit}
          accessibilityLabel="Confirm new password"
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
}));
