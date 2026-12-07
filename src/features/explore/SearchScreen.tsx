import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Divider, Icon, IconButton, Input, StateView, Text, color, radius, screenPadding, space, Spinner, themedStyles } from '@/ui';
import { distance, fromPrice, whenLabel } from './format';
import { useSearch } from './api';

function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function ResultRow({ image, title, meta, onPress }: { image: string; title: string; meta: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={title}>
      <Image source={{ uri: image }} style={styles.thumb} contentFit="cover" transition={200} />
      <View style={styles.flex}>
        <Text variant="bodyMedium" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <Icon name="chevron" size={14} color={color.text.tertiary} />
    </Pressable>
  );
}

/** Nearby by default; type to search every city (BookMyShow-style). */
export function SearchScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const router = useRouter();
  const [query, setQuery] = useState(params.q ?? '');
  const debounced = useDebounced(query);
  const search = useSearch(debounced);
  const r = search.data;
  const empty = r && !r.events.length && !r.clubs.length && !r.dining.length && !r.outdoor.length && !r.parties.length && !r.movies.length && !r.artists.length;

  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <View style={styles.section}>
      <Text variant="overline" tone="tertiary">
        {title}
      </Text>
      {children}
    </View>
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.bar}>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <View style={styles.flex}>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder="Artist, movie, club, restaurant, city"
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search"
            trailing={search.isFetching ? <Spinner size={18} /> : null}
          />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!debounced ? (
          <Text variant="caption" tone="tertiary" style={styles.hint}>
            Showing what’s near you. Search to see every city.
          </Text>
        ) : null}

        {empty ? (
          <StateView icon="search" title={`Nothing for “${debounced}”.`} body="Try an artist, a genre like techno, or a city." />
        ) : null}

        {r?.events.length ? (
          <Section title={debounced ? 'Events' : 'Coming up near you'}>
            {r.events.map((e, i) => (
              <View key={e.id}>
                <ResultRow
                  image={e.image}
                  title={e.title}
                  meta={[whenLabel(e.starts_at), e.distance_km === null ? e.city : distance(e.distance_km), fromPrice(e).toLowerCase()].join('  ·  ')}
                  onPress={() => router.push({ pathname: '/explore/event/[id]', params: { id: e.id } })}
                />
                {i < r.events.length - 1 ? <Divider inset={72} /> : null}
              </View>
            ))}
          </Section>
        ) : null}

        {r?.artists.length ? (
          <Section title={debounced ? 'Artists' : 'Trending artists'}>
            {r.artists.map((a) => (
              <ResultRow
                key={a.id}
                image={a.image}
                title={a.name}
                meta={[`#${a.rank} in India`, a.top_song].filter(Boolean).join('  ·  ')}
                onPress={() => router.push({ pathname: '/explore/artist/[id]', params: { id: a.id } })}
              />
            ))}
          </Section>
        ) : null}

        {r?.movies.length ? (
          <Section title={debounced ? 'Movies' : 'In theatres'}>
            {r.movies.map((m) => (
              <ResultRow
                key={m.id}
                image={m.poster}
                title={m.title}
                meta={[m.release_date?.slice(0, 4), m.language?.toUpperCase(), m.rating ? `★ ${m.rating.toFixed(1)}` : null].filter(Boolean).join('  ·  ')}
                onPress={() => router.push({ pathname: '/explore/movie/[id]', params: { id: m.id } })}
              />
            ))}
          </Section>
        ) : null}

        {r?.clubs.length ? (
          <Section title="Clubs & nights out">
            {r.clubs.map((v) => (
              <ResultRow
                key={v.id}
                image={v.image}
                title={v.name}
                meta={[v.area, distance(v.distance_km), v.tags[0]].filter(Boolean).join('  ·  ')}
                onPress={() => router.push({ pathname: '/explore/venue/[id]', params: { id: v.id } })}
              />
            ))}
          </Section>
        ) : null}

        {r?.dining.length ? (
          <Section title="Restaurants">
            {r.dining.map((v) => (
              <ResultRow
                key={v.id}
                image={v.image}
                title={v.name}
                meta={[v.area, distance(v.distance_km), v.tags[0]].filter(Boolean).join('  ·  ')}
                onPress={() => router.push({ pathname: '/explore/venue/[id]', params: { id: v.id } })}
              />
            ))}
          </Section>
        ) : null}

        {r?.outdoor.length ? (
          <Section title="Courts & turfs">
            {r.outdoor.map((v) => (
              <ResultRow
                key={v.id}
                image={v.image}
                title={v.name}
                meta={[v.area, distance(v.distance_km), v.tags[0]].filter(Boolean).join('  ·  ')}
                onPress={() => router.push({ pathname: '/explore/venue/[id]', params: { id: v.id } })}
              />
            ))}
          </Section>
        ) : null}

        {r?.parties.length ? (
          <Section title="House parties">
            {r.parties.map((p) => (
              <ResultRow
                key={p.id}
                image={p.image}
                title={p.title}
                meta={[whenLabel(p.starts_at), p.area].join('  ·  ')}
                onPress={() => router.push({ pathname: '/explore/party/[id]', params: { id: p.id } })}
              />
            ))}
          </Section>
        ) : null}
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
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingLeft: screenPadding - space.md,
    paddingRight: screenPadding,
    paddingTop: space.sm,
  },
  content: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.huge,
  },
  hint: {
    marginTop: space.lg,
  },
  section: {
    marginTop: space.xxl,
    gap: space.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.md,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
}));
