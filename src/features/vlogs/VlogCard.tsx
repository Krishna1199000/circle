import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import { Avatar, Icon, Text, color, radius, space, usePressScale, themedStyles, MediaView } from '@/ui';
import { relativeTime } from '@/features/circle/time';
import { compact } from '@/features/explore/format';
import { duration } from './api';
import { useSignedUrl } from '@/lib/media';
import type { LiveStream, Vlog } from '@/types/vlogs';
import { noun } from '@/lib/plural';

/** 16:9 thumbnail, duration, creator, views — like a video platform, but calm. */
export function VlogCard({ vlog, onPress, compactCard }: { vlog: Vlog; onPress: () => void; compactCard?: boolean }) {
  const press = usePressScale(0.98);
  return (
    <Animated.View style={[press.style, compactCard ? styles.compact : styles.full]}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={vlog.title}>
        <View style={styles.thumb}>
          <Image source={{ uri: vlog.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
          <MediaView style={styles.duration}>
            <Text variant="caption">{duration(vlog.duration_s)}</Text>
          </MediaView>
          {vlog.sponsored ? (
            <MediaView style={styles.sponsored}>
              <Text variant="overline">Partner</Text>
            </MediaView>
          ) : null}
        </View>
        <View style={styles.meta}>
          {!compactCard ? <Avatar size={36} uri={vlog.creator.photo} initial={vlog.creator.name} /> : null}
          <View style={styles.flex}>
            <Text variant="bodyMedium" numberOfLines={2}>
              {vlog.title}
            </Text>
            <View style={styles.byline}>
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                {vlog.creator.username ? `@${vlog.creator.username}` : vlog.creator.name}
              </Text>
              {vlog.creator.verified ? <Icon name="verified" size={12} color={color.text.tertiary} /> : null}
              <Text variant="caption" tone="tertiary">
                ·  {compact(vlog.views)} {noun(vlog.views, 'view')}  ·  {relativeTime(vlog.created_at)}
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function LiveCard({ live, onPress }: { live: LiveStream; onPress: () => void }) {
  const press = usePressScale(0.98);
  // Profile photos come back as storage paths; streams from the phone have no thumbnail yet
  const raw = live.creator.photo;
  const signed = useSignedUrl('profile-photos', raw && !raw.startsWith('http') ? raw : null);
  const photo = raw?.startsWith('http') ? raw : (signed.data ?? null);
  const thumb = live.thumbnail || photo;
  return (
    <Animated.View style={[press.style, styles.live]}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`Live: ${live.title}`}>
        <View style={styles.liveThumb}>
          {thumb ? <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} blurRadius={live.thumbnail ? 0 : 12} /> : null}
          <MediaView style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text variant="overline">Live</Text>
          </MediaView>
          <MediaView style={styles.viewers}>
            <Icon name="eye" size={12} color={color.text.primary} />
            <Text variant="caption">{compact(live.viewers)}</Text>
          </MediaView>
        </View>
        <View style={styles.liveMeta}>
          <Avatar size={28} uri={photo} initial={live.creator.name} />
          <View style={styles.flex}>
            <Text variant="secondaryMedium" numberOfLines={1}>
              {live.title}
            </Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {live.creator.username ? `@${live.creator.username}` : live.creator.name}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  full: {
    width: '100%',
  },
  compact: {
    width: 260,
  },
  thumb: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  duration: {
    position: 'absolute',
    right: space.sm,
    bottom: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  sponsored: {
    position: 'absolute',
    left: space.sm,
    top: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  meta: {
    flexDirection: 'row',
    gap: space.md,
    paddingTop: space.md,
  },
  byline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.xs,
  },
  live: {
    width: 220,
  },
  liveThumb: {
    width: 220,
    height: 290,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  liveTag: {
    position: 'absolute',
    left: space.sm,
    top: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.state.danger,
  },
  viewers: {
    position: 'absolute',
    right: space.sm,
    top: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  liveMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.md,
  },
}));
