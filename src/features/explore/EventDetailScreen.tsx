import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button, Divider, Icon, IconButton, Screen, Skeleton, StateView, Text, color, screenPadding, space, themedStyles } from '@/ui';
import { ShareSheet } from '@/features/share/ShareSheet';
import { useTaggedVlogs } from '@/features/vlogs/api';
import { VlogCard } from '@/features/vlogs/VlogCard';
import { BookingSheet } from './BookingSheet';
import { DetailHero } from './DetailHero';
import { Bars, CrowdLine, Donut, Rail, VerdictBlock } from './components';
import { compact, distance, fromPrice, price, whenLabel } from './format';
import { useEvent } from './api';

/** Concert / event page, BookMyShow-style, with the crowd and Circle's verdict. */
export function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const event = useEvent(id);
  const vlogs = useTaggedVlogs('event', id);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  if (event.isPending) {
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

  if (event.isError || !event.data) {
    return (
      <Screen>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <StateView title="This event isn't available." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const e = event.data;
  const where = [e.venue_name, e.area, e.city].filter(Boolean).join(', ');
  const ticketUrl = e.ticket_url;
  const getTickets = () => (ticketUrl ? Linking.openURL(ticketUrl) : setBookingOpen(true));

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <DetailHero images={[e.image]} onShare={() => setShareOpen(true)}>
          <Text variant="overline" tone="secondary">
            {e.genre}
            {e.selling_fast ? '  ·  Selling fast' : ''}
          </Text>
          <Text variant="display">{e.title}</Text>
        </DetailHero>

        <Animated.View entering={FadeIn.duration(400)} style={styles.body}>
          <View style={styles.rows}>
            <Row icon="calendar" text={whenLabel(e.starts_at)} />
            <Pressable
              disabled={!e.venue_id}
              onPress={() => e.venue_id && router.push({ pathname: '/explore/venue/[id]', params: { id: e.venue_id } })}
            >
              <Row icon="pin" text={where} caption={distance(e.distance_km) ?? (ticketUrl ? null : 'Another city')} chevron={!!e.venue_id} />
            </Pressable>
            <Row icon="ticket" text={fromPrice(e)} caption={ticketUrl ? "Booked on the organiser's ticketing site" : null} />
          </View>

          {e.verdict ? <VerdictBlock verdict={e.verdict} /> : null}

          {e.crowd.going > 0 ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                The crowd
              </Text>
              <CrowdLine crowd={e.crowd} />
              <View style={styles.crowdRow}>
                <Donut value={e.crowd.women_pct / 100} label={`${e.crowd.women_pct}%`} caption="Women" />
                <View style={styles.flex}>
                  <Text variant="h2">{compact(e.crowd.going)}</Text>
                  <Text variant="caption" tone="tertiary">
                    members booked
                  </Text>
                  <View style={styles.bars}>
                    <Bars items={e.crowd.age_bands.map((b) => ({ label: b.label, value: b.pct / 100 }))} />
                  </View>
                </View>
              </View>
            </View>
          ) : null}

          {e.about ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                About
              </Text>
              <Text variant="body" tone="secondary">
                {e.about}
              </Text>
            </View>
          ) : null}
        </Animated.View>

        {vlogs.length > 0 ? (
          <View style={styles.vlogs}>
            <Text variant="overline" tone="tertiary" style={styles.padded}>
              Vlogs from this show
            </Text>
            <Rail>
              {vlogs.map((vl) => (
                <VlogCard key={vl.id} vlog={vl} compactCard onPress={() => router.push({ pathname: '/vlogs/watch/[id]', params: { id: vl.id } })} />
              ))}
            </Rail>
          </View>
        ) : null}
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <Divider />
        <View style={styles.footerInner}>
          <View style={styles.flex}>
            {e.price_from ? (
              <Text variant="caption" tone="tertiary">
                From
              </Text>
            ) : null}
            <Text variant="h2">{e.price_from ? price(e.price_from, e.currency) : whenLabel(e.starts_at)}</Text>
          </View>
          {ticketUrl ? <Button title="Save" variant="secondary" onPress={() => setBookingOpen(true)} accessibilityLabel="Save to my plans" /> : null}
          <Button title={ticketUrl ? 'Get tickets' : 'Add to my plans'} onPress={getTickets} style={styles.flex} />
        </View>
      </SafeAreaView>

      <BookingSheet
        visible={bookingOpen}
        onClose={() => setBookingOpen(false)}
        kind="event"
        refId={e.id}
        title={e.title}
        subtitle={where}
        image={e.image}
        packages={e.tiers}
        fixedWhen={e.starts_at}
        guestsLabel="Going"
        maxGuests={8}
      />
      <ShareSheet payload={`event:${e.id}`} visible={shareOpen} onClose={() => setShareOpen(false)} title="Ask someone to come" />
    </View>
  );
}

function Row({ icon, text, caption, chevron }: { icon: 'calendar' | 'pin' | 'ticket'; text: string; caption?: string | null; chevron?: boolean }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={18} color={color.text.secondary} />
      <View style={styles.flex}>
        <Text variant="body">{text}</Text>
        {caption ? (
          <Text variant="caption" tone="tertiary">
            {caption}
          </Text>
        ) : null}
      </View>
      {chevron ? <Icon name="chevron" size={16} color={color.text.tertiary} /> : null}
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
  padded: {
    paddingHorizontal: screenPadding,
    marginBottom: space.md,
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
  rows: {
    gap: space.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  section: {
    gap: space.md,
  },
  crowdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xl,
    marginTop: space.sm,
  },
  bars: {
    marginTop: space.md,
  },
  vlogs: {
    marginTop: space.xxl,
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
