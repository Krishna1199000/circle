import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, Header, Icon, Segmented, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { useTrendingArtists } from './api';
import { listenersLabel } from './format';
import type { Artist, ArtistBoard } from '@/types/explore';

const BOARDS: { value: ArtistBoard; label: string }[] = [
  { value: 'india', label: 'India' },
  { value: 'global', label: 'Worldwide' },
];

const ABOUT: Record<ArtistBoard, string> = {
  india:
    'Indian artists with a song on Spotify’s India Top 200 this week, ranked by monthly listeners. Spotify counts listeners worldwide, not per country. Updated every few hours.',
  global: 'The artists with the most monthly listeners on Spotify. Updated every few hours.',
};

/** Spotify's top artists this week, in India or worldwide. */
export function ChartsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ chart?: string }>();
  const [board, setBoard] = useState<ArtistBoard>(params.chart === 'global' ? 'global' : 'india');
  const artists = useTrendingArtists(board);

  const header = (
    <View style={styles.headerBlock}>
      <Header back overline="Charts" title="Top artists" />
      <Segmented items={BOARDS} value={board} onChange={setBoard} />
    </View>
  );
  const footer = (
    <Text variant="caption" tone="tertiary" style={styles.footer}>
      {ABOUT[board]} Chart data: Spotify.
    </Text>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      {artists.isPending ? (
        <View style={styles.pad}>
          {header}
          {Array.from({ length: 8 }, (_, i) => (
            <View key={i} style={styles.row}>
              <Skeleton width={56} height={56} corner={radius.full} />
              <View style={styles.flex}>
                <Skeleton width="60%" height={16} />
              </View>
            </View>
          ))}
        </View>
      ) : artists.isError ? (
        <View style={styles.pad}>
          {header}
          <StateView icon="chart" title="Couldn't load the chart." body="Check your connection and try again." actionLabel="Try again" onAction={() => artists.refetch()} />
        </View>
      ) : (
        <FlashList
          data={artists.data}
          keyExtractor={(a) => `${board}-${a.id}`}
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          ListFooterComponent={artists.data?.length ? footer : null}
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={<StateView icon="chart" title="This chart is empty right now." body="Check back in a little while." />}
          renderItem={({ item }) => (
            <ArtistRow artist={item} onPress={() => router.push({ pathname: '/explore/artist/[id]', params: { id: item.id, chart: board } })} />
          )}
        />
      )}
    </SafeAreaView>
  );
}

function ArtistRow({ artist, onPress }: { artist: Artist; onPress: () => void }) {
  const listeners = listenersLabel(artist.monthly_listeners);
  const songs = artist.board === 'global' ? 'Global Top 50' : 'India Top 200';
  const meta = listeners ?? (artist.chart_songs ? `${artist.chart_songs} in the ${songs}` : null);
  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`Number ${artist.rank}, ${artist.name}${listeners ? `, ${listeners}` : ''}`}>
      <Text variant="title" tone="tertiary" numeric style={styles.rank}>
        {artist.rank}
      </Text>
      <Image source={{ uri: artist.image }} style={styles.photo} contentFit="cover" transition={200} />
      <View style={styles.flex}>
        <Text variant="bodyMedium" numberOfLines={1}>
          {artist.name}
        </Text>
        {artist.top_song ? (
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {artist.top_song}
          </Text>
        ) : null}
        {meta ? (
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron" size={14} color={color.text.tertiary} />
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  pad: {
    paddingHorizontal: screenPadding,
    gap: space.md,
  },
  headerBlock: {
    gap: space.lg,
    paddingBottom: space.md,
  },
  list: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.huge,
  },
  footer: {
    paddingTop: space.xl,
  },
  flex: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
  rank: {
    width: space.xl,
    textAlign: 'center',
  },
  photo: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: color.bg.raised,
  },
}));
