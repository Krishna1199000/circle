import React, { useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Chip, Header, Segmented, Skeleton, StateView, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { MovieCard, Rail, SectionHeader } from './components';
import { useMovies } from './api';
import type { Movie } from '@/types/explore';

const COLS = 3;

/** What each language's shelf is called */
const SHELF: Record<string, string> = {
  Hindi: 'Bollywood',
  English: 'Hollywood',
  Tamil: 'Tamil',
  Telugu: 'Telugu',
  Malayalam: 'Malayalam',
  Kannada: 'Kannada',
  Punjabi: 'Punjabi',
  Marathi: 'Marathi',
  Bengali: 'Bengali',
};

/**
 * Every movie in Indian theatres right now, and what's releasing next, by language: a shelf each for
 * Hindi, English, Tamil, Telugu and more, or one language as a grid. Live from TMDB.
 */
export function MoviesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ lang?: string }>();
  const movies = useMovies();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<'now' | 'soon'>('now');
  const [lang, setLang] = useState<string | null>(params.lang ?? null);
  const cardW = Math.floor((Math.min(width, 640) - screenPadding * 2 - space.md * (COLS - 1)) / COLS);
  const list = (tab === 'now' ? movies.data?.now_playing : movies.data?.upcoming) ?? [];

  // Languages with something in this tab, in the server's order (Hindi, English, then regional)
  const languages = useMemo(() => {
    const order = movies.data?.languages ?? Object.keys(SHELF);
    return order.filter((l) => list.some((m) => m.language === l));
  }, [movies.data, list]);
  const others = list.filter((m) => !m.language || !languages.includes(m.language));

  const open = (m: Movie) => router.push({ pathname: '/explore/movie/[id]', params: { id: m.id } });
  const grid = (items: Movie[]) => (
    <View style={[styles.grid, styles.pad]}>
      {items.map((m) => (
        <MovieCard key={m.id} movie={m} width={cardW} soon={tab === 'soon'} onPress={() => open(m)} />
      ))}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View style={[styles.pad, styles.top]}>
          <Header back overline="Movies" title={lang ? `${SHELF[lang] ?? lang} movies` : 'In theatres'} />
          <Segmented
            value={tab}
            onChange={setTab}
            items={[
              { value: 'now', label: 'Now showing' },
              { value: 'soon', label: 'Coming soon' },
            ]}
          />
        </View>
        {languages.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            <Chip label="All" size="sm" selected={!lang} onPress={() => setLang(null)} />
            {languages.map((l) => (
              <Chip key={l} label={l} size="sm" selected={lang === l} onPress={() => setLang(lang === l ? null : l)} />
            ))}
          </ScrollView>
        ) : null}

        {movies.isPending ? (
          <View style={[styles.grid, styles.pad]}>
            {Array.from({ length: 9 }, (_, i) => (
              <Skeleton key={i} width={cardW} height={cardW * 1.5} corner={radius.lg} />
            ))}
          </View>
        ) : movies.isError ? (
          <StateView icon="film" title="Couldn't load movies." body="Check your connection and try again." actionLabel="Try again" onAction={() => movies.refetch()} />
        ) : !movies.data ? (
          <StateView icon="film" title="Movies aren't switched on yet." body="Add a TMDB key to the server to see what's in theatres." />
        ) : lang ? (
          list.some((m) => m.language === lang) ? (
            grid(list.filter((m) => m.language === lang))
          ) : (
            <StateView icon="film" title={tab === 'now' ? `No ${lang} movies in theatres right now.` : `No ${lang} releases announced yet.`} body="Try another language." />
          )
        ) : !list.length ? (
          <StateView icon="film" title={tab === 'now' ? 'Nothing listed in theatres.' : 'No releases announced yet.'} body="Check back later." />
        ) : (
          <View style={styles.shelves}>
            {languages.map((l) => {
              const items = list.filter((m) => m.language === l);
              return (
                <View key={l}>
                  <SectionHeader
                    title={SHELF[l] ?? l}
                    caption={`${items.length} ${l} ${items.length === 1 ? 'movie' : 'movies'}${tab === 'now' ? ' in theatres' : ' coming up'}`}
                    action="See all"
                    onAction={() => setLang(l)}
                  />
                  <Rail>
                    {items.slice(0, 15).map((m) => (
                      <MovieCard key={m.id} movie={m} soon={tab === 'soon'} onPress={() => open(m)} />
                    ))}
                  </Rail>
                </View>
              );
            })}
            {others.length ? (
              <View>
                <SectionHeader title="More languages" caption="dubbed and international releases" />
                <Rail>
                  {others.map((m) => (
                    <MovieCard key={m.id} movie={m} soon={tab === 'soon'} onPress={() => open(m)} />
                  ))}
                </Rail>
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  scroll: {
    paddingBottom: space.huge,
    gap: space.lg,
  },
  pad: {
    paddingHorizontal: screenPadding,
  },
  top: {
    gap: space.lg,
  },
  chips: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  shelves: {
    gap: space.xxl,
    paddingTop: space.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    rowGap: space.lg,
  },
}));
