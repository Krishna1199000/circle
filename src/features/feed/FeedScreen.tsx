import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated from 'react-native-reanimated';
import { EasedGradient, Icon, IconButton, Text, color, enter, font, radius, screenPadding, space, themedStyles, type IconName } from '@/ui';
import { haptics } from '@/lib/haptics';
import { useTabBarInset } from '@/features/navigation/TabBar';
import { CreateSheet } from '@/features/navigation/CreateSheet';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import type { FeedItem } from '@/features/demo/demo';
import { useFeed, useMemesOrDemo, type FeedList } from './api';

const KIND_ICON: Record<FeedItem['kind'], IconName> = { reel: 'reels', vlog: 'film', post: 'images' };
const GAP = 3;

/** One of your circle's posts: tall, photo first, who and what at the bottom. */
function CircleCard({ item, width, onPress }: { item: FeedItem; width: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.card, { width, height: Math.round(width * 1.62) }]} accessibilityRole="button" accessibilityLabel={`${item.author.name}: ${item.caption}`}>
      <Image source={{ uri: item.image }} style={styles.fill} contentFit="cover" transition={200} />
      <EasedGradient colors={color.photoFade} locations={[0.45, 1]} style={styles.fill} />
      <View style={styles.cardKind}>
        <Icon name={KIND_ICON[item.kind]} size={15} color={color.media.text} />
      </View>
      <View style={styles.cardBottom}>
        <View style={styles.cardAuthor}>
          <View style={styles.ring}>
            <PersonAvatar photo={item.author.photo} initial={item.author.name.slice(0, 1)} size={24} />
          </View>
          <Text variant="caption" style={styles.onPhoto} numberOfLines={1}>
            {item.author.name}
          </Text>
        </View>
        <Text variant="caption" style={styles.onPhotoSoft} numberOfLines={2}>
          {item.caption}
        </Text>
      </View>
    </Pressable>
  );
}

function Tile({ item, w, h, onPress }: { item: FeedItem; w: number; h: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.tile, { width: w, height: h }]} accessibilityRole="button" accessibilityLabel={item.caption}>
      <Image source={{ uri: item.image }} style={styles.fill} contentFit="cover" transition={150} />
      {item.kind !== 'post' ? (
        <View style={styles.tileKind}>
          <Icon name={KIND_ICON[item.kind]} size={14} color={color.media.text} />
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Instagram-style explore grid, in blocks of six: a big tile with two small ones beside it (the big
 * one swaps sides each block), then a row of three.
 */
function Mosaic({ items, width, onOpen }: { items: FeedItem[]; width: number; onOpen: (id: string) => void }) {
  const s = Math.floor((width - GAP * 2) / 3);
  const big = s * 2 + GAP;
  const blocks = useMemo(() => {
    const out: FeedItem[][] = [];
    for (let i = 0; i < items.length; i += 6) out.push(items.slice(i, i + 6));
    return out;
  }, [items]);
  return (
    <View style={styles.mosaic}>
      {blocks.map((b, n) => {
        const [first, second, third, ...row] = b;
        const left = n % 2 === 0;
        const bigTile = first ? <Tile item={first} w={big} h={big} onPress={() => onOpen(first.id)} /> : null;
        const smalls = (
          <View style={styles.col}>
            {second ? <Tile item={second} w={s} h={s} onPress={() => onOpen(second.id)} /> : null}
            {third ? <Tile item={third} w={s} h={s} onPress={() => onOpen(third.id)} /> : null}
          </View>
        );
        return (
          <View key={n} style={styles.block}>
            <View style={styles.row}>
              {left ? bigTile : smalls}
              {left ? smalls : bigTile}
            </View>
            {row.length ? (
              <View style={styles.row}>
                {row.map((it) => (
                  <Tile key={it.id} item={it} w={s} h={s} onPress={() => onOpen(it.id)} />
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** The doorway to memes, between your circle and the grid: three tilted previews and a tap. */
function MemesButton({ onPress }: { onPress: () => void }) {
  const { memes } = useMemesOrDemo();
  const previews = memes.slice(0, 3);
  return (
    <Pressable onPress={onPress} style={styles.memes} accessibilityRole="button" accessibilityLabel="Memes">
      <View style={styles.memeStack}>
        {previews.map((m, i) => (
          <View key={m.id} style={[styles.memeThumb, { left: i * 18, transform: [{ rotate: `${(i - 1) * 9}deg` }], zIndex: 3 - i }]}>
            <Image source={{ uri: m.image }} style={styles.fill} contentFit="cover" />
          </View>
        ))}
      </View>
      <View style={styles.flex}>
        <Text style={styles.memesTitle}>Memes</Text>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          what everyone&apos;s laughing at rn
        </Text>
      </View>
      <View style={styles.memesGo}>
        <Icon name="chevron" size={16} color={color.accent.on} />
      </View>
    </Pressable>
  );
}

/** Explore: your circle's posts, reels and vlogs up top; memes; then everyone else's in a grid. */
export function FeedScreen() {
  const router = useRouter();
  const bottom = useTabBarInset();
  const { width } = useWindowDimensions();
  const feed = useFeed();
  const [createOpen, setCreateOpen] = useState(false);
  const cardW = Math.round(Math.min(width * 0.36, 170));

  const open = (list: FeedList, id: string) => {
    haptics.light();
    router.push({ pathname: '/feed/view', params: { list, start: id } });
  };

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottom }}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching}
            onRefresh={() => feed.refetch()}
            tintColor={color.text.secondary}
            colors={[color.text.secondary]}
            progressBackgroundColor={color.bg.elevated}
          />
        }
      >
        <Animated.View entering={enter.fade} style={styles.head}>
          <Text variant="display" style={styles.flex}>
            Explore
          </Text>
          <View style={styles.round}>
            <IconButton name="plus" onPress={() => setCreateOpen(true)} accessibilityLabel="Create" />
          </View>
        </Animated.View>

        {feed.circle.length ? (
          <>
            <Text variant="overline" tone="tertiary" style={styles.label}>
              Your circle
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail} decelerationRate="fast" snapToInterval={cardW + space.sm}>
              {feed.circle.map((it) => (
                <CircleCard key={it.id} item={it} width={cardW} onPress={() => open('circle', it.id)} />
              ))}
            </ScrollView>
          </>
        ) : null}

        <MemesButton
          onPress={() => {
            haptics.light();
            router.push('/feed/memes');
          }}
        />

        <Text variant="overline" tone="tertiary" style={styles.label}>
          Explore
        </Text>
        <Mosaic items={feed.explore} width={width} onOpen={(id) => open('explore', id)} />
      </ScrollView>
      <CreateSheet visible={createOpen} onClose={() => setCreateOpen(false)} />
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
  },
  round: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.secondary,
  },
  label: {
    paddingHorizontal: screenPadding,
    marginTop: space.xl,
    marginBottom: space.md,
  },
  rail: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  cardKind: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
  },
  cardBottom: {
    position: 'absolute',
    left: space.sm,
    right: space.sm,
    bottom: space.sm,
    gap: space.xs,
  },
  cardAuthor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
  },
  ring: {
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: color.accent.primary,
    padding: 1,
  },
  onPhoto: {
    color: color.media.text,
    fontFamily: font.sansBold,
    flexShrink: 1,
  },
  onPhotoSoft: {
    color: color.media.muted,
  },
  memes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    marginHorizontal: screenPadding,
    marginTop: space.xl,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  memeStack: {
    width: 36 + 18 * 2,
    height: 48,
  },
  memeThumb: {
    position: 'absolute',
    top: 2,
    width: 36,
    height: 44,
    borderRadius: radius.xs,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: color.bg.raised,
    backgroundColor: color.bg.elevated,
  },
  memesTitle: {
    fontFamily: font.black,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: -0.3,
    color: color.text.primary,
  },
  memesGo: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  mosaic: {
    gap: GAP,
  },
  block: {
    gap: GAP,
  },
  row: {
    flexDirection: 'row',
    gap: GAP,
  },
  col: {
    gap: GAP,
  },
  tile: {
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  tileKind: {
    position: 'absolute',
    top: space.xs + 2,
    right: space.xs + 2,
  },
}));
