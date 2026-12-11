import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Chip, Header, Input, LoadingView, Screen, StateView, Text, color, hairline, radius, space, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { Stepper } from '@/features/explore/components';
import { nextDays, price } from '@/features/explore/format';
import { AvailabilityChips, isFree } from './components';
import { STAGE_FEE, useArtist, useBookArtist } from './api';
import { EVENT_TYPES, type ArtistEventType } from '@/types/artists';

/** Send a booking request: package, date, what for, where, how many. */
export function BookArtistScreen() {
  const { id, package: initialPkg } = useLocalSearchParams<{ id: string; package?: string }>();
  const router = useRouter();
  const artist = useArtist(id);
  const book = useBookArtist();
  const days = useMemo(() => nextDays(28), []);
  const [pkgId, setPkgId] = useState<string | null>(initialPkg || null);
  const [day, setDay] = useState<number | null>(null);
  const [eventType, setEventType] = useState<ArtistEventType>('House party');
  const [place, setPlace] = useState('');
  const [guests, setGuests] = useState(30);
  const [notes, setNotes] = useState('');

  if (artist.isPending) return <LoadingView />;
  if (artist.isError || !artist.data) {
    return (
      <Screen>
        <StateView title="This artist isn't available." actionLabel="Back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const a = artist.data;
  const pkg = a.packages.find((p) => p.id === pkgId) ?? a.packages[0];
  const firstFree = days.findIndex((d) => isFree(a, d));
  const chosenDay = day ?? (firstFree >= 0 ? firstFree : null);
  const fee = Math.round(pkg.price * STAGE_FEE);
  const ready = chosenDay !== null && place.trim().length > 1;

  const send = () => {
    if (chosenDay === null) return;
    const d = new Date(days[chosenDay]);
    d.setHours(21, 0, 0, 0);
    book.mutate(
      { artist_id: a.id, package_id: pkg.id, date: d.toISOString(), event_type: eventType, place, guests, notes },
      {
        onSuccess: (b) => {
          haptics.success();
          toast(`Request sent to ${a.stage_name}.`);
          router.replace({ pathname: '/plans/[id]', params: { id: b.id, fresh: '1' } });
        },
        onError: (e) => toast(friendlyError(e, 'That date was just taken. Pick another.'), 'danger'),
      },
    );
  };

  return (
    <Screen scroll footer={<Button title={`Send request · ${price(pkg.price + fee)}`} variant="brand" onPress={send} loading={book.isPending} disabled={!ready} />}>
      <Header back overline="Book" title={a.stage_name} />

      <View style={styles.artist}>
        <Image source={{ uri: a.photos[0] }} style={styles.thumb} contentFit="cover" />
        <View style={styles.flex}>
          <Text variant="bodyMedium">{a.kind}</Text>
          <Text variant="caption" tone="tertiary">
            {a.tags.slice(0, 3).join(' · ')}
          </Text>
        </View>
      </View>

      <Text variant="title" style={styles.label}>
        Package
      </Text>
      <View style={styles.stack}>
        {a.packages.map((p) => {
          const on = p.id === pkg.id;
          return (
            <Pressable key={p.id} onPress={() => setPkgId(p.id)} style={[styles.pkg, on && styles.pkgOn]} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={p.name}>
              <View style={styles.flex}>
                <Text numberOfLines={1} variant="bodyMedium">{p.name}</Text>
                <Text variant="caption" tone="tertiary">
                  {p.duration}
                </Text>
              </View>
              <Text variant="title">{price(p.price)}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text variant="title" style={styles.label}>
        Date
      </Text>
      <AvailabilityChips artist={a} days={days} value={chosenDay} onChange={setDay} />

      <Text variant="title" style={styles.label}>
        What’s the occasion?
      </Text>
      <View style={styles.chips}>
        {EVENT_TYPES.map((t) => (
          <Chip key={t} label={t} selected={eventType === t} onPress={() => setEventType(t)} />
        ))}
      </View>

      <View style={styles.fields}>
        <Input label="Where" value={place} onChangeText={setPlace} placeholder="Bandra West, or the venue name" maxLength={80} />
        <Stepper label="Guests" value={guests} min={5} max={500} increment={5} onChange={setGuests} />
        <Input label="Anything they should know" value={notes} onChangeText={setNotes} placeholder="Rooftop, we have speakers, starts at 9" multiline maxLength={300} />
      </View>

      <View style={styles.summary}>
        <Row label={pkg.name} value={price(pkg.price)} />
        <Row label="Circle fee" value={price(fee)} />
        <View style={styles.rule} />
        <Row label="Total" value={price(pkg.price + fee)} bold />
        <Text variant="caption" tone="tertiary">
          Nothing is charged until {a.stage_name} accepts. Pay the artist directly or through Circle once it’s confirmed.
        </Text>
      </View>
    </Screen>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.row}>
      <Text variant={bold ? 'title' : 'secondary'} tone={bold ? 'primary' : 'secondary'} style={styles.flex}>
        {label}
      </Text>
      <Text variant={bold ? 'title' : 'secondaryMedium'}>{value}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  artist: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: -space.md,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
  },
  label: {
    marginTop: space.xl,
    marginBottom: space.md,
  },
  stack: {
    gap: space.sm,
  },
  pkg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
  },
  pkgOn: {
    borderColor: color.accent.text,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  fields: {
    marginTop: space.xl,
    gap: space.lg,
  },
  summary: {
    marginTop: space.xl,
    marginBottom: space.xl,
    padding: space.lg,
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rule: {
    height: hairline,
    backgroundColor: color.line.subtle,
    marginVertical: space.xs,
  },
}));
