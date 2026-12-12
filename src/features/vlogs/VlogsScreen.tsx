import React, { useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import { useQueryClient } from '@tanstack/react-query';
import {
  Avatar,
  Chip,
  GlassIconButton,
  Icon,
  IconButton,
  Segmented,
  Sheet,
  Skeleton,
  StateView,
  Tag,
  Tap,
  Text,
  color,
  font,
  radius,
  screenPadding,
  space,
  themedStyles,
  enter,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { compact } from '@/features/explore/format';
import { MemePager } from '@/features/memes/MemePager';
import { useMemeFeed } from '@/features/social/api';
import { VLOG_CATEGORIES, duration, useLiveStreams, useVlogFeed } from './api';
import { LiveCard, VlogCard } from './VlogCard';
import type { Vlog } from '@/types/vlogs';
import type { Meme } from '@/types/social';
import { noun } from '@/lib/plural';

type Seg = 'foryou' | 'memes' | 'live';

/** The most-watched vlog right now: a big rounded card, no autoplay noise. */
function Hero({ v, onPress }: { v: Vlog; onPress: () => void }) {
  const { width } = useWindowDimensions();
  const w = width - screenPadding * 2;
  return (
    <Tap onPress={onPress} style={[styles.hero, { height: w * 1.05 }]} accessibilityRole="button" accessibilityLabel={`Watch ${v.title}`}>
      <Image source={{ uri: v.thumbnail }} style={styles.fill} contentFit="cover" transition={300} />
      <View style={[styles.fill, styles.heroShade]} />
      <View style={styles.heroTop}>
        <Tag label="#1 this week" tint="media" icon="fire" />
        <Tag label={duration(v.duration_s)} tint="media" />
      </View>
      <View style={styles.heroBottom}>
        <Text style={styles.heroTitle} numberOfLines={2}>
          {v.title}
        </Text>
        <View style={styles.heroBy}>
          <Avatar size={26} uri={v.creator.photo} initial={v.creator.name} />
          <Text style={styles.heroMeta} numberOfLines={1}>
            {v.creator.username ? `@${v.creator.username}` : v.creator.name} · {compact(v.views)} {noun(v.views, 'view')}
          </Text>
          <View style={styles.play}>
            <Icon name="play" size={18} filled color={color.accent.on} />
          </View>
        </View>
      </View>
    </Tap>
  );
}

function ForYou() {
  const router = useRouter();
  const [category, setCategory] = useState<string>('All');
  const feed = useVlogFeed('All');
  const live = useLiveStreams();
  const all = useMemo(() => feed.data ?? [], [feed.data]);
  const list = useMemo(() => (category === 'All' ? all : all.filter((v) => v.category === category)), [all, category]);
  const top = useMemo(() => [...list].sort((a, b) => b.views - a.views)[0], [list]);
  const rest = useMemo(() => [...list].filter((v) => v.id !== top?.id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)), [list, top]);
  const watch = (id: string) => router.push({ pathname: '/vlogs/watch/[id]', params: { id } });

  return (
    <View style={styles.section}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
        {VLOG_CATEGORIES.map((c) => (
          <Chip key={c} size="sm" label={c} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </ScrollView>
      {feed.isPending ? (
        <Skeleton height={360} corner={radius.xl} />
      ) : feed.isError ? (
        <StateView icon="film" title="Vlogs aren't loading." actionLabel="Retry" onAction={() => feed.refetch()} />
      ) : !list.length ? (
        <StateView icon="film" title={category === 'All' ? 'No vlogs yet.' : `No ${category.toLowerCase()} vlogs yet.`} body="Film your next night out and be the first." actionLabel="Upload a vlog" onAction={() => router.push('/vlogs/upload')} />
      ) : (
        <Animated.View key={category} entering={enter.fade} style={styles.section}>
          {top ? <Hero v={top} onPress={() => watch(top.id)} /> : null}
          {category === 'All' && live.data?.length ? (
            <View style={styles.liveStrip}>
              <View style={styles.liveHead}>
                <View style={styles.liveDot} />
                <Text variant="title">live rn</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.liveRow}>
                {live.data.map((l) => (
                  <LiveCard key={l.id} live={l} onPress={() => router.push({ pathname: '/vlogs/live/[id]', params: { id: l.id } })} />
                ))}
              </ScrollView>
            </View>
          ) : null}
          {rest.map((v) => (
            <VlogCard key={v.id} vlog={v} onPress={() => watch(v.id)} />
          ))}
        </Animated.View>
      )}
    </View>
  );
}

function Live() {
  const router = useRouter();
  const live = useLiveStreams();
  if (live.isPending) return <Skeleton height={200} corner={radius.lg} />;
  if (!live.data?.length) return <StateView icon="live" title="Nobody's live rn." body="Go live from a night out and be the one people tune into." actionLabel="Go live" onAction={() => router.push('/vlogs/go-live')} />;
  return (
    <View style={styles.section}>
      {live.data.map((l) => (
        <LiveCard key={l.id} live={l} onPress={() => router.push({ pathname: '/vlogs/live/[id]', params: { id: l.id } })} />
      ))}
    </View>
  );
}

function shuffle<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The order after a refresh: memes made on Circle first (newest first, as the server sends them),
 * then trending web memes you haven't scrolled past yet in a new random order, then the ones you have.
 */
function freshOrder(list: Meme[], seen: Set<string>): string[] {
  const circle = list.filter((m) => !m.external);
  const web = list.filter((m) => m.external);
  return [
    ...circle.map((m) => m.id),
    ...shuffle(web.filter((m) => !seen.has(m.id))).map((m) => m.id),
    ...shuffle(web.filter((m) => seen.has(m.id))).map((m) => m.id),
  ];
}

/** Memes fill the screen and scroll one at a time, like Reels. Refresh brings new ones to the top. */
function Memes({ bottom }: { bottom: number }) {
  const router = useRouter();
  const memes = useMemeFeed();
  const seen = useRef(new Set<string>());
  // The order is fixed per refresh, so a laugh or a comment (which updates the data) never reshuffles mid-scroll
  const [order, setOrder] = useState<string[] | null>(null);
  const [round, setRound] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const list = useMemo(() => {
    const data = memes.data ?? [];
    if (!order) return data;
    const byId = new Map(data.map((m) => [m.id, m]));
    const placed = new Set(order);
    return [...data.filter((m) => !placed.has(m.id) && !m.external), ...order.map((id) => byId.get(id)).filter((m): m is Meme => !!m), ...data.filter((m) => !placed.has(m.id) && m.external)];
  }, [memes.data, order]);

  const refresh = async () => {
    if (refreshing) return;
    haptics.light();
    setRefreshing(true);
    const res = await memes.refetch();
    setRefreshing(false);
    setOrder(freshOrder(res.data ?? memes.data ?? [], seen.current));
    setRound((r) => r + 1); // remounts the pager at the top
  };

  if (memes.isPending) {
    return (
      <View style={styles.memeLoading}>
        <Skeleton height={360} corner={radius.lg} />
      </View>
    );
  }
  if (memes.isError || !memes.data?.length) {
    return (
      <View style={styles.body}>
        <StateView icon="meme" title="No memes yet." body="Be the main character. Make the first one." actionLabel="Meme it" onAction={() => router.push('/memes/create')} />
      </View>
    );
  }
  return (
    <View style={styles.flex}>
      <MemePager key={round} memes={list} bottomInset={bottom} refreshing={refreshing} onRefresh={refresh} onSeen={(id) => seen.current.add(id)} />
      <View style={styles.memeActions}>
        <GlassIconButton name="refresh" size={36} onPress={refresh} accessibilityLabel="Refresh memes" />
        <Tap onPress={() => router.push('/memes/create')} style={styles.memeIt} accessibilityRole="button" accessibilityLabel="Make a meme">
          <View style={styles.memeItInner}>
            <Icon name="meme" size={16} color={color.accent.on} />
            <Text style={styles.newText} tone="onAccent">
              meme it
            </Text>
          </View>
        </Tap>
      </View>
    </View>
  );
}

const CREATE = [
  { icon: 'meme' as const, title: 'Make a meme', body: 'From an idea, a template or your own pic', href: '/memes/create' as const },
  { icon: 'images' as const, title: 'Make a vlog', body: 'Stitch photos and clips into one movie', href: '/vlogs/create' as const },
  { icon: 'upload' as const, title: 'Upload a video', body: 'Up to 10 minutes from your gallery', href: '/vlogs/upload' as const },
  { icon: 'live' as const, title: 'Go live', body: 'Stream now; people can chat with you', href: '/vlogs/go-live' as const },
];

/** Vlogs: long-form nights out, memes, and live streams. */
export function VlogsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ seg?: string }>();
  const insets = useSafeAreaInsets();
  const bottom = insets.bottom + space.lg;
  const [seg, setSeg] = useState<Seg>(params.seg === 'memes' || params.seg === 'live' ? params.seg : 'foryou');
  const [createOpen, setCreateOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([qc.invalidateQueries({ queryKey: ['vlogs'] }), qc.invalidateQueries({ queryKey: ['memes'] }), qc.invalidateQueries({ queryKey: ['live'] })]);
    setRefreshing(false);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style={color.statusBar} />
      <View style={styles.header}>
        <IconButton name="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} accessibilityLabel="Back" />
        <Text variant="h1" style={styles.flex}>
          Vlogs
        </Text>
        <Tap onPress={() => setCreateOpen(true)} style={styles.newBtn} accessibilityRole="button" accessibilityLabel="Create">
          <View style={styles.newInner}>
            <Icon name="plus" size={16} color={color.accent.on} />
            <Text style={styles.newText} tone="onAccent">
              Create
            </Text>
          </View>
        </Tap>
      </View>
      <View style={styles.seg}>
        <Segmented
          value={seg}
          onChange={setSeg}
          items={[
            { value: 'foryou', label: 'For you' },
            { value: 'memes', label: 'Memes' },
            { value: 'live', label: 'Live' },
          ]}
        />
      </View>
      {seg === 'memes' ? (
        <Memes bottom={bottom} />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.body, { paddingBottom: bottom }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text.secondary} colors={[color.text.secondary]} />}
        >
          {seg === 'foryou' ? <ForYou /> : <Live />}
        </ScrollView>
      )}

      <Sheet visible={createOpen} onClose={() => setCreateOpen(false)} title="Create">
        <View style={styles.create}>
          {CREATE.map((o) => (
            <Pressable
              key={o.title}
              onPress={() => {
                setCreateOpen(false);
                router.push(o.href);
              }}
              style={styles.createRow}
              accessibilityRole="button"
              accessibilityLabel={o.title}
            >
              <View style={styles.createIcon}>
                <Icon name={o.icon} size={20} />
              </View>
              <View style={styles.flex}>
                <Text numberOfLines={2} variant="bodyMedium">{o.title}</Text>
                <Text variant="caption" tone="tertiary">
                  {o.body}
                </Text>
              </View>
              <Icon name="chevron" size={15} color={color.text.tertiary} />
            </Pressable>
          ))}
        </View>
      </Sheet>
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
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: screenPadding - space.sm,
    paddingTop: space.sm,
  },
  newBtn: {
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  newInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: space.md + 2,
  },
  newText: {
    fontFamily: font.sansBold,
    fontSize: 14,
    lineHeight: 18,
  },
  seg: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.md,
  },
  memeLoading: {
    paddingHorizontal: screenPadding,
  },
  memeActions: {
    position: 'absolute',
    top: space.md,
    right: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  memeIt: {
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  memeItInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: space.md + 2,
  },
  body: {
    paddingHorizontal: screenPadding,
  },
  section: {
    gap: space.xl,
  },
  chipsScroll: {
    flexGrow: 0,
    marginHorizontal: -screenPadding,
    marginBottom: -space.sm,
  },
  chips: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  hero: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  heroShade: {
    backgroundColor: color.media.scrim,
    opacity: 0.6,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: space.lg,
  },
  heroBottom: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.lg,
    gap: space.md,
  },
  heroTitle: {
    fontFamily: font.black,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.8,
    color: color.media.text,
  },
  heroBy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  heroMeta: {
    flex: 1,
    fontFamily: font.sansSemiBold,
    fontSize: 13,
    lineHeight: 17,
    color: color.media.muted,
  },
  play: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  liveStrip: {
    gap: space.md,
    marginHorizontal: -screenPadding,
  },
  liveHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  liveDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: color.state.danger,
  },
  liveRow: {
    gap: space.md,
    paddingHorizontal: screenPadding,
  },
  create: {
    gap: space.xs,
    paddingBottom: space.md,
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
  },
  createIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.secondary,
  },
}));
