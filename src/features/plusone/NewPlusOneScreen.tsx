import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Chip, Header, Icon, Input, Screen, Skeleton, Text, color, hairline, radius, space, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { useOwnProfile } from '@/features/auth/session';
import { useExploreList } from '@/features/explore/api';
import { DateChips, SlotChips } from '@/features/explore/components';
import { nextDays, price, withSlot } from '@/features/explore/format';
import { EntryPricesCard } from './components';
import { useCreatePlusOne } from './api';
import type { Venue } from '@/types/explore';
import type { LookingFor } from '@/types/plusone';

const SLOTS = ['9:00 PM', '10:00 PM', '10:30 PM', '11:00 PM', '11:30 PM'];

const doorLine = (v: Venue) =>
  v.entry ? `Couple ${v.entry.couple ? price(v.entry.couple) : 'free'} · Stag ${v.entry.stag === null ? 'no entry' : price(v.entry.stag)}` : '';

/** Post a Plus One request: which club, when, who you're looking for. */
export function NewPlusOneScreen() {
  const { venue } = useLocalSearchParams<{ venue?: string }>();
  const router = useRouter();
  const me = useOwnProfile();
  const clubs = useExploreList('clubs');
  const create = useCreatePlusOne();
  const days = useMemo(() => nextDays(7), []);
  const [venueId, setVenueId] = useState<string | null>(venue ?? null);
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<string | null>('10:30 PM');
  const [lookingFor, setLookingFor] = useState<LookingFor>('anyone');
  const [note, setNote] = useState('');

  // Couple entry is usually a man and a woman: default to the other
  useEffect(() => {
    const g = me.data?.gender;
    if (g === 'man') setLookingFor('women');
    else if (g === 'woman') setLookingFor('men');
  }, [me.data?.gender]);

  const list = clubs.data?.kind === 'venues' ? clubs.data.items.filter((v) => v.entry) : [];
  const chosen = list.find((v) => v.id === venueId);

  const post = () => {
    if (!chosen) return;
    create.mutate(
      { venue_id: chosen.id, starts_at: withSlot(days[day], slot), note, looking_for: lookingFor },
      {
        onSuccess: (r) => {
          haptics.success();
          toast('Sent to people nearby.');
          router.replace({ pathname: '/plusone/[id]', params: { id: r.id } });
        },
        onError: (e) => toast(friendlyError(e, 'You already have an open request.'), 'danger'),
      },
    );
  };

  return (
    <Screen scroll footer={<Button title="Send to people nearby" variant="brand" onPress={post} loading={create.isPending} disabled={!chosen} />}>
      <Header back overline="Plus One" title="Find a +1" />

      <Text variant="title" style={styles.label}>
        Which club?
      </Text>
      {clubs.isPending ? (
        <Skeleton width="100%" height={120} corner={radius.lg} />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clubs} style={styles.rail}>
          {list.map((v) => {
            const on = v.id === venueId;
            return (
              <Pressable key={v.id} onPress={() => setVenueId(v.id)} style={[styles.club, on && styles.clubOn]} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={v.name}>
                <Image source={{ uri: v.image }} style={styles.clubImage} contentFit="cover" />
                <View style={styles.clubText}>
                  <Text variant="secondaryMedium" numberOfLines={1}>
                    {v.name}
                  </Text>
                  <Text variant="caption" tone="tertiary" numberOfLines={1}>
                    {doorLine(v)}
                  </Text>
                </View>
                {on ? (
                  <View style={styles.check}>
                    <Icon name="check" size={12} color={color.accent.on} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      {chosen?.entry ? (
        <View style={styles.entry}>
          <EntryPricesCard entry={chosen.entry} />
        </View>
      ) : null}

      <Text variant="title" style={styles.label}>
        When?
      </Text>
      <DateChips days={days} value={day} onChange={setDay} />
      <View style={styles.gap}>
        <SlotChips slots={SLOTS} value={slot} onChange={setSlot} />
      </View>

      <Text variant="title" style={styles.label}>
        Looking for
      </Text>
      <View style={styles.chips}>
        {(
          [
            ['women', 'A woman'],
            ['men', 'A man'],
            ['anyone', 'Anyone'],
          ] as [LookingFor, string][]
        ).map(([v, l]) => (
          <Chip key={v} label={l} selected={lookingFor === v} onPress={() => setLookingFor(v)} />
        ))}
      </View>

      <Text variant="title" style={styles.label}>
        A note (optional)
      </Text>
      <Input value={note} onChangeText={setNote} placeholder="Going for the headliner. Meet at the entrance." maxLength={140} hint={`${note.length}/140`} />

      <View style={styles.privacy}>
        <Icon name="eyeOff" size={16} color={color.text.secondary} />
        <Text variant="caption" tone="secondary" style={styles.flex}>
          People see your first letter, age, badges and vibe. Your name, photos and chat open only with the person you pick.
        </Text>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  label: {
    marginTop: space.xl,
    marginBottom: space.md,
  },
  rail: {
    flexGrow: 0,
    marginHorizontal: -space.xl,
  },
  clubs: {
    gap: space.sm,
    paddingHorizontal: space.xl,
  },
  club: {
    width: 180,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  clubOn: {
    borderColor: color.accent.text,
  },
  clubImage: {
    width: '100%',
    height: 90,
  },
  clubText: {
    padding: space.sm,
    gap: 2,
  },
  check: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  entry: {
    marginTop: space.md,
  },
  gap: {
    marginTop: space.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  privacy: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.xl,
    marginBottom: space.xl,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
}));
