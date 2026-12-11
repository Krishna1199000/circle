import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { Button, Icon, Text, color, hairline, radius, space, themedStyles, toast, enter } from '@/ui';
import { haptics } from '@/lib/haptics';
import { errorCode, friendlyError } from '@/lib/errors';
import { useConfirmHere } from '@/features/nearby/api';
import type { CurrentVenue } from '@/types/models';

/**
 * "You're at Soho House. 12 people on Circle are here." (claude.md §7.4)
 * `floating`: it arrives after the list, so it floats above the tab bar instead of being
 * inserted above the rows and pushing them down while someone is about to tap one.
 */
export function VenueBanner({ venue, floating = false }: { venue: CurrentVenue; floating?: boolean }) {
  const router = useRouter();
  const people = peopleLine(venue.people_here);

  return (
    <Animated.View entering={enter.rise}>
      <Pressable
        onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venue.venue_id } })}
        accessibilityRole="button"
        accessibilityLabel={`You're at ${venue.name}. ${people}`}
        style={[styles.banner, floating && styles.floating]}
      >
        <View style={styles.live} />
        <View style={styles.text}>
          <Text variant="secondaryMedium" numberOfLines={1}>
            You're at {venue.name}.
          </Text>
          <Text variant="caption" tone="secondary">
            {people}
          </Text>
        </View>
        <Icon name="chevron" size={18} color={color.text.tertiary} />
      </Pressable>
    </Animated.View>
  );
}

const peopleLine = (n: number) =>
  n === 0 ? 'No one else on Circle is here yet.' : `${n} ${n === 1 ? 'person' : 'people'} on Circle ${n === 1 ? 'is' : 'are'} here.`;

/** Inside a venue's walls but not checked in yet: "Are you at Soho House?" [I'm here] */
export function HereBanner({ venue, floating = false }: { venue: CurrentVenue; floating?: boolean }) {
  const router = useRouter();
  const confirm = useConfirmHere();

  const onHere = () =>
    confirm.mutate(venue.venue_id, {
      onSuccess: () => {
        haptics.success();
        router.push({ pathname: '/venue/[id]', params: { id: venue.venue_id } });
      },
      onError: (e) =>
        toast(
          errorCode(e) === 'not_at_venue'
            ? "Your phone doesn't place you inside yet. Give it a minute, then try again."
            : friendlyError(e, "Couldn't check you in. Try again in a minute."),
          'danger',
        ),
    });

  return (
    <Animated.View entering={enter.rise} style={[styles.banner, styles.ask, floating && styles.floating]}>
      <View style={styles.text}>
        <Text variant="secondaryMedium" numberOfLines={1}>
          Are you at {venue.name}?
        </Text>
        <Text variant="caption" tone="secondary">
          {peopleLine(venue.people_here)}
        </Text>
      </View>
      <Button title="I'm here" size="sm" onPress={onHere} loading={confirm.isPending} />
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
    marginBottom: space.lg,
  },
  live: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.state.live,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  ask: {
    borderColor: color.line.strong,
  },
  /** Floating over the list, like a toast: raised surface and a soft shadow, no gap below */
  floating: {
    marginBottom: 0,
    backgroundColor: color.bg.elevated,
    shadowColor: color.shadow,
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
}));

/** Height of a banner (padding + two text lines), so a list can leave room under it */
export const BANNER_HEIGHT = space.lg * 2 + 20 + 2 + 18;
