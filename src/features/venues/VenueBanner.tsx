import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { Icon, Text, color, hairline, radius, space, themedStyles } from '@/ui';
import type { CurrentVenue } from '@/types/models';

/** "You're at Soho House. 12 people on Circle are here." (claude.md §7.4) */
export function VenueBanner({ venue }: { venue: CurrentVenue }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const people =
    venue.people_here === 0
      ? 'No one else on Circle is here yet.'
      : `${venue.people_here} ${venue.people_here === 1 ? 'person' : 'people'} on Circle ${venue.people_here === 1 ? 'is' : 'are'} here.`;

  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.duration(420)}>
      <Pressable
        onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venue.venue_id } })}
        accessibilityRole="button"
        accessibilityLabel={`You're at ${venue.name}. ${people}`}
        style={styles.banner}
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
}));
