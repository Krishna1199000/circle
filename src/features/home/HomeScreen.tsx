import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated from 'react-native-reanimated';
import { Chip, IconButton, Segmented, Skeleton, StateView, Text, Wordmark, color, radius, screenPadding, space, themedStyles, enter } from '@/ui';
import { useOwnProfile } from '@/features/auth/session';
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

function greeting(name?: string | null) {
  const h = new Date().getHours();
  const n = name ? `, ${name}` : '';
  if (h < 5) return `still up${n}?`;
  if (h < 12) return `gm${n}`;
  if (h < 17) return `what's the plan${n}?`;
  return `what's the move${n}?`;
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
  const profile = useOwnProfile();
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
    await Promise.all([qc.invalidateQueries({ queryKey: ['scene'] }), qc.invalidateQueries({ queryKey: ['stories'] })]);
    setRefreshing(false);
  }, [qc]);

  const inCount = requests.data?.incoming.length ?? 0;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottom }}
        stickyHeaderIndices={[2]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text.secondary} colors={[color.text.secondary]} progressBackgroundColor={color.bg.elevated} />}
      >
        <Animated.View entering={enter.fade} style={styles.top}>
          <View style={styles.bar}>
            <Wordmark size={26} />
            <View style={styles.barIcons}>
              <BellButton count={counts.data?.alerts ?? 0} />
              <IconButton name="camera" onPress={() => router.push('/camera')} accessibilityLabel="Camera" />
            </View>
          </View>
          <Text variant="display" style={styles.hello}>
            {greeting(profile.data?.first_name)}
          </Text>
        </Animated.View>

        <StoriesRow />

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
  top: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xs,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barIcons: {
    flexDirection: 'row',
    marginRight: -space.sm,
  },
  hello: {
    marginTop: space.md,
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
