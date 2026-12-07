import React from 'react';
import { Pressable, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, Header, Icon, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { useTrendingArtists } from './api';
import type { Artist } from '@/types/explore';

/** India's most-played artists right now, ranked (Apple Music chart, refreshed every few hours). */
export function ChartsScreen() {
  const router = useRouter();
  const artists = useTrendingArtists();

  const header = <Header back overline="Charts" title="Trending in India" />;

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
          <StateView icon="chart" title="Couldn't load the charts." body="Check your connection and try again." actionLabel="Try again" onAction={() => artists.refetch()} />
        </View>
      ) : (
        <FlashList
          data={artists.data}
          keyExtractor={(a) => a.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={<StateView icon="chart" title="The chart is empty right now." body="Pull down to refresh in a bit." />}
          renderItem={({ item }) => <ArtistRow artist={item} onPress={() => router.push({ pathname: '/explore/artist/[id]', params: { id: item.id } })} />}
        />
      )}
    </SafeAreaView>
  );
}

function ArtistRow({ artist, onPress }: { artist: Artist; onPress: () => void }) {
  const meta = [artist.genre, artist.peak ? `peak #${artist.peak}` : null].filter(Boolean).join(' · ');
  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`Number ${artist.rank}, ${artist.name}`}>
      <Text variant="title" tone="tertiary" style={styles.rank}>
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
            {artist.chart_songs > 1 ? `  +${artist.chart_songs - 1} more on the chart` : ''}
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
  list: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.huge,
  },
  flex: {
    flex: 1,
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
