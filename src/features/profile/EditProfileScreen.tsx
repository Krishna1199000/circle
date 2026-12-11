import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Header, Input, Screen, Skeleton, Text, space, toast, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { profileKey, useOwnProfile } from '@/features/auth/session';
import { answersKey } from '@/features/onboarding/api';
import { normaliseUsername, useUsernameCheck } from '@/features/username/api';
import { PhotoGridEditor } from './PhotoGridEditor';
import { userViewKey } from './api';

const BIO_MAX = 300;

export function EditProfileScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useOwnProfile();
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [instagram, setInstagram] = useState('');
  const [username, setUsername] = useState('');
  const [saving, setSaving] = useState(false);
  const usernameChanged = !!username && username !== (profile.data?.username ?? '');
  const usernameCheck = useUsernameCheck(usernameChanged ? username : '');
  const usernameError =
    usernameChanged && usernameCheck.settled && usernameCheck.data && !usernameCheck.data.available
      ? usernameCheck.data.reason ?? 'That username is taken.'
      : undefined;

  useEffect(() => {
    if (!profile.data) return;
    setBio(profile.data.bio ?? '');
    setCity(profile.data.city ?? '');
    setInstagram(profile.data.instagram_handle ?? '');
    setUsername(profile.data.username ?? '');
  }, [profile.data]);

  const save = async () => {
    const p = profile.data;
    if (!p) return;
    setSaving(true);
    try {
      const { error: bioError } = await supabase
        .from('profiles')
        .update({ bio: bio.trim() || null })
        .eq('id', p.id);
      if (bioError) throw bioError;

      // City and Instagram are onboarding answers too — save through save_answer so both stay in sync
      if (city.trim() && city.trim() !== p.city) {
        const { error } = await supabase.rpc('save_answer', { question_key: 'city', value: city.trim() });
        if (error) throw error;
      }
      if (usernameChanged) {
        const { error } = await supabase.rpc('save_answer', { question_key: 'username', value: username });
        if (error) throw error;
      }
      if (instagram.trim() !== (p.instagram_handle ?? '')) {
        const { error } = await supabase.rpc('save_answer', { question_key: 'instagram', value: instagram.trim() });
        if (error) throw error;
      }

      haptics.success();
      await Promise.all([
        qc.invalidateQueries({ queryKey: profileKey }),
        qc.invalidateQueries({ queryKey: userViewKey(p.id) }),
        qc.invalidateQueries({ queryKey: answersKey }),
      ]);
      router.back();
    } catch (e) {
      toast(friendlyError(e), 'danger');
    } finally {
      setSaving(false);
    }
  };

  if (profile.isPending) {
    return (
      <Screen>
        <Header back title="Edit profile" />
        <Skeleton width="100%" height={240} />
      </Screen>
    );
  }

  return (
    <Screen scroll footer={<Button title="Save" onPress={save} loading={saving} disabled={!!usernameError} />}>
      <Header back overline="Profile" title="Edit profile" />

      <View style={styles.section}>
        <Text variant="overline" tone="tertiary">
          Photos
        </Text>
        <PhotoGridEditor />
        <Text variant="caption" tone="tertiary">
          Only people in your Circle see your photos.
        </Text>
      </View>

      <View style={styles.section}>
        <Input
          label="About you"
          value={bio}
          onChangeText={setBio}
          placeholder="A line or two, in your own words"
          multiline
          maxLength={BIO_MAX}
          hint={`${bio.length}/${BIO_MAX}`}
        />
        <Input
          label="Username"
          prefix="@"
          value={username}
          onChangeText={(v) => setUsername(normaliseUsername(v))}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={24}
          error={usernameError}
          validates
          hint={usernameChanged && usernameCheck.data?.available ? 'Available.' : 'How people find you on Circle.'}
        />
        <Input label="City" value={city} onChangeText={setCity} autoCapitalize="words" maxLength={80} />
        <Input
          label="Instagram"
          prefix="@"
          value={instagram}
          onChangeText={(v) => setInstagram(v.replace(/^@/, '').replace(/\s/g, '').toLowerCase())}
          placeholder="username"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={30}
          hint="People in your Circle can tap through and follow you."
        />
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  section: {
    gap: space.lg,
    marginBottom: space.xxl,
  },
}));
