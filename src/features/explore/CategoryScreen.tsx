import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Chip, Header, Icon, Segmented, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { EventCard, PartyCard, VenueCard } from './components';
import { useExploreList } from './api';
import type { EventItem, ExploreCategory } from '@/types/explore';

const META: Record<string, { overline: string; title: string; empty: string }> = {
  clubs: { overline: 'Nightlife', title: 'Clubs near you', empty: 'No clubs or bars found around you.' },
  concerts: { overline: 'Live', title: 'Events & gigs', empty: 'No upcoming gigs found in your city.' },
  dining: { overline: 'Food', title: 'Places to eat', empty: 'No restaurants or cafes found around you.' },
  outdoor: { overline: 'Play', title: 'Courts, turfs & karting', empty: 'Nothing to play found around you.' },
  parties: { overline: 'House parties', title: 'Parties this week', empty: 'No house parties coming up. Host the first one.' },
  celebrations: { overline: 'Celebrate', title: 'Party venues', empty: 'No party venues found around you.' },
};

type Item = { key: string; render: () => React.ReactNode };

export function CategoryScreen() {
  const { category, tab: startTab } = useLocalSearchParams<{ category: ExploreCategory; tab?: string }>();
  const router = useRouter();
  const list = useExploreList(category);
  const meta = META[category] ?? { overline: 'Explore', title: 'Explore', empty: 'Nothing here yet.' };
  const [tab, setTab] = useState<'here' | 'other'>(startTab === 'other' ? 'other' : 'here');
  const [cityFilter, setCityFilter] = useState<string | null>(null);

  const events = list.data?.kind === 'events' ? list.data : null;
  // Other cities, busiest first
  const cities = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of events?.elsewhere ?? []) {
      const c = e.city_label || 'India';
      n.set(c, (n.get(c) ?? 0) + 1);
    }
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [events]);

  const showEvents = (list: EventItem[]): Item[] =>
    list.map((e) => ({
      key: e.id,
      render: () => <EventCard event={e} wide onPress={() => router.push({ pathname: '/explore/event/[id]', params: { id: e.id } })} />,
    }));

  const items: Item[] = !list.data
    ? []
    : events
      ? tab === 'other'
        ? showEvents(events.elsewhere.filter((e) => !cityFilter || (e.city_label || 'India') === cityFilter))
        : showEvents(events.items)
      : list.data.kind === 'venues'
      ? list.data.items.map((v) => ({
          key: v.id,
          render: () => <VenueCard venue={v} wide onPress={() => router.push({ pathname: '/explore/venue/[id]', params: { id: v.id } })} />,
        }))
      : list.data.kind === 'parties'
        ? list.data.items.map((p) => ({
            key: p.id,
            render: () => <PartyCard party={p} wide onPress={() => router.push({ pathname: '/explore/party/[id]', params: { id: p.id } })} />,
          }))
        : [];

  const header = (
    <View>
      <Header back overline={meta.overline} title={meta.title} />
      {events ? (
        <View style={styles.tabs}>
          <Segmented
            items={[
              { value: 'here', label: events.city },
              { value: 'other', label: 'Other cities' },
            ]}
            value={tab}
            onChange={(v) => setTab(v)}
          />
          {tab === 'other' && cities.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="All" size="sm" selected={!cityFilter} onPress={() => setCityFilter(null)} />
              {cities.map((c) => (
                <Chip key={c} label={c} size="sm" selected={cityFilter === c} onPress={() => setCityFilter(cityFilter === c ? null : c)} />
              ))}
            </ScrollView>
          ) : null}
        </View>
      ) : null}
      {category === 'concerts' ? (
        <Pressable onPress={() => router.push('/explore/search')} style={styles.allCities} accessibilityRole="button">
          <Icon name="search" size={16} color={color.text.secondary} />
          <Text variant="secondary" tone="secondary" style={styles.flex}>
            Search concerts in every city
          </Text>
          <Icon name="chevron" size={14} color={color.text.tertiary} />
        </Pressable>
      ) : null}
      {category === 'parties' ? (
        <Pressable onPress={() => router.push('/host/party')} style={styles.allCities} accessibilityRole="button">
          <Icon name="house" size={16} color={color.text.secondary} />
          <Text variant="secondary" tone="secondary" style={styles.flex}>
            Host your own house party
          </Text>
          <Icon name="chevron" size={14} color={color.text.tertiary} />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      {list.isPending ? (
        <View style={styles.padded}>
          {header}
          <View style={styles.loading}>
            <Skeleton width="100%" height={220} corner={radius.lg} />
            <Skeleton width="100%" height={220} corner={radius.lg} />
          </View>
        </View>
      ) : list.isError ? (
        <View style={styles.padded}>
          {header}
          <StateView title="Couldn't load this list." actionLabel="Try again" onAction={() => list.refetch()} />
        </View>
      ) : (
        <FlashList
          data={items}
          keyExtractor={(i) => i.key}
          ListHeaderComponent={header}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          extraData={`${tab}-${cityFilter}`}
          ListEmptyComponent={
            <StateView
              title={events && tab === 'other' ? 'Nothing coming up in other cities yet.' : meta.empty}
              body="Pull down on Explore to refresh, or try search."
            />
          }
          renderItem={({ item }) => <>{item.render()}</>}
        />
      )}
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
  padded: {
    paddingHorizontal: screenPadding,
  },
  list: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.huge,
  },
  loading: {
    gap: space.xl,
  },
  gap: {
    height: space.xxl,
  },
  tabs: {
    gap: space.md,
    marginBottom: space.lg,
  },
  chips: {
    gap: space.sm,
  },
  allCities: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    marginBottom: space.xl,
  },
}));
