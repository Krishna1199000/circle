import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, View, useWindowDimensions, type ViewToken } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { EasedGradient, Icon, IconButton, OnMedia, Text, color, font, space, themedStyles, type IconName } from '@/ui';
import { haptics } from '@/lib/haptics';
import { rpc } from '@/lib/rpc';
import { compact } from '@/features/explore/format';
import { relativeTime } from '@/features/circle/time';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { demoNotice, isDemo, type FeedItem } from '@/features/demo/demo';
import { useFeed, type FeedList } from './api';

/** A photo that drifts slowly while it's on screen, so a still post doesn't feel dead next to reels. */
function Drift({ uri, active }: { uri: string; active: boolean }) {
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (!active || reduce) return;
    t.set(0);
    t.set(withRepeat(withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [active, reduce, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1.02 + t.get() * 0.07 }, { translateY: t.get() * -10 }] }));
  return (
    <Animated.View style={[styles.fill, style]}>
      <Image source={{ uri }} style={styles.fill} contentFit="cover" transition={200} />
    </Animated.View>
  );
}

function Clip({ uri, poster, active, muted }: { uri: string; poster: string; active: boolean; muted: boolean }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = muted;
  });
  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);
  useEffect(() => {
    if (active) player.play();
    else player.pause();
  }, [player, active]);
  return (
    <>
      <Image source={{ uri: poster }} style={styles.fill} contentFit="cover" />
      <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />
    </>
  );
}

function Action({ icon, label, on, onPress, a11y }: { icon: IconName; label?: string; on?: boolean; onPress: () => void; a11y: string }) {
  return (
    <Pressable onPress={onPress} hitSlop={space.sm} style={styles.action} accessibilityRole="button" accessibilityLabel={a11y}>
      <Icon name={icon} size={28} filled={on} color={on ? color.sticker.pink : color.media.text} />
      {label ? <Text style={styles.actionText}>{label}</Text> : null}
    </Pressable>
  );
}

function Page({
  item,
  width,
  height,
  bottom,
  active,
  muted,
  liked,
  onLike,
  onToggleMute,
}: {
  item: FeedItem;
  width: number;
  height: number;
  bottom: number;
  active: boolean;
  muted: boolean;
  liked: boolean;
  onLike: () => void;
  onToggleMute: () => void;
}) {
  const router = useRouter();
  const lastTap = useRef(0);
  const demo = isDemo(item.id);

  // One tap mutes/unmutes a clip; a quick second tap likes
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (!liked) onLike();
      lastTap.current = 0;
      return;
    }
    lastTap.current = now;
    if (item.video) onToggleMute();
  };

  const openFull = () => {
    if (demo || !item.vlogId) return demoNotice();
    router.push({ pathname: '/vlogs/watch/[id]', params: { id: item.vlogId } });
  };

  return (
    <View style={{ width, height }}>
      <Pressable onPress={onTap} style={styles.fill} accessibilityHint="Double tap to like">
        {item.video ? <Clip uri={item.video} poster={item.image} active={active} muted={muted} /> : <Drift uri={item.image} active={active} />}
      </Pressable>
      <EasedGradient colors={color.photoFade} locations={[0.55, 1]} style={styles.fade} pointerEvents="none" />

      <View style={[styles.rail, { bottom: bottom + space.xl }]}>
        <Action icon="heart" label={compact(item.likes + (liked ? 1 : 0))} on={liked} onPress={onLike} a11y={liked ? 'Unlike' : 'Like'} />
        <Action icon="chat" label={compact(item.comments)} onPress={openFull} a11y="Comments" />
        <Action icon="share" onPress={openFull} a11y="Send to someone in your circle" />
        {item.video ? <Action icon={muted ? 'muted' : 'sound'} onPress={onToggleMute} a11y={muted ? 'Unmute' : 'Mute'} /> : null}
      </View>

      <View style={[styles.info, { bottom: bottom + space.xl }]} pointerEvents="box-none">
        <View style={styles.author}>
          <PersonAvatar photo={item.author.photo} initial={item.author.name.slice(0, 1)} size={34} ring={item.author.connected} />
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {item.author.name.length > 1 ? item.author.name : `${item.author.name}.`}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {[item.place, relativeTime(item.created_at)].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>
        <Text style={styles.caption} numberOfLines={3}>
          {item.caption}
        </Text>
      </View>
    </View>
  );
}

/** Full screen, one post per page, swipe up for the next: like Instagram reels. */
export function FeedViewer() {
  const { list = 'explore', start } = useLocalSearchParams<{ list?: FeedList; start?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const focused = useIsFocused();
  const feed = useFeed();
  const items = useMemo(() => (list === 'circle' ? feed.circle : feed.explore), [list, feed.circle, feed.explore]);
  const first = Math.max(0, items.findIndex((i) => i.id === start));
  const [active, setActive] = useState(first);
  const [muted, setMuted] = useState(true);
  const [liked, setLiked] = useState<Set<string>>(() => new Set());

  const like = (item: FeedItem) => {
    haptics.light();
    setLiked((s) => {
      const next = new Set(s);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
    if (item.vlogId && !isDemo(item.id)) rpc('toggle_vlog_like', { id: item.vlogId }).catch(() => undefined);
  };

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const v = viewableItems[0];
    if (v?.index != null) setActive(v.index);
  }).current;
  const getItemLayout = useCallback((_: unknown, index: number) => ({ length: height, offset: height * index, index }), [height]);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        initialScrollIndex={first}
        getItemLayout={getItemLayout}
        pagingEnabled
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        windowSize={3}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        removeClippedSubviews
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
        renderItem={({ item, index }) => (
          <Page
            item={item}
            width={width}
            height={height}
            bottom={insets.bottom}
            active={focused && index === active}
            muted={muted}
            liked={liked.has(item.id)}
            onLike={() => like(item)}
            onToggleMute={() => setMuted((m) => !m)}
          />
        )}
      />
      <SafeAreaView edges={['top']} style={styles.bar} pointerEvents="box-none">
        <OnMedia>
          <View style={styles.barRow}>
            <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
            <Text style={styles.title}>{list === 'circle' ? 'Your circle' : 'Explore'}</Text>
          </View>
        </OnMedia>
      </SafeAreaView>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.media.bg,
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
    overflow: 'hidden',
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '45%',
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
  },
  title: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 26,
    color: color.media.text,
  },
  rail: {
    position: 'absolute',
    right: space.md,
    alignItems: 'center',
    gap: space.xl,
  },
  action: {
    alignItems: 'center',
    gap: 2,
  },
  actionText: {
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 15,
    color: color.media.text,
  },
  info: {
    position: 'absolute',
    left: space.lg,
    right: 72,
    gap: space.sm,
  },
  author: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  name: {
    fontFamily: font.sansBold,
    fontSize: 15,
    lineHeight: 19,
    color: color.media.text,
  },
  meta: {
    fontFamily: font.sansMedium,
    fontSize: 12,
    lineHeight: 15,
    color: color.media.muted,
  },
  caption: {
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 20,
    color: color.media.text,
  },
}));
