import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Button, Divider, Header, Input, Screen, Skeleton, Text, color, font, hairline, radius, space, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { DateChips, Stepper } from '@/features/explore/components';
import { nextDays, price, withSlot } from '@/features/explore/format';
import { useArtistTiers, useExploreList, useHostClub } from '@/features/explore/api';

/**
 * Host a club night: pick the room (each has a minimum bar spend — the venue's criteria),
 * pick an artist tier, send an enquiry. Final quote comes from the partnerships team.
 */
export function HostClubScreen() {
  const router = useRouter();
  const clubs = useExploreList('clubs');
  const tiers = useArtistTiers();
  const send = useHostClub();
  const days = useMemo(() => nextDays(30), []);
  const [venueId, setVenueId] = useState<string | null>(null);
  const [tier, setTier] = useState<number | null>(null);
  const [day, setDay] = useState(7);
  const [guests, setGuests] = useState(80);
  const [notes, setNotes] = useState('');

  const venues = clubs.data?.kind === 'venues' ? clubs.data.items : [];
  const venue = venues.find((v) => v.id === venueId);
  const artist = tiers.data?.find((t) => t.tier === tier);
  const estimate = venue && artist ? (venue.min_spend ?? 0) + artist.fee_from : null;

  const submit = () => {
    if (!venueId || !tier) return;
    send.mutate(
      { venue_id: venue?.place_id ?? venueId, venue_name: venue?.name, image: venue?.image, tier, date: withSlot(days[day], '10:00 PM'), guests, notes },
      {
        onSuccess: (b) => {
          haptics.success();
          router.replace({ pathname: '/plans/[id]', params: { id: b.id, fresh: '1' } });
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );
  };

  return (
    <Screen
      scroll
      footer={
        <View style={styles.footer}>
          {estimate !== null ? (
            <View style={styles.flex}>
              <Text variant="caption" tone="tertiary">
                Estimate
              </Text>
              <Text variant="h2">{artist?.fee_from ? `${price(estimate)}+` : 'On request'}</Text>
            </View>
          ) : null}
          <Button title="Send enquiry" onPress={submit} loading={send.isPending} disabled={!venueId || !tier} style={styles.flex} />
        </View>
      }
    >
      <Header back overline="Host" title="Take over a club" />

      <Text variant="overline" tone="tertiary" style={styles.label}>
        1 · Pick the room
      </Text>
      {clubs.isPending ? (
        <Skeleton width="100%" height={88} />
      ) : (
        venues.map((v) => {
          const selected = v.id === venueId;
          return (
            <Pressable
              key={v.id}
              onPress={() => {
                haptics.selection();
                setVenueId(v.id);
              }}
              style={[styles.option, selected && styles.selected]}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
            >
              <Image source={{ uri: v.image }} style={styles.thumb} contentFit="cover" />
              <View style={styles.flex}>
                <Text numberOfLines={1} variant="bodyMedium">{v.name}</Text>
                <Text numberOfLines={1} variant="caption" tone="tertiary">
                  {v.area}  ·  {v.tags.slice(0, 2).join(', ')}
                </Text>
                <Text variant="caption" tone="secondary">
                  Minimum bar spend {price(v.min_spend ?? 0)}
                </Text>
              </View>
            </Pressable>
          );
        })
      )}

      <Text variant="overline" tone="tertiary" style={styles.label}>
        2 · Book an artist
      </Text>
      {(tiers.data ?? []).map((t) => {
        const selected = t.tier === tier;
        return (
          <Pressable
            key={t.tier}
            onPress={() => {
              haptics.selection();
              setTier(t.tier);
            }}
            style={[styles.tier, selected && styles.selected]}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
          >
            <Text style={styles.tierNum}>{t.tier}</Text>
            <View style={styles.flex}>
              <Text numberOfLines={1} variant="bodyMedium">{t.name}</Text>
              <Text variant="caption" tone="tertiary">
                e.g. {t.examples}  ·  {t.note}
              </Text>
            </View>
            <Text variant="secondaryMedium">{t.fee_from ? `from ${price(t.fee_from)}` : 'On request'}</Text>
          </Pressable>
        );
      })}

      <Text variant="overline" tone="tertiary" style={styles.label}>
        3 · The night
      </Text>
      <DateChips days={days} value={day} onChange={setDay} />
      <Stepper label="Expected guests" value={guests} min={20} max={1000} increment={10} onChange={setGuests} />
      <Divider />
      <View style={styles.notes}>
        <Input label="Anything else" value={notes} onChangeText={setNotes} placeholder="Theme, dress code, budget, sponsors" multiline maxLength={400} />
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
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    marginBottom: space.sm,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  selected: {
    borderColor: color.text.secondary,
    backgroundColor: color.bg.raised,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
  },
  tier: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    padding: space.lg,
    marginBottom: space.sm,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  tierNum: {
    width: 28,
    fontSize: 28,
    lineHeight: 34,
    color: color.text.secondary,
    fontFamily: font.display,
  },
  notes: {
    marginTop: space.lg,
    marginBottom: space.xl,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
}));
