import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon, Skeleton, Text, color, hairline, radius, screenPadding, space, themedStyles } from '@/ui';
import { SignedImage } from '@/features/media/SignedImage';
import { useHighlights } from '@/features/badges/api';
import { count } from '@/lib/plural';

const RING = 68;

/**
 * Highlights nobody curates: every verified check-in photo files itself under
 * Nights out, Concerts, Dining, House parties or Games.
 */
export function HighlightsRow({ userId, own }: { userId: string; own?: boolean }) {
  const router = useRouter();
  const highlights = useHighlights(userId);

  if (highlights.isPending) {
    return (
      <View style={styles.row}>
        <Skeleton width={RING} height={RING} round />
        <Skeleton width={RING} height={RING} round />
        <Skeleton width={RING} height={RING} round />
      </View>
    );
  }

  const list = highlights.data ?? [];
  if (!list.length && !own) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.row}>
      {list.map((h) => (
        <Pressable
          key={h.id}
          onPress={() => router.push({ pathname: '/highlight/[id]', params: { id: h.id, user: userId } })}
          style={styles.item}
          accessibilityRole="button"
          accessibilityLabel={`${h.title} highlight, ${count(h.items.length, 'photo')}`}
        >
          <View style={styles.ring}>
            <SignedImage bucket="badge-proofs" path={h.cover} style={styles.cover} corner={radius.full} />
          </View>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {h.title}
          </Text>
        </Pressable>
      ))}
      {own ? (
        <Pressable onPress={() => router.push('/checkin')} style={styles.item} accessibilityRole="button" accessibilityLabel="Check in somewhere">
          <View style={[styles.ring, styles.add]}>
            <Icon name="pin" size={22} color={color.text.secondary} />
          </View>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            Check in
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  rail: {
    flexGrow: 0,
    marginHorizontal: -screenPadding,
  },
  row: {
    flexDirection: 'row',
    gap: space.lg,
    paddingHorizontal: screenPadding,
  },
  item: {
    width: RING,
    alignItems: 'center',
    gap: space.sm,
  },
  ring: {
    width: RING,
    height: RING,
    borderRadius: radius.full,
    padding: 3,
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  cover: {
    flex: 1,
    borderRadius: radius.full,
    backgroundColor: color.bg.raised,
  },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    borderStyle: 'dashed',
  },
}));
