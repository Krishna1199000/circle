import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated from 'react-native-reanimated';
import { Chip, Icon, IconButton, Segmented, Skeleton, StateView, Text, color, font, lift, radius, screenPadding, space, themedStyles, enter } from '@/ui';
import { useExploreHome, useExploreWhere } from '@/features/explore/api';
import { EventCard, Rail, SectionHeader } from '@/features/explore/components';
import { FeaturedEvent } from './FeaturedEvent';
import { useTabBarInset } from '@/features/navigation/TabBar';
import { StoriesRow } from '@/features/snaps/StoriesRow';
import { SCENE_RADII, useRequestsOverview, useSceneRadius, useScenePlaces } from './api';
import { PlaceCard } from './PlaceCard';
import { AroundYou } from './AroundYou';
import { SquadView } from './SquadView';
import { RequestsView } from './RequestsView';
import { BellButton } from '@/features/notifications/BellButton';
import { useBadgeCounts } from '@/features/notifications/api';
import { count, noun } from '@/lib/plural';

type Tab = 'scene' | 'squad' | 'requests';

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return 'Still up?';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** The featured night and "your scene" rail: the same live events Discover shows (shared cache). */
function Tonight() {
  const router = useRouter();
  const home = useExploreHome();
  const data = home.data;
  const featured = data?.festivals[0] ?? data?.tonight[0] ?? data?.concerts[0];
  const scene = (data?.concerts ?? []).filter((e) => e.id !== featured?.id).slice(0, 10);
  const openEvent = (id: string) => router.push({ pathname: '/explore/event/[id]', params: { id } });

  if (home.isPending && !data) {
    return (
      <View style={styles.pad}>
        <Skeleton height={340} corner={radius.xl} />
      </View>
    );
  }
  if (!featured) return null;
  return (
    <>
      <View style={styles.pad}>
        <FeaturedEvent event={featured} onPress={() => openEvent(featured.id)} />
      </View>
      {scene.length ? (
        <View style={styles.block}>
          <SectionHeader title="Your scene" action="See all" onAction={() => router.push({ pathname: '/explore/list/[category]', params: { category: 'concerts' } })} />
          <Rail>
            {scene.map((e) => (
              <EventCard key={e.id} event={e} onPress={() => openEvent(e.id)} />
            ))}
          </Rail>
        </View>
      ) : null}
    </>
  );
}

function Scene() {
  const places = useScenePlaces();
  const current = useSceneRadius((s) => s.radius);
  const setRadius = useSceneRadius((s) => s.setRadius);
  const total = (places.data ?? []).reduce((n, p) => n + p.here, 0);

  return (
    <View style={styles.section}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.radii} contentContainerStyle={styles.radiiRow}>
        {SCENE_RADII.map((r) => (
          <Chip key={r} label={`${r / 1000} km`} size="sm" selected={current === r} onPress={() => setRadius(r)} />
        ))}
      </ScrollView>

      <AroundYou />

      {places.isPending ? (
        [0, 1].map((i) => <Skeleton key={i} height={330} corner={radius.xl} />)
      ) : places.isError ? (
        <StateView title="The scene isn't loading." body="Pull down to try again." actionLabel="Retry" onAction={() => places.refetch()} />
      ) : !places.data.length ? (
        <StateView icon="nearby" title="No spots lit within this radius." body="Places show up here once people check in. Widen it a little, the night's out there." />
      ) : (
        <>
          <Text variant="caption" tone="tertiary">
            {count(places.data.length, 'spot')} lit · {total} verified {noun(total, 'person', 'people')} checked in
          </Text>
          {places.data.map((p, i) => (
            <PlaceCard key={p.id} place={p} index={i} />
          ))}
        </>
      )}
    </View>
  );
}

/** Home: stories, then the scene around you, your squad wherever they are, and requests. */
export function HomeScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const bottom = useTabBarInset();
  const { city } = useExploreWhere();
  const requests = useRequestsOverview();
  const counts = useBadgeCounts();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>('scene');
  // Notifications link to /home?tab=requests
  useEffect(() => {
    if (params.tab === 'requests' || params.tab === 'squad' || params.tab === 'scene') setTab(params.tab);
  }, [params.tab]);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['scene'] }),
      qc.invalidateQueries({ queryKey: ['stories'] }),
      qc.invalidateQueries({ queryKey: ['explore', 'home'] }),
    ]);
    setRefreshing(false);
  }, [qc]);

  const inCount = requests.data?.incoming.length ?? 0;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottom }}
        // 0 header · 1 "Going out" · 2 stories · 3 featured + scene · 4 vlogs · 5 the sticky tabs · 6 body
        stickyHeaderIndices={[5]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text.secondary} colors={[color.text.secondary]} progressBackgroundColor={color.bg.elevated} />}
      >
        <Animated.View entering={enter.fade} style={styles.top}>
          <View style={styles.bar}>
            <View style={styles.flex}>
              <Text variant="display" style={styles.hello} numberOfLines={1}>
                {greeting()}
              </Text>
              <Pressable onPress={() => router.push('/settings/location')} style={styles.city} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel={`City: ${city}. Change`}>
                <Icon name="pin" size={18} color={color.text.primary} />
                <Text variant="bodyMedium" numberOfLines={1}>
                  {city}
                </Text>
                <Icon name="down" size={14} color={color.text.primary} />
              </Pressable>
            </View>
            <View style={styles.barIcons}>
              <View style={styles.round}>
                <BellButton count={counts.data?.alerts ?? 0} />
              </View>
              <View style={styles.round}>
                <IconButton name="share" onPress={() => router.navigate('/chats')} accessibilityLabel="Messages" />
              </View>
            </View>
          </View>
          <Pressable onPress={() => router.push('/explore/search')} style={styles.search} accessibilityRole="search" accessibilityLabel="Search artists, events, venues">
            <Icon name="search" size={20} color={color.text.tertiary} />
            <Text variant="body" tone="tertiary" numberOfLines={1}>
              Artists, events, venues
            </Text>
          </Pressable>
        </Animated.View>

        <View style={styles.storiesHead}>
          <SectionHeader title="Going out" action="See all" onAction={() => router.push('/vlogs')} />
        </View>
        <StoriesRow />

        <Tonight />

        <Pressable onPress={() => router.push('/vlogs')} style={styles.reels} accessibilityRole="button" accessibilityLabel="Vlogs and memes">
          <View style={styles.reelsIcon}>
            <Icon name="film" size={22} color={color.accent.primary} />
          </View>
          <View style={styles.flex}>
            <Text variant="bodyMedium">Vlogs & memes</Text>
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              nights out, reels and what everyone's laughing at
            </Text>
          </View>
          <Icon name="chevron" size={16} color={color.text.tertiary} />
        </Pressable>

        <View style={styles.sticky}>
          <Segmented
            value={tab}
            onChange={setTab}
            items={[
              { value: 'scene', label: 'The Scene' },
              { value: 'squad', label: 'Squad' },
              { value: 'requests', label: 'Requests', count: inCount },
            ]}
          />
        </View>

        <View style={styles.body}>
          {tab === 'scene' ? <Scene /> : tab === 'squad' ? <SquadView /> : <RequestsView />}
        </View>
      </ScrollView>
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
  top: {
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    gap: space.lg,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  barIcons: {
    flexDirection: 'row',
    gap: space.sm,
    paddingTop: space.xs,
  },
  round: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.secondary,
  },
  hello: {
    fontFamily: font.display,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -1,
  },
  city: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs + 2,
    marginTop: space.xs,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    height: 52,
    paddingHorizontal: space.lg + space.xs,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  storiesHead: {
    paddingTop: space.xl,
    marginBottom: -space.sm,
  },
  pad: {
    paddingHorizontal: screenPadding,
    paddingTop: space.lg,
  },
  block: {
    paddingTop: space.xl,
  },
  reels: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginHorizontal: screenPadding,
    marginTop: space.md,
    marginBottom: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    ...lift(1),
  },
  reelsIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.soft,
  },
  sticky: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.sm,
    backgroundColor: color.glass,
  },
  body: {
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
  },
  section: {
    gap: space.md,
  },
  radii: {
    flexGrow: 0,
    marginHorizontal: -screenPadding,
  },
  radiiRow: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  card: {
    borderRadius: radius.xl,
  },
}));
