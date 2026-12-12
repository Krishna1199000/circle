import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Chip, Header, Icon, IconButton, Input, Segmented, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { liveGet, qs } from '@/lib/liveApi';
import { EventCard, PartyCard, VenueCard } from './components';
import { useExploreList, useExploreWhere } from './api';
import type { EventItem, ExploreCategory, Venue } from '@/types/explore';

const META: Record<string, { overline: string; title: string; empty: string }> = {
  clubs: { overline: 'Nightlife', title: 'Clubs near you', empty: 'No clubs or bars found around you.' },
  concerts: { overline: 'Live', title: 'Events & gigs', empty: 'No upcoming gigs found in your city.' },
  dining: { overline: 'Food', title: 'Places to eat', empty: 'No restaurants or cafes found around you.' },
  outdoor: { overline: 'Play', title: 'Courts, turfs & karting', empty: 'Nothing to play found around you.' },
  parties: { overline: 'House parties', title: 'Parties this week', empty: 'No house parties coming up. Host the first one.' },
  celebrations: { overline: 'Celebrate', title: 'Party venues', empty: 'No party venues found around you.' },
};

type Item = { key: string; render: () => React.ReactNode };

const PLACEHOLDER: Record<string, string> = {
  clubs: 'Search clubs, bars, areas',
  dining: 'Search restaurants, cafes, food',
  outdoor: 'Search courts, turfs, karting',
  celebrations: 'Search party venues',
  concerts: 'Search artists, gigs, venues',
  parties: 'Search parties',
};
// What a typed search means in each section (so "bandra" finds clubs in Bandra, not banks)
const SEARCH_HINT: Record<string, { words: string; kind: Venue['kind'] | null }> = {
  clubs: { words: 'club bar lounge', kind: 'club' },
  dining: { words: 'restaurant cafe', kind: 'restaurant' },
  outdoor: { words: 'sports', kind: 'outdoor' },
  celebrations: { words: 'party venue', kind: null },
};

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ');
const matches = (q: string, ...fields: (string | null | undefined)[]) => {
  const hay = norm(fields.filter(Boolean).join(' '));
  return norm(q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
};

/** Places beyond the list, from a real search, once someone has typed a few letters (debounced). */
function useSectionSearch(category: string, q: string) {
  const { fix } = useExploreWhere();
  const [debounced, setDebounced] = useState(q);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 450);
    return () => clearTimeout(t);
  }, [q]);
  const hint = SEARCH_HINT[category];
  return useQuery({
    queryKey: ['explore', 'section-search', category, debounced, fix?.lat ?? null, fix?.lng ?? null],
    enabled: !!hint && !!fix && debounced.length >= 3,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const r = await liveGet<{ items: Venue[] }>(`places/search?${qs({ q: `${debounced} ${hint.words}`, lat: fix?.lat, lng: fix?.lng })}`);
      return (r?.items ?? []).filter((v) => !hint.kind || v.kind === hint.kind);
    },
  });
}

export function CategoryScreen() {
  const { category, tab: startTab } = useLocalSearchParams<{ category: ExploreCategory; tab?: string }>();
  const router = useRouter();
  const list = useExploreList(category);
  const meta = META[category] ?? { overline: 'Explore', title: 'Explore', empty: 'Nothing here yet.' };
  const [tab, setTab] = useState<'here' | 'other'>(startTab === 'other' ? 'other' : 'here');
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const searching = q.trim().length > 0;
  const remote = useSectionSearch(category, q);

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
    list
      .filter((e) => !searching || matches(q, e.title, e.artist, e.venue_name, e.area, e.city_label, e.genre))
      .map((e) => ({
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
      ? (() => {
          const local = list.data.items.filter((v) => !searching || matches(q, v.name, v.area, v.city, ...v.tags));
          const seen = new Set(local.map((v) => v.id));
          const more = searching ? (remote.data ?? []).filter((v) => !seen.has(v.id)) : [];
          return [...local, ...more].map((v) => ({
            key: v.id,
            render: () => <VenueCard venue={v} wide onPress={() => router.push({ pathname: '/explore/venue/[id]', params: { id: v.id } })} />,
          }));
        })()
      : list.data.kind === 'parties'
        ? list.data.items.filter((p) => !searching || matches(q, p.title, p.area, ...p.vibe)).map((p) => ({
            key: p.id,
            render: () => <PartyCard party={p} wide onPress={() => router.push({ pathname: '/explore/party/[id]', params: { id: p.id } })} />,
          }))
        : [];

  const header = (
    <View>
      <Header back overline={meta.overline} title={meta.title} />
      <View style={styles.search}>
        <Input
          value={q}
          onChangeText={setQ}
          placeholder={PLACEHOLDER[category] ?? 'Search'}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel={PLACEHOLDER[category] ?? 'Search'}
          trailing={
            q ? (
              <IconButton name="close" size={18} onPress={() => setQ('')} accessibilityLabel="Clear search" />
            ) : (
              <Icon name="search" size={18} color={color.text.tertiary} />
            )
          }
        />
        {searching && remote.isFetching ? (
          <Text variant="caption" tone="tertiary">
            Looking further around you…
          </Text>
        ) : null}
      </View>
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
          extraData={`${tab}-${cityFilter}-${q}-${remote.dataUpdatedAt}`}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            <StateView
              title={searching ? `Nothing matches “${q.trim()}”.` : events && tab === 'other' ? 'Nothing coming up in other cities yet.' : meta.empty}
              body={searching ? 'Try a name, an area or a kind of place.' : 'Pull down on Explore to refresh, or try search.'}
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
  search: {
    gap: space.xs,
    marginBottom: space.lg,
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
