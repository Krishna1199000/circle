import React from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Avatar, Button, Divider, Icon, IconButton, Screen, Skeleton, StateView, Tag, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { DetailHero } from './DetailHero';
import { Rail } from './components';
import { useMovie } from './api';
import { noun } from '@/lib/plural';

const runtime = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`);
const released = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/** One movie: what it is, who's in it, the trailer, and where to book or stream it. Live from TMDB. */
export function MovieDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const movie = useMovie(id);

  if (movie.isPending) {
    return (
      <View style={styles.root}>
        <Skeleton width="100%" height={400} corner={0} />
        <View style={styles.loadingBody}>
          <Skeleton width="70%" height={28} />
          <Skeleton width="50%" height={14} />
        </View>
      </View>
    );
  }

  if (movie.isError || !movie.data) {
    return (
      <Screen>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <StateView icon="film" title="This movie isn't available." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const m = movie.data;
  const upcoming = !!m.release_date && new Date(m.release_date).getTime() > Date.now();
  const facts = [m.certification, m.runtime_min ? runtime(m.runtime_min) : null, m.language?.toUpperCase()].filter(Boolean).join('  ·  ');

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <DetailHero images={[m.backdrop || m.poster]}>
          {m.genres.length ? (
            <Text variant="overline" tone="secondary">
              {m.genres.slice(0, 3).join('  ·  ')}
            </Text>
          ) : null}
          <Text variant="display">{m.title}</Text>
        </DetailHero>

        <View style={styles.body}>
          <View style={styles.head}>
            <Image source={{ uri: m.poster }} style={styles.poster} contentFit="cover" />
            <View style={styles.flex}>
              {m.rating ? (
                <View style={styles.rating}>
                  <Icon name="star" size={16} filled color={color.text.primary} />
                  <Text variant="h2">{m.rating.toFixed(1)}</Text>
                  <Text variant="caption" tone="tertiary">
                    /10 · {m.votes.toLocaleString('en-IN')} {noun(m.votes, 'vote')}
                  </Text>
                </View>
              ) : (
                <Text variant="secondary" tone="tertiary">
                  Not rated yet
                </Text>
              )}
              {facts ? (
                <Text variant="secondary" tone="secondary">
                  {facts}
                </Text>
              ) : null}
              {m.release_date ? (
                <Text variant="caption" tone="tertiary">
                  {upcoming ? 'Releases' : 'Released'} {released(m.release_date)}
                </Text>
              ) : null}
              {m.director ? (
                <Text variant="caption" tone="tertiary">
                  Directed by {m.director}
                </Text>
              ) : null}
            </View>
          </View>

          {m.tagline ? (
            <Text variant="title" tone="secondary">
              “{m.tagline}”
            </Text>
          ) : null}

          {m.overview ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                Story
              </Text>
              <Text variant="body" tone="secondary">
                {m.overview}
              </Text>
            </View>
          ) : null}

          {m.trailer_url ? (
            <Button title="Watch the trailer" variant="secondary" onPress={() => Linking.openURL(m.trailer_url!)} />
          ) : null}

          {m.streaming.length ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                Streaming on
              </Text>
              <View style={styles.tags}>
                {m.streaming.map((s) => (
                  <Tag key={s} label={s} />
                ))}
              </View>
            </View>
          ) : null}
        </View>

        {m.cast.length ? (
          <View style={styles.cast}>
            <Text variant="overline" tone="tertiary" style={styles.padded}>
              Cast
            </Text>
            <Rail>
              {m.cast.map((c) => (
                <View key={c.name + c.character} style={styles.person}>
                  <Avatar size={64} uri={c.photo} initial={c.name} accessibilityLabel={c.name} />
                  <Text variant="caption" numberOfLines={1} align="center">
                    {c.name}
                  </Text>
                  <Text variant="caption" tone="tertiary" numberOfLines={1} align="center">
                    {c.character}
                  </Text>
                </View>
              ))}
            </Rail>
          </View>
        ) : null}
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <Divider />
        <View style={styles.footerInner}>
          {upcoming ? (
            <Text variant="secondary" tone="secondary" style={styles.flex}>
              Bookings open closer to release
            </Text>
          ) : (
            <>
              <Text variant="caption" tone="tertiary" style={styles.flex}>
                Showtimes and seats on BookMyShow
              </Text>
              <Button title="Book tickets" onPress={() => Linking.openURL(m.tickets_url)} style={styles.flex} />
            </>
          )}
        </View>
      </SafeAreaView>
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
    gap: space.xs,
  },
  scroll: {
    paddingBottom: space.huge * 2,
  },
  loadingBody: {
    padding: screenPadding,
    gap: space.md,
  },
  body: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xl,
    gap: space.xl,
  },
  head: {
    flexDirection: 'row',
    gap: space.lg,
    alignItems: 'flex-start',
  },
  poster: {
    width: 96,
    height: 144,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  section: {
    gap: space.md,
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  cast: {
    marginTop: space.xxl,
  },
  padded: {
    paddingHorizontal: screenPadding,
    marginBottom: space.md,
  },
  person: {
    width: 84,
    alignItems: 'center',
    gap: 2,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.glass,
    borderTopWidth: 1,
    borderTopColor: color.glassLine,
  },
  footerInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
}));
