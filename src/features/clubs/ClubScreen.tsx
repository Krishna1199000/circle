import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Divider, Header, Icon, Skeleton, StateView, Text, color, hairline, radius, screenPadding, space, themedStyles } from '@/ui';
import { price, timeLabel } from '@/features/explore/format';
import type { ClubNight } from '@/types/clubs';
import { useClubHome } from './api';

/** A club on Circle: its upcoming nights. Pick one to book entry or a table. */
export function ClubScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const home = useClubHome(id);

  if (home.isError) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.padded}>
          <Header back />
          <StateView icon="stage" title="Couldn't load this club." body="Check your connection and try again." actionLabel="Try again" onAction={() => home.refetch()} />
        </View>
      </SafeAreaView>
    );
  }

  const h = home.data;
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header back overline="Book on Circle" title={h?.venue.name ?? ' '} />
        {h?.venue.area ? (
          <Text variant="secondary" tone="secondary" style={styles.area}>
            {h.venue.area}
          </Text>
        ) : null}

        {h?.is_staff ? (
          <Pressable
            onPress={() => router.push({ pathname: '/club-admin/[id]', params: { id: h.venue.id } })}
            style={styles.staff}
            accessibilityRole="button"
          >
            <Icon name="key" size={18} color={color.accent.text} />
            <Text variant="secondaryMedium" style={styles.flex}>
              You manage this club
            </Text>
            <Text variant="caption" tone="accent">
              Open dashboard
            </Text>
          </Pressable>
        ) : null}

        <Text variant="overline" tone="tertiary" style={styles.section}>
          Coming up
        </Text>

        {home.isPending ? (
          <View style={styles.list}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={88} corner={radius.lg} />
            ))}
          </View>
        ) : h && h.nights.length > 0 ? (
          <View style={styles.list}>
            {h.nights.map((n, i) => (
              <React.Fragment key={n.id}>
                {i > 0 ? <Divider /> : null}
                <NightRow night={n} onPress={() => router.push({ pathname: '/club/night/[id]', params: { id: n.id } })} />
              </React.Fragment>
            ))}
          </View>
        ) : (
          <StateView
            icon="calendar"
            title="No nights listed yet."
            body="When this club opens bookings on Circle, its nights show up here: entry, couples, tables and all."
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function NightRow({ night, onPress }: { night: ClubNight; onPress: () => void }) {
  const d = new Date(night.starts_at);
  const live = Date.parse(night.starts_at) <= Date.now();
  const bits = [
    night.from_price !== null ? (night.from_price === 0 ? 'Free entry' : `Entry from ${price(night.from_price)}`) : null,
    night.tables_open && night.tables_left > 0 ? `${night.tables_left} ${night.tables_left === 1 ? 'table' : 'tables'} left` : null,
  ].filter(Boolean);
  const soldOut = night.entries_left === 0 && night.tables_left === 0;

  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`${night.title || 'Club night'}, ${d.toDateString()}`}>
      <View style={styles.date}>
        <Text variant="overline" tone={live ? 'live' : 'secondary'}>
          {live ? 'Now' : d.toLocaleDateString('en-IN', { weekday: 'short' })}
        </Text>
        <Text variant="h2">{d.getDate()}</Text>
        <Text variant="caption" tone="tertiary">
          {d.toLocaleDateString('en-IN', { month: 'short' })}
        </Text>
      </View>
      <View style={styles.flex}>
        <Text variant="bodyMedium" numberOfLines={1}>
          {night.title || 'Club night'}
        </Text>
        {night.lineup ? (
          <Text variant="secondary" tone="secondary" numberOfLines={1}>
            {night.lineup}
          </Text>
        ) : null}
        <Text variant="caption" tone={soldOut ? 'danger' : 'tertiary'} numberOfLines={1}>
          {soldOut ? 'Fully booked' : [timeLabel(night.starts_at), ...bits].join(' · ')}
        </Text>
      </View>
      {night.image ? <Image source={{ uri: night.image }} style={styles.thumb} contentFit="cover" /> : <Icon name="chevron" size={18} color={color.text.tertiary} />}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.bg.canvas },
  padded: { paddingHorizontal: screenPadding },
  content: { paddingHorizontal: screenPadding, paddingBottom: space.xxxl },
  area: { marginTop: -space.sm },
  flex: { flex: 1, gap: 2 },
  staff: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.xl,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.sm,
    borderWidth: hairline,
    borderColor: color.accent.line,
    backgroundColor: color.accent.soft,
  },
  section: { marginTop: space.xxl, marginBottom: space.sm },
  list: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.lg },
  date: { width: 48, alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: radius.xs },
}));
