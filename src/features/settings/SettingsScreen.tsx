import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import Constants from 'expo-constants';
import { Avatar, Header, Icon, Screen, Text, ToggleRow, color, font, hairline, radius, space, useTheme, type IconName, themedStyles } from '@/ui';
import { useStress } from '@/ui/stress';
import { signOut, useOwnProfile, useUserId } from '@/features/auth/session';
import { useUserView } from '@/features/profile/api';
import { useSignedUrl } from '@/lib/media';
import { SettingsGroup, SettingsRow } from './components';
import { LANGUAGES, useSettings } from './api';
import { useBlocked } from './pages';
import { useClubAdminVenues } from '@/features/clubs/api';

interface Entry {
  group: string;
  icon: IconName;
  title: string;
  subtitle?: string;
  value?: string;
  badge?: string;
  href?: Href;
  onPress?: () => void;
  danger?: boolean;
  keywords?: string;
}

/** Settings, Instagram-style: your profile up top, searchable, grouped by what you're trying to do. */
export function SettingsScreen() {
  const router = useRouter();
  const profile = useOwnProfile();
  const settings = useSettings();
  const blocked = useBlocked();
  const clubs = useClubAdminVenues();
  const theme = useTheme();
  const [q, setQ] = useState('');
  const p = profile.data;
  const s = settings.data;
  const me = useUserId();
  const view = useUserView(me ?? '');
  const photo = useSignedUrl('profile-photos', view.data?.view === 'full' ? view.data.photos[0] : null);

  const entries: Entry[] = useMemo(
    () => [
      { group: 'Your account', icon: 'account', title: 'Account', subtitle: 'Personal details, username, delete account', href: '/settings/account', keywords: 'name email username birthday delete' },
      {
        group: 'Your account',
        icon: 'key',
        title: 'Password & security',
        value: s ? (s.has_password ? 'On' : 'Add') : undefined,
        href: '/settings/password',
        keywords: 'password login devices two-step security',
      },

      {
        group: 'How you use Circle',
        icon: 'memories',
        title: 'Memories',
        subtitle: 'Your places, snaps and mini vlogs. Only you can see them.',
        badge: 'NEW',
        href: '/settings/memories',
        keywords: 'archive memories stories history trips vlogs',
      },
      { group: 'How you use Circle', icon: 'ticket', title: 'Your plans', subtitle: 'Bookings, tickets and RSVPs', href: '/plans', keywords: 'tickets bookings' },
      ...(clubs.data && clubs.data.length > 0
        ? [{ group: 'How you use Circle', icon: 'key' as const, title: 'Club dashboard', subtitle: 'Nights, floor map, door and team', href: '/club-admin', keywords: 'club owner manager door scan tables' }]
        : []),
      {
        group: 'How you use Circle',
        icon: 'stage',
        title: 'Circle Stage',
        subtitle: 'Your artist profile: get booked as a DJ, singer, photographer…',
        badge: 'ARTISTS',
        href: '/stage',
        keywords: 'artist dj singer band musician perform book gigs stage',
      },
      { group: 'How you use Circle', icon: 'users', title: 'Plus One', subtitle: 'Couple entry: your requests and matches', href: '/plusone', keywords: 'couple entry plus one club stag' },
      { group: 'How you use Circle', icon: 'chart', title: 'Your activity', subtitle: 'Time on Circle, check-ins, comments', href: '/settings/activity', keywords: 'time spent' },
      {
        group: 'How you use Circle',
        icon: 'bell',
        title: 'Notifications',
        value: s?.pause_all_until && Date.parse(s.pause_all_until) > Date.now() ? 'Paused' : undefined,
        href: '/settings/notifications',
        keywords: 'push alerts mute',
      },

      {
        group: 'Who can see you',
        icon: 'lock',
        title: 'Privacy',
        value: p?.ghost_mode ? 'Ghost mode' : undefined,
        href: '/settings/privacy',
        keywords: 'ghost private hidden vibe screenshot',
      },
      { group: 'Who can see you', icon: 'pin', title: 'Location & check-ins', href: '/settings/location', keywords: 'gps auto check-in venues' },
      { group: 'Who can see you', icon: 'hand', title: 'Blocked', value: blocked.data ? String(blocked.data.length) : undefined, href: '/settings/blocked', keywords: 'block' },

      {
        group: 'How others reach you',
        icon: 'users',
        title: 'Requests & messages',
        value: s ? { everyone: 'Everyone', nearby: 'People nearby', nobody: 'No one' }[s.requests_from] : undefined,
        href: '/settings/interactions',
        keywords: 'requests messages chat',
      },
      { group: 'How others reach you', icon: 'chat', title: 'Comments & live', href: '/settings/interactions', keywords: 'comments live stream' },

      { group: 'Your app and media', icon: 'contrast', title: 'Appearance', subtitle: 'Day, night or auto', value: theme.mode === 'system' ? 'Auto' : theme.mode === 'light' ? 'Day' : 'Night', href: '/settings/appearance', keywords: 'theme dark light mode night day' },
      { group: 'Your app and media', icon: 'download', title: 'Data & media', subtitle: 'Autoplay, upload quality', href: '/settings/media', keywords: 'data saver autoplay wifi quality' },
      {
        group: 'Your app and media',
        icon: 'translate',
        title: 'Language & translation',
        value: s ? LANGUAGES.find((l) => l.code === s.language)?.native : undefined,
        href: '/settings/language',
        keywords: 'language translate',
      },

      { group: 'More', icon: 'help', title: 'Help & about', href: '/settings/about', keywords: 'help support terms privacy policy' },
      { group: 'Login', icon: 'signOut', title: 'Log out', onPress: signOut, danger: true, keywords: 'sign out logout' },
    ],
    [s, p?.ghost_mode, blocked.data, theme.mode, clubs.data],
  );

  const needle = q.trim().toLowerCase();
  const shown = needle ? entries.filter((e) => `${e.title} ${e.subtitle ?? ''} ${e.keywords ?? ''}`.toLowerCase().includes(needle)) : entries;
  const groups = [...new Set(shown.map((e) => e.group))];

  return (
    <Screen scroll>
      <Header back title="Settings" />

      <View style={styles.search}>
        <Icon name="search" size={18} color={color.text.tertiary} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search settings"
          placeholderTextColor={color.text.tertiary}
          style={styles.searchInput}
          autoCorrect={false}
          accessibilityLabel="Search settings"
        />
      </View>

      {!needle ? (
        <Animated.View entering={FadeIn.duration(300)}>
          <Pressable onPress={() => router.push('/edit-profile')} style={styles.profile} accessibilityRole="button" accessibilityLabel="Edit profile">
            <Avatar size={56} uri={photo.data} initial={p?.first_name ?? ''} />
            <View style={styles.flex}>
              <Text variant="title" numberOfLines={1}>
                {p?.full_name ?? p?.first_name ?? ' '}
              </Text>
              <Text numberOfLines={1} variant="caption" tone="secondary">
                {p?.username ? `@${p.username}` : 'Add a username'}
              </Text>
            </View>
            <Text variant="caption" tone="secondary">
              Edit profile
            </Text>
            <Icon name="chevron" size={15} color={color.text.tertiary} />
          </Pressable>
        </Animated.View>
      ) : null}

      {groups.map((g) => (
        <SettingsGroup key={g} title={g}>
          {shown
            .filter((e) => e.group === g)
            .map((e) => (
              <SettingsRow
                key={e.title}
                icon={e.icon}
                title={e.title}
                subtitle={e.subtitle}
                value={e.value}
                badge={e.badge}
                danger={e.danger}
                chevron={!e.danger}
                onPress={e.onPress ?? (e.href ? () => router.push(e.href as Href) : undefined)}
              />
            ))}
        </SettingsGroup>
      ))}

      {needle && shown.length === 0 ? (
        <Text variant="secondary" tone="tertiary" style={styles.empty}>
          Nothing matches “{q}”.
        </Text>
      ) : null}

      {__DEV__ ? <StressRow /> : null}

      <Text variant="caption" tone="tertiary" align="center" style={styles.version}>
        {`Circle · version ${Constants.expoConfig?.version ?? '1.1.0'}`}
      </Text>
    </Screen>
  );
}

/** Development builds only: the break-ui switch (see src/ui/stress.ts). */
function StressRow() {
  const { on, toggle } = useStress();
  return (
    <SettingsGroup title="Developer">
      <ToggleRow
        title="Worst-case data"
        description="Triples every text and hides every photo, to see which layouts break."
        value={on}
        onChange={toggle}
      />
    </SettingsGroup>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
    marginTop: -space.md,
  },
  searchInput: {
    flex: 1,
    fontFamily: font.sans,
    fontSize: 15,
    color: color.text.primary,
    paddingVertical: space.sm,
    outlineWidth: 0,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.xl,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  empty: {
    marginTop: space.xl,
  },
  version: {
    marginTop: space.xxl,
    marginBottom: space.xl,
  },
}));
