import React from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Button, Divider, Icon, IconButton, Screen, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { DetailHero } from './DetailHero';
import { EventCard, Rail } from './components';
import { useArtist } from './api';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** One chart artist: where they sit on Spotify's India or worldwide chart, their songs and any shows coming up. */
export function ArtistDetailScreen() {
  const { id, chart } = useLocalSearchParams<{ id: string; chart?: string }>();
  const board = chart === 'global' ? 'global' : 'india';
  const router = useRouter();
  const artist = useArtist(id, board);

  if (artist.isPending) {
    return (
      <View style={styles.root}>
        <Skeleton width="100%" height={400} corner={0} />
        <View style={styles.loadingBody}>
          <Skeleton width="60%" height={28} />
          <Skeleton width="40%" height={14} />
        </View>
      </View>
    );
  }

  if (artist.isError || !artist.data) {
    return (
      <Screen>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <StateView icon="music" title="This artist isn't on the chart anymore." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const a = artist.data;
  const worldwide = (a.board ?? board) === 'global';
  const songChart = worldwide ? 'Spotify Global Top 50' : 'Spotify India Top 200';
  const stats = [`#${a.rank} ${worldwide ? 'worldwide' : 'in India'}`, a.chart_songs ? `${a.chart_songs} in the ${worldwide ? 'Global Top 50' : 'India Top 200'}` : null, a.genre].filter(Boolean).join('  ·  ');
  const searchShows = () => router.push({ pathname: '/explore/search', params: { q: a.name } });

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <DetailHero images={[a.image]}>
          <Text variant="overline" tone="secondary">
            {stats}
          </Text>
          <Text variant="display">{a.name}</Text>
        </DetailHero>

        <View style={styles.body}>
          {a.spotify_url ? (
            <Button title="Open in Spotify" variant="secondary" onPress={() => Linking.openURL(a.spotify_url as string)} />
          ) : null}

          {a.chart.length ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                {`On the ${songChart} this week`}
              </Text>
              {a.chart.map((s) => (
                <Pressable key={s.url} onPress={() => Linking.openURL(s.url)} style={styles.song} accessibilityRole="link" accessibilityLabel={`${s.title}, number ${s.rank}`}>
                  <Text variant="title" tone="tertiary" style={styles.rank}>
                    {s.rank}
                  </Text>
                  {s.artwork ? <Image source={{ uri: s.artwork }} style={styles.art} contentFit="cover" /> : null}
                  <Text variant="bodyMedium" numberOfLines={1} style={styles.flex}>
                    {s.title}
                  </Text>
                  <Icon name="external" size={16} color={color.text.tertiary} />
                </Pressable>
              ))}
            </View>
          ) : null}

          {a.top_tracks.length ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                Top songs
              </Text>
              {a.top_tracks.map((t, i) => (
                <View key={`${t.title}-${i}`}>
                  {i ? <Divider /> : null}
                  <Pressable
                    disabled={!t.url}
                    onPress={() => t.url && Linking.openURL(t.url)}
                    style={styles.song}
                    accessibilityRole="link"
                    accessibilityLabel={`Listen to ${t.title}`}
                  >
                    {t.artwork ? <Image source={{ uri: t.artwork }} style={styles.art} contentFit="cover" /> : <View style={styles.art} />}
                    <View style={styles.flex}>
                      <Text variant="bodyMedium" numberOfLines={1}>
                        {t.title}
                      </Text>
                      {t.album ? (
                        <Text variant="caption" tone="tertiary" numberOfLines={1}>
                          {t.album}
                        </Text>
                      ) : null}
                    </View>
                    {t.duration_s ? (
                      <Text variant="caption" tone="tertiary">
                        {mmss(t.duration_s)}
                      </Text>
                    ) : null}
                    <Icon name="play" size={16} color={color.text.secondary} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.shows}>
          <Text variant="overline" tone="tertiary" style={styles.padded}>
            Upcoming shows
          </Text>
          {a.shows.length ? (
            <Rail>
              {a.shows.map((e) => (
                <EventCard key={e.id} event={e} onPress={() => router.push({ pathname: '/explore/event/[id]', params: { id: e.id } })} />
              ))}
            </Rail>
          ) : (
            <View style={styles.padded}>
              <Text variant="secondary" tone="secondary">
                No shows announced in the places we track yet.
              </Text>
              <Button title={`Search shows by ${a.name}`} variant="secondary" onPress={searchShows} style={styles.searchBtn} />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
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
  scroll: {
    paddingBottom: space.huge,
  },
  loadingBody: {
    padding: screenPadding,
    gap: space.md,
  },
  body: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xl,
    gap: space.xxl,
  },
  section: {
    gap: space.sm,
  },
  song: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  rank: {
    width: space.xl,
    textAlign: 'center',
  },
  art: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
  shows: {
    marginTop: space.xxl,
  },
  padded: {
    paddingHorizontal: screenPadding,
    marginBottom: space.md,
  },
  searchBtn: {
    marginTop: space.md,
  },
}));
