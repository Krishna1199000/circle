import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Skeleton, Text, color, radius, space, themedStyles, MediaView } from '@/ui';
import { compact } from '@/features/explore/format';
import { duration, useUserVlogs } from './api';
import { noun } from '@/lib/plural';

/** A person's vlogs on their profile: two columns of 16:9 thumbnails. */
export function VlogGrid({ userId, emptyText }: { userId: string; emptyText: string }) {
  const router = useRouter();
  const vlogs = useUserVlogs(userId);

  return (
    <View style={styles.wrap}>
      <Text variant="overline" tone="tertiary">
        Vlogs
      </Text>
      {vlogs.isPending ? (
        <View style={styles.grid}>
          <View style={styles.cell}>
            <Skeleton width="100%" height={96} corner={radius.sm} />
          </View>
          <View style={styles.cell}>
            <Skeleton width="100%" height={96} corner={radius.sm} />
          </View>
        </View>
      ) : vlogs.data?.length ? (
        <View style={styles.grid}>
          {vlogs.data.map((v) => (
            <Pressable
              key={v.id}
              onPress={() => router.push({ pathname: '/vlogs/watch/[id]', params: { id: v.id } })}
              style={styles.cell}
              accessibilityRole="button"
              accessibilityLabel={v.title}
            >
              <View style={styles.thumb}>
                <Image source={{ uri: v.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
                <MediaView style={styles.duration}>
                  <Text variant="caption">{duration(v.duration_s)}</Text>
                </MediaView>
              </View>
              <Text variant="caption" numberOfLines={2}>
                {v.title}
              </Text>
              <Text variant="caption" tone="tertiary">
                {compact(v.views)} {noun(v.views, 'view')}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text variant="secondary" tone="tertiary">
          {emptyText}
        </Text>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.lg,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  cell: {
    width: '48%',
    flexGrow: 1,
    maxWidth: '50%',
    gap: space.xs,
  },
  thumb: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    marginBottom: space.xs,
  },
  duration: {
    position: 'absolute',
    right: space.xs,
    bottom: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
}));
