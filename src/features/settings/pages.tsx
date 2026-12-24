import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { enableWebPush, webPushState } from '@/features/notifications/webPush';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Button, Header, Icon, Input, Screen, Sheet, Skeleton, Text, color, motion, radius, space, toast, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { invoke } from '@/lib/rpc';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { profileKey, signOut, useOwnProfile } from '@/features/auth/session';
import { relativeTime } from '@/features/circle/time';
import { ChoiceList, SettingsGroup, SettingsRow, SettingsToggle } from './components';
import { LANGUAGES, signOutOtherSessions, useActivity, useLoginSessions, useSetPassword, useSettings, useUpdateSettings } from './api';
import type { NotificationPrefs } from '@/types/settings';

// ─────────────────────────────────────────────────────────────
// Shared
// ─────────────────────────────────────────────────────────────
interface BlockedUser {
  user_id: string;
  first_name: string;
  blocked_at: string;
}

export function useBlocked() {
  return useQuery({
    queryKey: ['settings', 'blocked'],
    queryFn: async (): Promise<BlockedUser[]> => {
      const { data, error } = await supabase.rpc('blocked_users');
      if (error) throw error;
      return (data ?? []) as BlockedUser[];
    },
  });
}

/** Ghost mode / show at venues live on the profile row (Nearby reads them). */
function useProfileFlags() {
  const qc = useQueryClient();
  const profile = useOwnProfile();
  return useMutation({
    mutationFn: async (fields: { ghost_mode?: boolean; show_at_venues?: boolean }) => {
      const { error } = await supabase.from('profiles').update(fields).eq('id', profile.data?.id ?? '');
      if (error) throw error;
    },
    onMutate: async (fields) => {
      await qc.cancelQueries({ queryKey: profileKey });
      const previous = qc.getQueryData(profileKey);
      qc.setQueryData(profileKey, (p: object | undefined) => (p ? { ...p, ...fields } : p));
      return { previous };
    },
    onError: (e, _f, ctx) => {
      qc.setQueryData(profileKey, ctx?.previous);
      toast(friendlyError(e), 'danger');
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: profileKey });
      qc.invalidateQueries({ queryKey: ['nearby'] });
    },
  });
}

function Loading() {
  return (
    <View style={styles.loading}>
      <Skeleton width="100%" height={56} corner={radius.lg} />
      <Skeleton width="100%" height={120} corner={radius.lg} />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Account
// ─────────────────────────────────────────────────────────────
const GENDER = { woman: 'Woman', man: 'Man', nonbinary: 'Non-binary' } as const;

export function AccountSettings() {
  const router = useRouter();
  const profile = useOwnProfile();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const p = profile.data;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
  }, []);

  const deleteAccount = useMutation({
    mutationFn: async () => {
      await invoke<{ deleted: boolean }>('delete-account', {});
    },
    onSuccess: async () => {
      setDeleteOpen(false);
      await signOut();
    },
    onError: (e) => toast(friendlyError(e, "We couldn't delete your account. Try again."), 'danger'),
  });

  const dob = p?.dob ? new Date(p.dob).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';

  return (
    <Screen scroll>
      <Header back overline="Settings" title="Account" />
      <SettingsGroup title="Personal details" footer="Your birthday and gender aren't shown on your profile. They're used for age checks and matching.">
        <SettingsRow title="Name" value={p?.full_name ?? p?.first_name ?? ''} onPress={() => router.push('/edit-profile')} />
        <SettingsRow title="Username" value={p?.username ? `@${p.username}` : 'Add'} onPress={() => router.push('/edit-profile')} />
        <SettingsRow title="Email" value={email ?? '—'} />
        <SettingsRow title="Birthday" value={dob} />
        <SettingsRow title="Gender" value={p?.gender ? GENDER[p.gender] : '—'} />
        <SettingsRow title="City" value={p?.city ?? '—'} onPress={() => router.push('/edit-profile')} />
      </SettingsGroup>

      <SettingsGroup title="Your information">
        <SettingsRow icon="download" title="Download your information" subtitle="A copy of your profile, check-ins, messages and media" onPress={() => toast('We’ll email you a link when your file is ready.')} />
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow icon="trash" title="Delete account" danger chevron={false} onPress={() => setDeleteOpen(true)} />
      </SettingsGroup>

      <Sheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} title="Delete your account?">
        <View style={styles.stack}>
          <Text variant="secondary" tone="secondary">
            Your profile, photos, badges, memories, posts and vlogs are permanently removed, and your username is freed. People you've chatted with keep the conversation, shown from "Circle user". This can't be undone.
          </Text>
          <Button title="Delete permanently" variant="brand" loading={deleteAccount.isPending} onPress={() => deleteAccount.mutate()} />
          <Button title="Keep my account" variant="ghost" onPress={() => setDeleteOpen(false)} />
        </View>
      </Sheet>
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Password & security
// ─────────────────────────────────────────────────────────────
function strength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  return Math.min(4, score);
}
const STRENGTH = ['Too short', 'Weak', 'Okay', 'Strong', 'Very strong'];

function StrengthBar({ value }: { value: number }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withSpring(value / 4, motion.spring);
  }, [value, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={styles.meter}>
      <Animated.View style={[styles.meterFill, { backgroundColor: value >= 3 ? color.state.live : value >= 2 ? color.text.secondary : color.state.warning }, style]} />
    </View>
  );
}

export function PasswordSettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const sessions = useLoginSessions();
  const setPassword = useSetPassword();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const s = settings.data;
  const score = strength(pw);
  const mismatch = confirm.length > 0 && confirm !== pw;

  const save = () =>
    setPassword.mutate(pw, {
      onSuccess: () => {
        haptics.success();
        toast(s?.has_password ? 'Password changed.' : 'Password added.');
        setOpen(false);
        setPw('');
        setConfirm('');
      },
      onError: (e) => toast(friendlyError(e, 'Use at least 8 characters.'), 'danger'),
    });

  return (
    <Screen scroll>
      <Header back overline="Settings" title="Password & security" />
      {!s ? (
        <Loading />
      ) : (
        <Animated.View entering={FadeIn.duration(250)}>
          <SettingsGroup title="Login" footer="You can always sign in with a code sent to your email. A password is an extra way in.">
            <SettingsRow icon="key" title={s.has_password ? 'Change password' : 'Add a password'} onPress={() => setOpen(true)} />
          </SettingsGroup>

          <SettingsGroup title="Security checks" footer="When on, a new device also needs a code from your email before it can sign in.">
            <SettingsToggle title="Two-step login" value={s.two_step} onChange={(v) => update.mutate({ two_step: v })} />
          </SettingsGroup>

          <SettingsGroup title="Where you're logged in">
            {(sessions.data ?? []).map((x) => (
              <SettingsRow
                key={x.id}
                icon="device"
                title={x.device}
                subtitle={`${x.place} · ${x.current ? 'Active now' : relativeTime(x.last_active)}`}
                value={x.current ? 'This device' : undefined}
              />
            ))}
          </SettingsGroup>
          <Button
            title="Log out of other devices"
            variant="secondary"
            onPress={async () => {
              await signOutOtherSessions();
              haptics.success();
              toast('Logged out everywhere else.');
            }}
            style={styles.gapTop}
          />
        </Animated.View>
      )}

      <Sheet visible={open} onClose={() => setOpen(false)} title={s?.has_password ? 'Change password' : 'Add a password'}>
        <View style={styles.stack}>
          <Input label="New password" value={pw} onChangeText={setPw} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="newPassword" />
          {pw ? (
            <View style={styles.strength}>
              <StrengthBar value={score} />
              <Text variant="caption" tone="secondary">
                {pw.length < 8 ? STRENGTH[0] : STRENGTH[score]}
              </Text>
            </View>
          ) : null}
          <Input
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            error={mismatch ? 'Passwords don’t match.' : undefined}
            validates
          />
          <Button title="Save password" variant="brand" onPress={save} loading={setPassword.isPending} disabled={pw.length < 8 || pw !== confirm} />
        </View>
      </Sheet>
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Notifications
// ─────────────────────────────────────────────────────────────
const NOTIFY: { key: keyof NotificationPrefs; title: string; description: string }[] = [
  { key: 'requests', title: 'Requests', description: 'Someone wants to connect, or accepted yours' },
  { key: 'messages', title: 'Messages', description: 'New chats from your Circle' },
  { key: 'snaps', title: 'Snaps', description: 'Snaps and stories from your Circle' },
  { key: 'live', title: 'Live', description: 'When someone in your Circle goes live' },
  { key: 'parties', title: 'Parties & invites', description: 'Invites, approvals and changes to plans' },
  { key: 'fomo', title: 'What’s on', description: 'Your Circle going somewhere tonight, selling-fast events' },
  { key: 'memories', title: 'Memories', description: 'A new mini vlog is ready' },
];

/** Whether this phone or browser actually receives push, with a way to turn it on. */
function PushDeviceRow() {
  const [state, setState] = useState<'checking' | 'on' | 'off' | 'blocked' | 'needs-home-screen' | 'unsupported'>('checking');
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    if (Platform.OS === 'web') {
      setState(await webPushState());
      return;
    }
    const p = await Notifications.getPermissionsAsync();
    setState(p.granted ? 'on' : p.canAskAgain ? 'off' : 'blocked');
  }, []);

  useEffect(() => {
    check().catch(() => setState('unsupported'));
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check().catch(() => undefined));
    return () => sub.remove();
  }, [check]);

  const turnOn = async () => {
    if (state === 'on' || busy) return;
    if (state === 'needs-home-screen') {
      toast('On iPhone: tap Share, then “Add to Home Screen”. Open Circle from there and turn this on.');
      return;
    }
    if (state === 'blocked') {
      if (Platform.OS === 'web') toast('Notifications are blocked for this site. Allow them in your browser’s site settings.');
      else Linking.openSettings();
      return;
    }
    if (state === 'unsupported') return;
    setBusy(true);
    try {
      if (Platform.OS === 'web') setState(await enableWebPush());
      else {
        const p = await Notifications.requestPermissionsAsync();
        setState(p.granted ? 'on' : 'blocked');
      }
      haptics.success();
    } catch {
      toast("Couldn't turn on notifications. Try again.", 'danger');
    } finally {
      setBusy(false);
    }
  };

  const value = {
    checking: '',
    on: 'On',
    off: 'Turn on',
    blocked: Platform.OS === 'web' ? 'Blocked' : 'Off in Settings',
    'needs-home-screen': 'Add to Home Screen',
    unsupported: 'Not available here',
  }[state];

  return <SettingsRow icon={state === 'on' ? 'bell' : 'bellOff'} title={Platform.OS === 'web' ? 'This browser' : 'This phone'} value={busy ? '…' : value} onPress={turnOn} />;
}

export function NotificationSettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const [pauseOpen, setPauseOpen] = useState(false);
  const s = settings.data;
  const paused = !!s?.pause_all_until && Date.parse(s.pause_all_until) > Date.now();

  const pause = (minutes: number | null) => {
    update.mutate({ pause_all_until: minutes ? new Date(Date.now() + minutes * 60_000).toISOString() : null });
    setPauseOpen(false);
    haptics.selection();
  };

  return (
    <Screen scroll>
      <Header back overline="Settings" title="Notifications" />
      {!s ? (
        <Loading />
      ) : (
        <Animated.View entering={FadeIn.duration(250)}>
          <SettingsGroup>
            <PushDeviceRow />
            <SettingsRow
              icon={paused ? 'bellOff' : 'bell'}
              title="Pause all"
              value={paused ? `Until ${new Date(s.pause_all_until as string).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` : 'Off'}
              onPress={() => setPauseOpen(true)}
            />
          </SettingsGroup>
          <SettingsGroup title="Tell me about">
            {NOTIFY.map((n) => (
              <SettingsToggle
                key={n.key}
                title={n.title}
                description={n.description}
                value={s.notify[n.key]}
                onChange={(v) => update.mutate({ notify: { ...s.notify, [n.key]: v } })}
                disabled={paused}
              />
            ))}
          </SettingsGroup>
        </Animated.View>
      )}

      <Sheet visible={pauseOpen} onClose={() => setPauseOpen(false)} title="Pause all notifications">
        <View style={styles.stack}>
          {[
            { label: '15 minutes', m: 15 },
            { label: '1 hour', m: 60 },
            { label: '8 hours', m: 480 },
            { label: 'Until tomorrow', m: 24 * 60 },
          ].map((o) => (
            <Button key={o.label} title={o.label} variant="secondary" onPress={() => pause(o.m)} />
          ))}
          {paused ? <Button title="Turn notifications back on" variant="ghost" onPress={() => pause(null)} /> : null}
        </View>
      </Sheet>
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Privacy
// ─────────────────────────────────────────────────────────────
export function PrivacySettings() {
  const profile = useOwnProfile();
  const flags = useProfileFlags();
  const settings = useSettings();
  const update = useUpdateSettings();
  const p = profile.data;
  const s = settings.data;

  return (
    <Screen scroll>
      <Header back overline="Settings" title="Privacy" />
      <SettingsGroup title="Visibility">
        <SettingsToggle title="Ghost mode" description="Hide yourself from Nearby and venues entirely." value={p?.ghost_mode ?? false} onChange={(v) => flags.mutate({ ghost_mode: v })} disabled={!p} />
        <SettingsToggle
          title="Show me at venues"
          description="When you're checked in, others there can see your first name."
          value={p?.show_at_venues ?? true}
          onChange={(v) => flags.mutate({ show_at_venues: v })}
          disabled={!p}
        />
        <SettingsToggle title="Hide my vibe score" description="Others won't see how well you match them." value={s?.hide_vibe ?? false} onChange={(v) => update.mutate({ hide_vibe: v })} disabled={!s} />
      </SettingsGroup>
      <SettingsGroup
        title="Before you connect"
        footer="Until a request is accepted, people only see your first letter, age, badges, vibe and a distance band. Never your photos, full name, Instagram or exact location."
      >
        <SettingsRow icon="eyeOff" title="What people see first" value="Initial + badges" />
      </SettingsGroup>
      <SettingsGroup title="Snaps">
        <SettingsToggle title="Screenshot alerts" description="Tell me when someone screenshots my snap or story." value={s?.screenshot_alerts ?? true} onChange={(v) => update.mutate({ screenshot_alerts: v })} disabled={!s} />
      </SettingsGroup>
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Location & check-ins
// ─────────────────────────────────────────────────────────────
export function LocationSettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const [perm, setPerm] = useState<string>('…');
  const s = settings.data;

  useEffect(() => {
    Location.getForegroundPermissionsAsync()
      .then((r) => setPerm(r.granted ? 'While using' : r.canAskAgain ? 'Not yet' : 'Off'))
      .catch(() => setPerm('Unavailable'));
  }, []);

  return (
    <Screen scroll>
      <Header back overline="Settings" title="Location & check-ins" />
      <SettingsGroup footer="Circle never shows your exact location to anyone, only roughly how far away you are.">
        <SettingsRow icon="pin" title="Location access" value={perm} onPress={Platform.OS === 'web' ? undefined : () => Linking.openSettings()} />
      </SettingsGroup>
      <SettingsGroup title="Check-ins">
        <SettingsToggle
          title="Auto check-in at venues"
          description="Check in when you've been somewhere 10 minutes. Needs background location."
          value={s?.auto_checkin ?? false}
          onChange={(v) => update.mutate({ auto_checkin: v })}
          disabled={!s}
        />
        <SettingsToggle
          title="Save to Memories"
          description="Keep check-in photos, snaps you send and Circle camera photos in Memories."
          value={s?.save_moments ?? true}
          onChange={(v) => update.mutate({ save_moments: v })}
          disabled={!s}
        />
        <SettingsToggle
          title="Make mini vlogs automatically"
          description="Circle cuts trips and nights into mini vlogs. They stay private until you add them."
          value={s?.auto_memories ?? true}
          onChange={(v) => update.mutate({ auto_memories: v })}
          disabled={!s}
        />
      </SettingsGroup>
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Blocked
// ─────────────────────────────────────────────────────────────
export function BlockedSettings() {
  const blocked = useBlocked();
  const unblock = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('unblock_user', { other: userId });
      if (error) throw error;
    },
    onSuccess: () => blocked.refetch(),
  });

  return (
    <Screen scroll>
      <Header back overline="Settings" title="Blocked" />
      {blocked.isPending ? (
        <Loading />
      ) : blocked.data && blocked.data.length > 0 ? (
        <SettingsGroup footer="They can't see you in Nearby, at venues, or send you requests. They aren't told.">
          {blocked.data.map((b) => (
            <View key={b.user_id} style={styles.blockedRow}>
              <Text numberOfLines={1} variant="bodyMedium" style={styles.flex}>
                {b.first_name}
              </Text>
              <Button title="Unblock" variant="secondary" size="md" onPress={() => unblock.mutate(b.user_id)} />
            </View>
          ))}
        </SettingsGroup>
      ) : (
        <Text variant="secondary" tone="tertiary" style={styles.gapTop}>
          You haven't blocked anyone.
        </Text>
      )}
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Requests, messages, comments, live
// ─────────────────────────────────────────────────────────────
export function InteractionSettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const s = settings.data;
  return (
    <Screen scroll>
      <Header back overline="Settings" title="Requests & comments" />
      {!s ? (
        <Loading />
      ) : (
        <Animated.View entering={FadeIn.duration(250)}>
          <SettingsGroup title="Who can send you requests">
            <ChoiceList
              value={s.requests_from}
              onChange={(v) => update.mutate({ requests_from: v })}
              options={[
                { value: 'everyone', label: 'Everyone' },
                { value: 'nearby', label: 'People nearby or at the same place', description: 'Only people who could actually meet you' },
                { value: 'nobody', label: 'No one', description: 'You can still send requests' },
              ]}
            />
          </SettingsGroup>
          <SettingsGroup title="Comments on your vlogs">
            <ChoiceList
              value={s.comments_from}
              onChange={(v) => update.mutate({ comments_from: v })}
              options={[
                { value: 'everyone', label: 'Everyone' },
                { value: 'circle', label: 'Your Circle only' },
                { value: 'off', label: 'Off' },
              ]}
            />
          </SettingsGroup>
          <SettingsGroup title="Chat when you're live" footer="People who aren't connected appear as their first letter.">
            <ChoiceList
              value={s.live_comments_from}
              onChange={(v) => update.mutate({ live_comments_from: v })}
              options={[
                { value: 'everyone', label: 'Everyone watching' },
                { value: 'circle', label: 'Your Circle only' },
                { value: 'off', label: 'Off' },
              ]}
            />
          </SettingsGroup>
        </Animated.View>
      )}
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Your activity (time on Circle)
// ─────────────────────────────────────────────────────────────
const CHART_H = 120;

function MinutesChart({ data }: { data: { day: string; value: number }[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const today = data.length - 1;
  const shown = picked ?? today;
  return (
    <View accessible accessibilityLabel={`Minutes per day: ${data.map((d) => `${d.day} ${d.value}`).join(', ')}`}>
      <Text variant="caption" tone="secondary">
        {shown === today ? 'Today' : data[shown].day}
      </Text>
      <Text variant="h1">
        {data[shown].value} <Text variant="secondary" tone="secondary">min</Text>
      </Text>
      <View style={styles.chart}>
        {data.map((d, i) => (
          <Pressable
            key={d.day + i}
            onPress={() => setPicked(i === picked ? null : i)}
            style={styles.barSlot}
            accessibilityRole="button"
            accessibilityLabel={`${d.day}: ${d.value} minutes`}
          >
            <View style={styles.barTrack}>
              <View
                style={[
                  styles.bar,
                  { height: Math.max(4, (d.value / max) * CHART_H), backgroundColor: i === shown ? color.accent.text : color.chart.context },
                ]}
              />
            </View>
            <Text variant="caption" tone={i === shown ? 'primary' : 'tertiary'}>
              {d.day.slice(0, 1)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function ActivitySettings() {
  const router = useRouter();
  const activity = useActivity();
  const a = activity.data;
  const avg = a ? Math.round(a.minutes.reduce((t, d) => t + d.value, 0) / a.minutes.length) : 0;
  return (
    <Screen scroll>
      <Header back overline="Settings" title="Your activity" />
      {!a ? (
        <Loading />
      ) : (
        <Animated.View entering={FadeIn.duration(250)}>
          <View style={styles.panel}>
            <MinutesChart data={a.minutes} />
            <Text variant="caption" tone="tertiary" style={styles.gapTopSm}>
              Daily average this week: {avg} min. Tap a day to see it.
            </Text>
          </View>
          <SettingsGroup title="This month">
            <SettingsRow icon="verified" title="Check-ins" value={String(a.checkins)} onPress={() => router.push('/settings/memories')} />
            <SettingsRow icon="film" title="Vlogs watched" value={String(a.vlogs_watched)} />
            <SettingsRow icon="chat" title="Comments" value={String(a.comments)} />
            <SettingsRow icon="users" title="Requests sent" value={String(a.requests_sent)} />
          </SettingsGroup>
        </Animated.View>
      )}
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Data & media
// ─────────────────────────────────────────────────────────────
export function MediaSettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const s = settings.data;
  return (
    <Screen scroll>
      <Header back overline="Settings" title="Data & media" />
      {!s ? (
        <Loading />
      ) : (
        <Animated.View entering={FadeIn.duration(250)}>
          <SettingsGroup title="Autoplay previews" footer="Vlogs and stories play a short muted preview as you scroll.">
            <ChoiceList
              value={s.autoplay}
              onChange={(v) => update.mutate({ autoplay: v })}
              options={[
                { value: 'always', label: 'On Wi-Fi and mobile data' },
                { value: 'wifi', label: 'On Wi-Fi only' },
                { value: 'never', label: 'Never' },
              ]}
            />
          </SettingsGroup>
          <SettingsGroup title="Uploads">
            <SettingsToggle title="Upload in highest quality" description="Vlogs and photos upload at full resolution. Uses more data." value={s.upload_hd} onChange={(v) => update.mutate({ upload_hd: v })} />
            <SettingsToggle title="Save captured photos to your phone" value={s.save_to_phone} onChange={(v) => update.mutate({ save_to_phone: v })} />
          </SettingsGroup>
        </Animated.View>
      )}
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Language & translation
// ─────────────────────────────────────────────────────────────
export function LanguageSettings() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const s = settings.data;
  return (
    <Screen scroll>
      <Header back overline="Settings" title="Language" />
      {!s ? (
        <Loading />
      ) : (
        <Animated.View entering={FadeIn.duration(250)}>
          <SettingsGroup title="Translation">
            <SettingsToggle
              title="Translate chats"
              description="Show messages in your language, with the original a tap away."
              value={s.translate_chats}
              onChange={(v) => update.mutate({ translate_chats: v })}
            />
          </SettingsGroup>
          <SettingsGroup title="App language">
            <ChoiceList
              value={s.language}
              onChange={(v) => update.mutate({ language: v })}
              options={LANGUAGES.map((l) => ({ value: l.code, label: l.native, description: l.native === l.name ? undefined : l.name }))}
            />
          </SettingsGroup>
        </Animated.View>
      )}
    </Screen>
  );
}

// ─────────────────────────────────────────────────────────────
// Help & about
// ─────────────────────────────────────────────────────────────
export function AboutSettings() {
  return (
    <Screen scroll>
      <Header back overline="Settings" title="Help & about" />
      <SettingsGroup title="Help">
        <SettingsRow icon="help" title="Help centre" onPress={() => Linking.openURL('mailto:help@circle.app?subject=Circle%20help')} />
        <SettingsRow icon="shield" title="Report a problem" onPress={() => Linking.openURL('mailto:help@circle.app?subject=Problem%20report')} />
        <SettingsRow icon="pin" title="How check-ins work" subtitle="Being inside the venue (by GPS), the venue code and a live photo" />
      </SettingsGroup>
      <SettingsGroup title="About">
        <SettingsRow icon="lock" title="Privacy policy" onPress={() => Linking.openURL('https://circle.app/privacy')} />
        <SettingsRow icon="info" title="Terms of use" onPress={() => Linking.openURL('https://circle.app/terms')} />
        <SettingsRow icon="globe" title="Open-source licences" />
      </SettingsGroup>
      <View style={styles.about}>
        <Icon name="circle" size={28} color={color.text.primary} />
        <Text variant="caption" tone="tertiary" align="center">
          Circle is for adults 18 and over.{'\n'}Version 1.0
        </Text>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  loading: {
    gap: space.lg,
    marginTop: space.lg,
  },
  stack: {
    gap: space.md,
  },
  gapTop: {
    marginTop: space.xl,
  },
  gapTopSm: {
    marginTop: space.md,
  },
  meter: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.bg.elevated,
    overflow: 'hidden',
  },
  // Out of flow and childless, so animating its width lays nothing else out again
  meterFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 2,
  },
  strength: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: -space.xs,
  },
  blockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  panel: {
    marginTop: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    marginTop: space.lg,
  },
  barSlot: {
    flex: 1,
    alignItems: 'center',
    gap: space.sm,
  },
  barTrack: {
    height: CHART_H,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '62%',
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  about: {
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xxl,
    marginBottom: space.xl,
  },
}));
