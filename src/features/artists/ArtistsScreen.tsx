import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Chip, Header, Icon, Screen, Skeleton, StateView, Text, color, hairline, radius, space, themedStyles } from '@/ui';
import { ArtistCard } from './components';
import { useArtists } from './api';
import { ARTIST_KINDS } from '@/types/artists';

/** Book an artist: DJs, singers, bands, comedians, photographers, bartenders. */
export function ArtistsScreen() {
  const router = useRouter();
  const [kind, setKind] = useState('All');
  const artists = useArtists(kind);

  return (
    <Screen scroll padded={false}>
      <View style={styles.pad}>
        <Header back overline="Circle Stage" title="Book an artist" />
        <Text variant="secondary" tone="secondary" style={styles.lead}>
          DJs, singers, bands, comedians and photographers in your city. See their work, pick a package, send a request.
        </Text>
      </View>

      <View style={styles.pills}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
          {['All', ...ARTIST_KINDS].map((k) => (
            <Chip key={k} size="sm" label={k === 'All' ? 'All' : `${k}s`} selected={kind === k} onPress={() => setKind(k)} />
          ))}
        </ScrollView>
      </View>

      <View style={styles.pad}>
        {artists.isPending ? (
          <View style={styles.list}>
            <Skeleton width="100%" height={260} corner={radius.lg} />
            <Skeleton width="100%" height={260} corner={radius.lg} />
          </View>
        ) : artists.isError ? (
          <StateView title="Couldn't load artists." actionLabel="Try again" onAction={() => artists.refetch()} />
        ) : artists.data?.length ? (
          <View style={[styles.list, artists.isPlaceholderData && styles.dim]}>
            {artists.data.map((a, i) => (
              <Animated.View key={a.id} entering={FadeInDown.delay(Math.min(i, 6) * 50).duration(300)}>
                <ArtistCard artist={a} onPress={() => router.push({ pathname: '/artists/[id]', params: { id: a.id } })} />
              </Animated.View>
            ))}
          </View>
        ) : (
          <StateView icon="stage" title="No one here yet." body="Know someone great? Tell them about Circle Stage." />
        )}

        <Pressable onPress={() => router.push('/stage')} style={styles.join} accessibilityRole="button" accessibilityLabel="Join Circle Stage as an artist">
          <View style={styles.joinIcon}>
            <Icon name="stage" size={22} color={color.accent.on} />
          </View>
          <View style={styles.flex}>
            <Text variant="title">Are you an artist?</Text>
            <Text variant="caption" tone="secondary">
              Make a Stage profile, set your prices and get booked by people nearby.
            </Text>
          </View>
          <Icon name="chevron" size={16} color={color.text.tertiary} />
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  pillRow: {
    gap: space.sm,
    paddingHorizontal: space.xl,
  },
  flex: {
    flex: 1,
  },
  pad: {
    paddingHorizontal: space.xl,
  },
  lead: {
    marginTop: -space.md,
  },
  pills: {
    marginTop: space.lg,
  },
  list: {
    marginTop: space.xl,
    gap: space.xl,
  },
  dim: {
    opacity: 0.5,
  },
  join: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.xxl,
    marginBottom: space.xl,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
  },
  joinIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
}));
