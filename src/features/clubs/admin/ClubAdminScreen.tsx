import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Avatar,
  Button,
  Chip,
  Divider,
  Header,
  Icon,
  IconButton,
  Input,
  Segmented,
  Skeleton,
  StateView,
  Text,
  color,
  radius,
  screenPadding,
  space,
  themedStyles,
  toast,
} from '@/ui';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { dayLabel, price, timeLabel } from '@/features/explore/format';
import type { AdminNight, ClubAdminHome } from '@/types/clubs';
import { useClubAdmin, useNightGuests, useSetStaff } from '../api';
import { FloorMap } from '../FloorMap';
import { count } from '@/lib/plural';

type Tab = 'nights' | 'floor' | 'door' | 'team';

/** One club, for its team: nights and sales, the floor map, the door list, who works here. */
export function ClubAdminScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useClubAdmin(id);
  const [tab, setTab] = useState<Tab>('nights');

  if (q.isError) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.padded}>
          <Header back />
          <StateView icon="key" title={friendlyError(q.error, "Couldn't load this club.")} actionLabel="Try again" onAction={() => q.refetch()} />
        </View>
      </SafeAreaView>
    );
  }

  const h = q.data;
  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Header back overline="Club dashboard" title={h?.venue.name ?? ' '} />
        <View style={styles.tabs}>
          <Segmented
            items={[
              { value: 'nights', label: 'Nights' },
              { value: 'floor', label: 'Floor' },
              { value: 'door', label: 'Door' },
              { value: 'team', label: 'Team' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>
        {!h ? (
          <View style={styles.gap}>
            <Skeleton height={72} corner={radius.sm} />
            <Skeleton height={72} corner={radius.sm} />
          </View>
        ) : tab === 'nights' ? (
          <NightsTab home={h} />
        ) : tab === 'floor' ? (
          <FloorTab home={h} />
        ) : tab === 'door' ? (
          <DoorTab home={h} />
        ) : (
          <TeamTab home={h} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function NightsTab({ home }: { home: ClubAdminHome }) {
  const router = useRouter();
  const venue = home.venue.id;
  const open = (night?: string) => router.push({ pathname: '/club-admin/night', params: night ? { venue, id: night } : { venue } });

  return (
    <View style={styles.gap}>
      {home.can_edit ? <Button title="Add a night" variant="secondary" icon={<Icon name="plus" size={18} />} onPress={() => open()} /> : null}
      {home.nights.length === 0 ? (
        <StateView icon="calendar" title="No nights yet." body="Add a night with its entry prices (stag, couple, ladies, guestlist) and guests can book it on Circle." />
      ) : (
        home.nights.map((n, i) => (
          <React.Fragment key={n.id}>
            {i > 0 ? <Divider /> : null}
            <NightSummary night={n} onPress={home.can_edit ? () => open(n.id) : undefined} />
          </React.Fragment>
        ))
      )}
    </View>
  );
}

function NightSummary({ night, onPress }: { night: AdminNight; onPress?: () => void }) {
  const sold = night.entries.reduce((s, e) => s + e.sold, 0);
  const revenue = night.entries.reduce((s, e) => s + e.sold * e.price, 0);
  const status = night.status === 'live' ? null : night.status === 'draft' ? 'Draft' : 'Cancelled';
  return (
    <Pressable style={styles.night} onPress={onPress} disabled={!onPress} accessibilityRole="button">
      <View style={styles.flex}>
        <Text variant="bodyMedium" numberOfLines={1}>
          {night.title || 'Club night'}
          {status ? <Text variant="caption" tone={night.status === 'cancelled' ? 'danger' : 'tertiary'}>{`  ${status}`}</Text> : null}
        </Text>
        <Text variant="caption" tone="secondary">
          {dayLabel(night.starts_at)} · {timeLabel(night.starts_at)}–{timeLabel(night.ends_at)}
        </Text>
        <Text variant="caption" tone="tertiary">
          {count(night.booked, 'booking')} · {count(night.guests, 'guest')} · {night.admitted} in{sold ? ` · ${sold} entries (${price(revenue)})` : ''}
        </Text>
      </View>
      {onPress ? <Icon name="edit" size={18} color={color.text.tertiary} /> : null}
    </Pressable>
  );
}

function FloorTab({ home }: { home: ClubAdminHome }) {
  const router = useRouter();
  const has = home.tables.length > 0 && home.layout;
  return (
    <View style={styles.gap}>
      {has ? (
        <>
          <FloorMap layout={home.layout!} tables={home.tables} />
          <Text variant="caption" tone="tertiary">
            {home.tables.length} bookable {home.tables.length === 1 ? 'table' : 'tables'} ·{' '}
            {home.tables.reduce((s, t) => s + t.seats_max, 0)} seats
          </Text>
        </>
      ) : (
        <StateView
          icon="map"
          title="No floor map yet."
          body="Draw your club once (tables, booths, VIP, bar and stage) and guests pick their table like seats at the cinema."
        />
      )}
      {home.can_edit ? (
        <>
          <Button
            title={has ? 'Edit floor map' : 'Draw the floor map'}
            onPress={() => router.push({ pathname: '/club-admin/layout/[id]', params: { id: home.venue.id } })}
          />
          <Button
            title="Food & drinks menu"
            variant="secondary"
            onPress={() => router.push({ pathname: '/club-admin/menu', params: { venue: home.venue.id, name: home.venue.name } })}
          />
        </>
      ) : null}
    </View>
  );
}

function DoorTab({ home }: { home: ClubAdminHome }) {
  const router = useRouter();
  const now = Date.now();
  // Tonight's night first: the one the door is open for (2 h either side)
  const nights = useMemo(
    () => home.nights.filter((n) => n.status === 'live' && Date.parse(n.ends_at) + 2 * 3600_000 > now),
    [home.nights, now],
  );
  const [nightId, setNightId] = useState<string | null>(nights[0]?.id ?? null);
  const guests = useNightGuests(nightId);
  const night = nights.find((n) => n.id === nightId) ?? null;

  if (nights.length === 0) {
    return <StateView icon="qr" title="No nights coming up." body="The door list and the scanner open for each night you add." />;
  }

  return (
    <View style={styles.gap}>
      {nights.length > 1 ? (
        <View style={styles.chips}>
          {nights.slice(0, 6).map((n) => (
            <Chip key={n.id} label={`${dayLabel(n.starts_at)}${n.title ? ` · ${n.title}` : ''}`} selected={n.id === nightId} onPress={() => setNightId(n.id)} />
          ))}
        </View>
      ) : null}
      <Button
        title="Scan passes"
        icon={<Icon name="qr" size={18} color={color.accent.on} />}
        onPress={() => night && router.push({ pathname: '/club-admin/door', params: { venue: home.venue.id, night: night.id } })}
      />
      <Text variant="overline" tone="tertiary" style={styles.section}>
        Guest list{guests.data ? ` · ${guests.data.reduce((s, b) => s + b.admitted, 0)}/${guests.data.reduce((s, b) => s + b.guests, 0)} in` : ''}
      </Text>
      {guests.isPending ? (
        <Skeleton height={56} corner={radius.sm} />
      ) : !guests.data || guests.data.length === 0 ? (
        <Text variant="secondary" tone="tertiary">
          No bookings for this night yet.
        </Text>
      ) : (
        guests.data.map((b, i) => (
          <React.Fragment key={b.id}>
            {i > 0 ? <Divider /> : null}
            <View style={styles.guest}>
              <Avatar size={36} initial={b.guest?.name?.[0] ?? '?'} />
              <View style={styles.flex}>
                <Text variant="secondaryMedium" numberOfLines={1}>
                  {b.guest?.name ?? 'Guest'}
                </Text>
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {b.kind === 'table' ? `Table ${b.item?.label ?? ''}` : `${b.qty} × ${b.item?.label ?? 'Entry'}`} · {b.guests} {b.guests === 1 ? 'person' : 'people'}
                  {b.amount > 0 ? ` · ${price(b.amount)}` : ''}
                </Text>
              </View>
              <Text variant="caption" tone={b.admitted >= b.guests ? 'live' : b.admitted > 0 ? 'primary' : 'tertiary'}>
                {b.admitted >= b.guests ? 'In' : `${b.admitted}/${b.guests}`}
              </Text>
            </View>
          </React.Fragment>
        ))
      )}
    </View>
  );
}

const ROLES = [
  { value: 'manager', label: 'Manager', hint: 'Nights, floor map and door' },
  { value: 'door', label: 'Door', hint: 'Scans passes only' },
  { value: 'owner', label: 'Owner', hint: 'Everything, including the team' },
] as const;

function TeamTab({ home }: { home: ClubAdminHome }) {
  const set = useSetStaff(home.venue.id);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<(typeof ROLES)[number]['value']>('door');

  const add = () => {
    const u = username.trim().replace(/^@/, '');
    if (!u) return;
    set.mutate(
      { username: u, role },
      {
        onSuccess: () => {
          setUsername('');
          toast(`Added @${u}.`);
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );
  };

  const remove = async (u: string | null, name: string | null) => {
    if (!u) return;
    if (!(await confirm(`Remove ${name ?? `@${u}`}?`, "They'll lose access to this club's dashboard.", 'Remove'))) return;
    set.mutate({ username: u, role: 'remove' }, { onError: (e) => toast(friendlyError(e), 'danger') });
  };

  return (
    <View style={styles.gap}>
      {home.staff.length === 0 ? (
        <Text variant="secondary" tone="tertiary">
          No one on the team yet.
        </Text>
      ) : (
        home.staff.map((s, i) => (
          <React.Fragment key={s.user_id}>
            {i > 0 ? <Divider /> : null}
            <View style={styles.guest}>
              <Avatar size={36} initial={s.name?.[0] ?? '?'} />
              <View style={styles.flex}>
                <Text numberOfLines={1} variant="secondaryMedium">{s.name ?? 'Someone'}</Text>
                <Text numberOfLines={1} variant="caption" tone="secondary">
                  {s.username ? `@${s.username} · ` : ''}
                  {ROLES.find((r) => r.value === s.role)?.label ?? s.role}
                </Text>
              </View>
              <IconButton name="close" size={18} onPress={() => remove(s.username, s.name)} accessibilityLabel={`Remove ${s.name ?? 'staff member'}`} />
            </View>
          </React.Fragment>
        ))
      )}

      <Text variant="overline" tone="tertiary" style={styles.section}>
        Add someone
      </Text>
      <Input value={username} onChangeText={setUsername} placeholder="Their Circle username" prefix="@" autoCapitalize="none" autoCorrect={false} />
      <View style={styles.chips}>
        {ROLES.map((r) => (
          <Chip key={r.value} label={r.label} selected={role === r.value} onPress={() => setRole(r.value)} />
        ))}
      </View>
      <Text variant="caption" tone="tertiary">
        {ROLES.find((r) => r.value === role)?.hint}
      </Text>
      <Button title="Add to the team" variant="secondary" onPress={add} loading={set.isPending} disabled={!username.trim()} />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.bg.canvas },
  padded: { paddingHorizontal: screenPadding },
  content: { paddingHorizontal: screenPadding, paddingBottom: space.xxxl },
  tabs: { marginTop: space.lg, marginBottom: space.xl },
  gap: { gap: space.md },
  flex: { flex: 1, gap: 2 },
  night: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  section: { marginTop: space.lg },
  guest: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
}));
