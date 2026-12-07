import React, { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import {
  Button,
  Header,
  Icon,
  IconButton,
  Screen,
  Segmented,
  Skeleton,
  StateView,
  Text,
  color,
  font,
  hairline,
  radius,
  space,
  usePressScale,
  type IconName,
  themedStyles,
} from '@/ui';
import { useMemoriesHome } from './api';
import type { Memory, Moment } from '@/types/memories';

type Tab = 'vlogs' | 'moments' | 'places';

const range = (a: string, b: string) => {
  const s = new Date(a);
  const e = new Date(b);
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' };
  return s.toDateString() === e.toDateString() ? s.toLocaleDateString('en-IN', opts) : `${s.toLocaleDateString('en-IN', opts)} – ${e.toLocaleDateString('en-IN', opts)}`;
};
const monthOf = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const dayStamp = (iso: string) => {
  const d = new Date(iso);
  return { day: String(d.getDate()), month: d.toLocaleDateString('en-IN', { month: 'short' }) };
};

const KIND_ICON: Record<Moment['kind'], IconName> = { checkin: 'verified', snap: 'snap', photo: 'camera', clip: 'play' };
const KIND_LABEL: Record<Memory['kind'], string> = { trip: 'Trip', night: 'This week', day: 'A day' };

function MemoryCard({ m, onPress }: { m: Memory; onPress: () => void }) {
  const press = usePressScale(0.98);
  return (
    <Animated.View style={press.style}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={styles.memory} accessibilityRole="button" accessibilityLabel={`${m.title}, ${m.subtitle}`}>
        <Image source={{ uri: m.cover }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
        <LinearGradient colors={color.photoFade} locations={[0.35, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.memoryTop}>
          <View style={styles.kindPill}>
            <Icon name={m.kind === 'trip' ? 'airplane' : 'calendar'} size={12} />
            <Text style={styles.kindText}>{`${KIND_LABEL[m.kind]} · ${range(m.starts_at, m.ends_at)}`.toUpperCase()}</Text>
          </View>
          {m.vlog_id ? (
            <View style={styles.inVlogs}>
              <Icon name="check" size={12} color={color.accent.on} />
              <Text style={[styles.kindText, { color: color.accent.on }]}>IN VLOGS</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.memoryBody}>
          <Text variant="display" numberOfLines={2}>
            {m.title}
          </Text>
          <Text variant="secondaryMedium" tone="secondary">
            {m.subtitle}
          </Text>
          <View style={styles.thumbs}>
            {m.moments.slice(0, 5).map((x) => (
              <Image key={x.id} source={{ uri: x.image }} style={styles.thumb} contentFit="cover" />
            ))}
            {m.moments.length > 5 ? (
              <View style={[styles.thumb, styles.more]}>
                <Text variant="caption">+{m.moments.length - 5}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.playRow}>
            <Icon name="play" size={14} filled color={color.accent.on} />
            <Text variant="button" tone="onAccent">
              Watch mini vlog
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Memories (Settings → Memories). Private to you, like an archive, but alive: every verified
 * check-in, snap you send and photo from Circle's camera lands here, grouped into trips and
 * weeks, and each one is cut into a mini vlog.
 */
export function MemoriesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const home = useMemoriesHome();
  const [tab, setTab] = useState<Tab>('vlogs');
  const [viewing, setViewing] = useState<Moment | null>(null);

  const cell = (width - space.xl * 2 - space.xs * 2) / 3;

  const months = useMemo(() => {
    const out: { month: string; items: Moment[] }[] = [];
    for (const m of home.data?.moments ?? []) {
      const key = monthOf(m.taken_at);
      const last = out[out.length - 1];
      if (last?.month === key) last.items.push(m);
      else out.push({ month: key, items: [m] });
    }
    return out;
  }, [home.data?.moments]);

  const memoryOf = (momentId: string) => home.data?.memories.find((m) => m.moments.some((x) => x.id === momentId));

  return (
    <Screen scroll>
      <Header
        back
        overline="Settings"
        title="Memories"
        right={<IconButton name="camera" onPress={() => router.push({ pathname: '/camera', params: { save: 'memories' } })} accessibilityLabel="Capture a moment" />}
      />
      <Text variant="secondary" tone="secondary" style={styles.lead}>
        Only you can see this. Check-ins, snaps you send and photos from Circle’s camera collect here, and Circle cuts them into mini vlogs.
      </Text>

      {home.isPending ? (
        <View style={styles.loading}>
          <Skeleton width="100%" height={72} corner={radius.lg} />
          <Skeleton width="100%" height={460} corner={radius.lg} />
        </View>
      ) : home.isError || !home.data ? (
        <StateView icon="memories" title="Couldn’t load your memories." actionLabel="Try again" onAction={() => home.refetch()} />
      ) : (
        <Animated.View entering={FadeIn.duration(350)}>
          <View style={styles.stats}>
            {[
              { n: home.data.counts.moments, l: 'Moments' },
              { n: home.data.counts.places, l: 'Places' },
              { n: home.data.counts.cities, l: home.data.counts.cities === 1 ? 'City' : 'Cities' },
            ].map((s) => (
              <View key={s.l} style={styles.stat}>
                <Text variant="h1">{s.n}</Text>
                <Text variant="caption" tone="secondary">
                  {s.l}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.tabs}>
            <Segmented<Tab>
              value={tab}
              onChange={setTab}
              items={[
                { value: 'vlogs', label: 'Mini vlogs', count: home.data.memories.length },
                { value: 'moments', label: 'Moments' },
                { value: 'places', label: 'Places' },
              ]}
            />
          </View>

          {tab === 'vlogs' ? (
            <View style={styles.list}>
              <Pressable onPress={() => router.push('/vlogs/create')} style={styles.make} accessibilityRole="button" accessibilityLabel="Make a vlog from your photos and clips">
                <View style={styles.makeIcon}>
                  <Icon name="images" size={22} color={color.accent.on} />
                </View>
                <View style={styles.flex}>
                  <Text variant="title">Make a vlog</Text>
                  <Text variant="caption" tone="secondary">
                    A new bike, a birthday, a first day. Pick the small photos and clips; Circle makes the movie.
                  </Text>
                </View>
                <Icon name="chevron" size={16} color={color.text.tertiary} />
              </Pressable>

              {home.data.memories.length === 0 ? (
                <StateView icon="memories" title="Your first mini vlog is on its way." body="Check in somewhere, send a few snaps, and Circle puts them together." />
              ) : (
                home.data.memories.map((m, i) => (
                  <Animated.View key={m.id} entering={FadeInDown.delay(i * 70).duration(400)}>
                    <MemoryCard m={m} onPress={() => router.push({ pathname: '/memories/[id]', params: { id: m.id } })} />
                  </Animated.View>
                ))
              )}
            </View>
          ) : tab === 'moments' ? (
            <View style={styles.list}>
              {months.map((g) => (
                <View key={g.month} style={styles.monthBlock}>
                  <Text variant="title">{g.month}</Text>
                  <View style={styles.grid}>
                    {g.items.map((m) => {
                      const d = dayStamp(m.taken_at);
                      return (
                        <Pressable key={m.id} onPress={() => setViewing(m)} style={{ width: cell, height: cell * 1.33 }} accessibilityRole="button" accessibilityLabel={`${m.place}, ${d.day} ${d.month}`}>
                          <Image source={{ uri: m.image }} style={styles.cellImage} contentFit="cover" transition={200} />
                          <View style={styles.stamp}>
                            <Text style={styles.stampDay}>{d.day}</Text>
                            <Text style={styles.stampMonth}>{d.month.toUpperCase()}</Text>
                          </View>
                          <View style={styles.kindIcon}>
                            <Icon name={KIND_ICON[m.kind]} size={13} filled={m.kind === 'checkin'} color={m.kind === 'checkin' ? color.accent.text : color.text.primary} />
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.list}>
              {home.data.places.map((p, i) => (
                <View key={`${p.name}-${p.city}`} style={[styles.place, i > 0 && styles.placeRule]}>
                  <Image source={{ uri: p.cover }} style={styles.placeImage} contentFit="cover" />
                  <View style={styles.flex}>
                    <View style={styles.placeName}>
                      <Text variant="bodyMedium" numberOfLines={1} style={styles.shrink}>
                        {p.name}
                      </Text>
                      {p.verified ? <Icon name="verified" size={14} filled color={color.accent.text} /> : null}
                    </View>
                    <Text variant="caption" tone="tertiary">
                      {p.city} · {p.visits} {p.visits === 1 ? 'moment' : 'moments'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
        </Animated.View>
      )}

      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        {viewing ? (
          <View style={styles.viewer}>
            <Image source={{ uri: viewing.image }} style={StyleSheet.absoluteFill} contentFit="contain" />
            <SafeAreaView style={styles.viewerBar} edges={['top']}>
              <IconButton name="close" onPress={() => setViewing(null)} accessibilityLabel="Close" />
            </SafeAreaView>
            <SafeAreaView style={styles.viewerInfo} edges={['bottom']}>
              <Text variant="h2">{viewing.place}</Text>
              <Text variant="caption" tone="secondary">
                {new Date(viewing.taken_at).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                {viewing.verified ? ' · Verified check-in' : ''}
              </Text>
              {memoryOf(viewing.id) ? (
                <Button
                  title="Open its mini vlog"
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    const m = memoryOf(viewing.id);
                    setViewing(null);
                    if (m) router.push({ pathname: '/memories/[id]', params: { id: m.id } });
                  }}
                  style={styles.viewerBtn}
                />
              ) : null}
            </SafeAreaView>
          </View>
        ) : null}
      </Modal>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
  lead: {
    marginTop: -space.md,
    marginBottom: space.xl,
  },
  loading: {
    gap: space.lg,
  },
  stats: {
    flexDirection: 'row',
    gap: space.sm,
  },
  stat: {
    flex: 1,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  tabs: {
    marginTop: space.xl,
  },
  list: {
    marginTop: space.xl,
    gap: space.lg,
    paddingBottom: space.huge,
  },
  make: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  makeIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  memory: {
    height: 470,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
    justifyContent: 'space-between',
  },
  memoryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: space.md,
  },
  kindPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.fill.onPhoto,
  },
  inVlogs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  kindText: {
    fontFamily: font.sansBold,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.8,
    color: color.text.primary,
  },
  memoryBody: {
    padding: space.lg,
    gap: space.sm,
  },
  thumbs: {
    flexDirection: 'row',
    gap: space.xs,
    marginTop: space.xs,
  },
  thumb: {
    width: 40,
    height: 52,
    borderRadius: radius.xs,
    backgroundColor: color.bg.elevated,
  },
  more: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.onPhoto,
  },
  playRow: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.sm,
    paddingHorizontal: space.lg,
    minHeight: 40,
    borderRadius: radius.sm,
    backgroundColor: color.accent.primary,
  },
  monthBlock: {
    gap: space.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
  },
  cellImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.xs,
    backgroundColor: color.bg.raised,
  },
  stamp: {
    position: 'absolute',
    top: space.xs,
    left: space.xs,
    minWidth: 28,
    paddingVertical: 2,
    borderRadius: radius.xs,
    alignItems: 'center',
    backgroundColor: color.text.primary,
  },
  stampDay: {
    fontFamily: font.display,
    fontSize: 13,
    lineHeight: 14,
    color: color.text.inverse,
  },
  stampMonth: {
    fontFamily: font.sansBold,
    fontSize: 7,
    lineHeight: 8,
    letterSpacing: 0.5,
    color: color.text.inverse,
  },
  kindIcon: {
    position: 'absolute',
    right: space.xs,
    bottom: space.xs,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.onPhoto,
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  placeRule: {
    borderTopWidth: hairline,
    borderTopColor: color.line.subtle,
    paddingTop: space.md,
  },
  placeImage: {
    width: 52,
    height: 52,
    borderRadius: radius.sm,
  },
  placeName: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  viewer: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  viewerBar: {
    position: 'absolute',
    top: 0,
    left: space.sm,
  },
  viewerInfo: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: space.xl,
    gap: space.xs,
    backgroundColor: color.glass,
  },
  viewerBtn: {
    marginTop: space.md,
  },
}));
