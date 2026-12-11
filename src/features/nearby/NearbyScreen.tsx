import React, { useState } from 'react';
import { Linking, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import {
  Chip,
  Divider,
  Icon,
  Sheet,
  SkeletonPersonRow,
  StateView,
  Text,
  color,
  hairline,
  radius,
  screenPadding,
  space,
  themedStyles,
} from '@/ui';
import { useTabBarInset } from '@/features/navigation/TabBar';
import { useOwnProfile } from '@/features/auth/session';
import { useLocationPermission } from '@/features/location/store';
import { BANNER_HEIGHT, HereBanner, VenueBanner } from '@/features/venues/VenueBanner';
import { PersonRow } from './PersonRow';
import { RADIUS_OPTIONS, formatRadius, useCurrentVenue, useNearby, useRadius, useVenueSuggestion } from './api';

export function NearbyScreen() {
  const tabInset = useTabBarInset();
  const router = useRouter();
  const profile = useOwnProfile();
  const { permission, canAskAgain, request } = useLocationPermission();
  const { radius, setRadius } = useRadius();
  const [radiusOpen, setRadiusOpen] = useState(false);
  const granted = permission === 'granted';
  const nearby = useNearby(granted);
  const venue = useCurrentVenue(granted);
  const suggestion = useVenueSuggestion(granted && venue.isSuccess && !venue.data);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([nearby.refetch(), venue.refetch()]);
    setRefreshing(false);
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <View>
          <Text variant="overline" tone="tertiary">
            Nearby
          </Text>
          <Text variant="h1" style={styles.title} accessibilityRole="header">
            Around you
          </Text>
        </View>
        {granted ? (
          <Pressable
            onPress={() => setRadiusOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={`Search radius ${formatRadius(radius)}. Change`}
            style={styles.radius}
          >
            <Text variant="caption" tone="secondary">
              {formatRadius(radius)}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {profile.data?.ghost_mode ? (
        <View style={styles.ghost}>
          <Icon name="ghost" size={16} color={color.text.secondary} />
          <Text variant="caption" tone="secondary">
            Ghost mode is on. No one can see you here.
          </Text>
        </View>
      ) : null}
    </View>
  );

  // The venue banner arrives after the list, so it floats above the tab bar and pushes nothing
  const banner = granted ? venue.data ?? suggestion.data ?? null : null;

  const body = () => {
    if (permission === 'unknown') return <Loading />;
    if (!granted) {
      return (
        <StateView
          icon="pin"
          title="Turn on location to see who's around."
          body="We only ever show how far away people are, never where. The same goes for you."
          actionLabel={canAskAgain ? 'Allow location' : 'Open settings'}
          actionVariant="primary"
          onAction={() => (canAskAgain ? request() : Linking.openSettings())}
        />
      );
    }
    if (nearby.isPending) return <Loading />;
    if (nearby.isError) {
      return (
        <StateView
          icon="nearby"
          title="Couldn't load who's nearby."
          body="Check your connection and try again."
          actionLabel="Try again"
          onAction={() => nearby.refetch()}
        />
      );
    }
    return null;
  };

  const state = body();
  const people = nearby.data ?? [];
  const nextRadius = RADIUS_OPTIONS.find((r) => r > radius);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style={color.statusBar} />
      {state ? (
        <View style={styles.padded}>
          {header}
          {state}
        </View>
      ) : (
        <FlashList
          data={people}
          keyExtractor={(p) => p.user_id}
          ListHeaderComponent={header}
          contentContainerStyle={{ ...styles.list, paddingBottom: tabInset + (banner ? BANNER_HEIGHT + space.md : 0) }}
          ItemSeparatorComponent={() => <Divider inset={72} />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.text.secondary} colors={[color.text.secondary]} progressBackgroundColor={color.bg.elevated} />}
          ListEmptyComponent={
            <StateView
              icon="nearby"
              title="Quiet around here right now."
              body="People appear as they open Circle nearby. Check back tonight, or look a little further."
              actionLabel={nextRadius ? `Widen to ${formatRadius(nextRadius)}` : undefined}
              onAction={nextRadius ? () => setRadius(nextRadius) : undefined}
            />
          }
          renderItem={({ item }) => (
            <PersonRow
              name={item.initial}
              isInitial
              age={item.age}
              badges={item.badges}
              compatibility={item.compatibility}
              meta={item.distance_band}
              live={item.active_now}
              requestState={item.request_state}
              photo={item.photo_path}
              onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })}
            />
          )}
        />
      )}

      {banner ? (
        <View style={[styles.floating, { bottom: tabInset - space.sm }]} pointerEvents="box-none">
          {venue.data ? <VenueBanner venue={venue.data} floating /> : <HereBanner venue={banner} floating />}
        </View>
      ) : null}

      <Sheet visible={radiusOpen} onClose={() => setRadiusOpen(false)} title="How far should we look?">
        <View style={styles.radiusOptions}>
          {RADIUS_OPTIONS.map((r) => (
            <Chip
              key={r}
              label={formatRadius(r)}
              selected={r === radius}
              onPress={() => {
                setRadius(r);
                setRadiusOpen(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

function Loading() {
  return (
    <View>
      {Array.from({ length: 6 }, (_, i) => (
        <SkeletonPersonRow key={i} />
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  padded: {
    flex: 1,
    paddingHorizontal: screenPadding,
  },
  floating: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
  },
  list: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.xxxl,
  },
  header: {
    paddingTop: space.lg,
    paddingBottom: space.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: space.xl,
  },
  title: {
    marginTop: space.sm,
  },
  radius: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  ghost: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginBottom: space.lg,
  },
  radiusOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
}));
