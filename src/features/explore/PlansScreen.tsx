import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, Header, Icon, SkeletonPersonRow, StateView, Text, color, radius, screenPadding, space, themedStyles } from '@/ui';
import { dayLabel, price, timeLabel } from './format';
import { useMyBookings } from './api';

/** Everything you've booked, reserved, RSVP'd or requested. */
export function PlansScreen() {
  const router = useRouter();
  const plans = useMyBookings();

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <View style={styles.padded}>
        <Header back overline="Your plans" title="Coming up" />
      </View>
      {plans.isPending ? (
        <View style={styles.padded}>
          <SkeletonPersonRow />
          <SkeletonPersonRow />
        </View>
      ) : (
        <FlashList
          data={plans.data ?? []}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <Divider inset={88} />}
          ListEmptyComponent={
            <StateView
              icon="calendar"
              title="Nothing booked yet."
              body="Clubs, concerts, tables and courts you book show up here with your pass."
              actionLabel="Explore tonight"
              onAction={() => router.push('/explore')}
            />
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                item.club_booking
                  ? router.push({ pathname: '/club/pass/[id]', params: { id: item.club_booking } })
                  : router.push({ pathname: '/plans/[id]', params: { id: item.id } })
              }
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}, ${dayLabel(item.when)}`}
            >
              <Image source={{ uri: item.image }} style={styles.thumb} contentFit="cover" />
              <View style={styles.flex}>
                <Text variant="overline" tone="tertiary">
                  {dayLabel(item.when)} · {timeLabel(item.when)}
                </Text>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {item.title}
                </Text>
                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                  {item.status === 'requested' ? 'Awaiting confirmation' : item.subtitle}
                  {item.total ? `  ·  ${price(item.total)}` : ''}
                </Text>
              </View>
              <Icon name="chevron" size={14} color={color.text.tertiary} />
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
    gap: 2,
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
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.lg,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
}));
