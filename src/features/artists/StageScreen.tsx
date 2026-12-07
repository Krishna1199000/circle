import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Button, Header, Icon, LoadingView, Screen, StateView, Text, color, font, hairline, radius, space, toast, type IconName, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { price } from '@/features/explore/format';
import { useArtists, useRespondBooking, useStage } from './api';
import type { ArtistBooking } from '@/types/artists';

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

function Perk({ icon, title, body }: { icon: IconName; title: string; body: string }) {
  return (
    <View style={styles.perk}>
      <View style={styles.perkIcon}>
        <Icon name={icon} size={20} />
      </View>
      <View style={styles.flex}>
        <Text variant="bodyMedium">{title}</Text>
        <Text variant="caption" tone="secondary">
          {body}
        </Text>
      </View>
    </View>
  );
}

function RequestCard({ b, onAnswer, busy }: { b: ArtistBooking; onAnswer?: (accept: boolean) => void; busy?: boolean }) {
  return (
    <View style={styles.request}>
      <View style={styles.requestTop}>
        <View style={styles.dateBox}>
          <Text style={styles.dateDay}>{new Date(b.date).getDate()}</Text>
          <Text variant="caption" tone="secondary">
            {new Date(b.date).toLocaleDateString('en-IN', { month: 'short' })}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="bodyMedium">{b.event_type}</Text>
          <Text variant="caption" tone="tertiary">
            {when(b.date)} · {b.place} · {b.guests} guests
          </Text>
          <Text variant="caption" tone="secondary">
            {b.package.name} · {price(b.package.price)} · from {b.client.name}
          </Text>
        </View>
      </View>
      {b.notes ? (
        <Text variant="secondary" tone="secondary" style={styles.notes}>
          “{b.notes}”
        </Text>
      ) : null}
      {onAnswer ? (
        <View style={styles.actions}>
          <Button title="Decline" variant="secondary" size="md" onPress={() => onAnswer(false)} disabled={busy} style={styles.flex} />
          <Button title="Accept" variant="brand" size="md" onPress={() => onAnswer(true)} disabled={busy} style={styles.flex} />
        </View>
      ) : null}
    </View>
  );
}

/** Circle Stage for artists: an invitation to join, or your dashboard once you're on it. */
export function StageScreen() {
  const router = useRouter();
  const stage = useStage();
  const respond = useRespondBooking();
  const artists = useArtists();
  const heroPhoto = artists.data?.[0]?.photos[0];

  if (stage.isPending) return <LoadingView />;
  if (stage.isError || !stage.data) {
    return (
      <Screen>
        <StateView title="Couldn't load Circle Stage." actionLabel="Try again" onAction={() => stage.refetch()} />
      </Screen>
    );
  }

  const d = stage.data;

  if (!d.artist) {
    return (
      <Screen scroll footer={<Button title="Create your artist profile" variant="brand" onPress={() => router.push('/stage/edit')} />}>
        <Header back overline="For artists" title="Circle Stage" />
        <Animated.View entering={FadeIn.duration(400)} style={styles.hero}>
          {heroPhoto ? <Image source={{ uri: heroPhoto }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} /> : null}
          <LinearGradient colors={color.photoFade} locations={[0.2, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.heroText}>
            <Text variant="display">Get booked.</Text>
            <Text variant="secondaryMedium" tone="secondary">
              DJs, singers, bands, comedians, photographers, bartenders: the people throwing parties near you are already on Circle.
            </Text>
          </View>
        </Animated.View>
        <View style={styles.perks}>
          <Perk icon="percent" title="Set your own prices" body="Packages your way: a warm-up set, a full night, a wedding." />
          <Perk icon="bell" title="Requests from people nearby" body="House parties, club nights, birthdays and celebrations in your city." />
          <Perk icon="check" title="You choose what you accept" body="See the date, place and crowd size before you say yes." />
          <Perk icon="verified" title="Get verified" body="A verified seal once we’ve checked your work. Verified artists rank higher." />
        </View>
      </Screen>
    );
  }

  const a = d.artist;
  const answer = (b: ArtistBooking, accept: boolean) =>
    respond.mutate(
      { booking_id: b.id, accept },
      {
        onSuccess: () => {
          haptics.success();
          toast(accept ? `Booked: ${b.event_type} on ${when(b.date)}.` : 'Declined. They won’t be told why.');
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );

  return (
    <Screen scroll>
      <Header back overline="Circle Stage" title="Your Stage" />

      <Animated.View entering={FadeIn.duration(350)} style={styles.card}>
        <Image source={{ uri: a.photos[0] }} style={StyleSheet.absoluteFill} contentFit="cover" />
        <LinearGradient colors={color.photoFade} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.status}>
          <View style={[styles.dot, { backgroundColor: a.verified ? color.state.live : color.text.secondary }]} />
          <Text variant="caption">{a.verified ? 'Live · Verified' : 'Live · Verification pending'}</Text>
        </View>
        <View style={styles.cardText}>
          <Text variant="h1">{a.stage_name}</Text>
          <Text variant="caption" tone="secondary">
            {a.kind} · {a.city} · from {price(a.price_from)}
          </Text>
        </View>
      </Animated.View>

      <View style={styles.stats}>
        {[
          { n: String(d.profile_views_week), l: 'Views this week' },
          { n: String(d.requests.length), l: 'New requests' },
          { n: price(d.earnings_month), l: 'Booked this month' },
        ].map((s) => (
          <View key={s.l} style={styles.stat}>
            <Text variant="h2">{s.n}</Text>
            <Text variant="caption" tone="tertiary">
              {s.l}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.buttons}>
        <Button title="View your page" variant="secondary" size="md" onPress={() => router.push({ pathname: '/artists/[id]', params: { id: a.id } })} style={styles.flex} />
        <Button title="Edit profile" variant="secondary" size="md" onPress={() => router.push('/stage/edit')} style={styles.flex} />
      </View>

      <Text variant="h2" style={styles.section}>
        Requests
      </Text>
      {d.requests.length === 0 ? (
        <Text variant="secondary" tone="tertiary">
          No requests yet. You’ll get a notification when someone wants to book you.
        </Text>
      ) : (
        d.requests.map((b, i) => (
          <Animated.View key={b.id} entering={FadeInDown.delay(i * 60).duration(300)}>
            <RequestCard b={b} onAnswer={(accept) => answer(b, accept)} busy={respond.isPending} />
          </Animated.View>
        ))
      )}

      {d.upcoming.length ? (
        <>
          <Text variant="h2" style={styles.section}>
            Upcoming gigs
          </Text>
          {d.upcoming.map((b) => (
            <RequestCard key={b.id} b={b} />
          ))}
        </>
      ) : null}
      <View style={styles.bottom} />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  hero: {
    height: 300,
    marginTop: -space.md,
    borderRadius: radius.xl,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  heroText: {
    padding: space.lg,
    gap: space.xs,
  },
  perks: {
    marginTop: space.xl,
    gap: space.lg,
    paddingBottom: space.xl,
  },
  perk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  perkIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
  },
  card: {
    height: 220,
    marginTop: -space.md,
    borderRadius: radius.xl,
    overflow: 'hidden',
    justifyContent: 'space-between',
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  status: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    margin: space.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.fill.onPhoto,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  cardText: {
    padding: space.lg,
    gap: 2,
  },
  stats: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.lg,
  },
  stat: {
    flex: 1,
    padding: space.md,
    gap: 2,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  buttons: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.lg,
  },
  section: {
    marginTop: space.xxl,
    marginBottom: space.md,
  },
  request: {
    padding: space.lg,
    gap: space.md,
    marginBottom: space.md,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
  },
  requestTop: {
    flexDirection: 'row',
    gap: space.md,
  },
  dateBox: {
    width: 52,
    paddingVertical: space.xs,
    alignItems: 'center',
    borderRadius: radius.sm,
    backgroundColor: color.bg.elevated,
  },
  dateDay: {
    fontFamily: font.displayBold,
    fontSize: 22,
    lineHeight: 26,
    color: color.text.primary,
  },
  notes: {
    fontStyle: 'italic',
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  bottom: {
    height: space.huge,
  },
}));
