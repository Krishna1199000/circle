import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, Header, SkeletonPersonRow, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { relativeTime } from '@/features/circle/time';
import { useAlerts, useMarkAlertsRead } from './api';

/** What you're missing: friends booking, shows selling out, live streams, invites. */
export function AlertsScreen() {
  const router = useRouter();
  const alerts = useAlerts();
  const markRead = useMarkAlertsRead();

  useEffect(() => {
    if (alerts.data?.some((a) => !a.read)) markRead.mutate();
    // mark once, after they've loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts.data?.length]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.padded}>
        <Header back overline="Alerts" title="Don’t miss out" />
      </View>
      {alerts.isPending ? (
        <View style={styles.padded}>
          <SkeletonPersonRow />
          <SkeletonPersonRow />
        </View>
      ) : (
        <FlashList
          data={alerts.data ?? []}
          keyExtractor={(a) => a.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <Divider inset={72} />}
          ListEmptyComponent={<StateView icon="bell" title="All quiet." body="We'll tell you when something worth going to comes up." />}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push(item.href as never)} style={styles.row} accessibilityRole="button">
              {item.image ? <Image source={{ uri: item.image }} style={styles.thumb} contentFit="cover" /> : <View style={styles.thumb} />}
              <View style={styles.flex}>
                <Text numberOfLines={2} variant="bodyMedium">{item.title}</Text>
                <Text variant="secondary" tone="secondary">
                  {item.body}
                </Text>
                <Text variant="caption" tone="tertiary">
                  {relativeTime(item.created_at)}
                </Text>
              </View>
              {!item.read ? <View style={styles.dot} /> : null}
            </Pressable>
          )}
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
    gap: space.xs,
  },
  padded: {
    paddingHorizontal: screenPadding,
  },
  list: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.huge,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.lg,
    paddingVertical: space.lg,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: space.sm,
    backgroundColor: color.accent.primary,
  },
}));
