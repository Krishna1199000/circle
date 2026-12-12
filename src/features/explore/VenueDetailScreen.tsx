import React, { useState } from 'react';
import { Linking, Pressable, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { Button, Divider, Icon, IconButton, type IconName, Screen, Skeleton, StateView, Text, color, hairline, radius, screenPadding, space, themedStyles } from '@/ui';
import { ShareSheet } from '@/features/share/ShareSheet';
import { useCurrentVenue } from '@/features/nearby/api';
import { useBookableClubs, useVenueExtras } from '@/features/clubs/api';
import { useTaggedVlogs } from '@/features/vlogs/api';
import { usePlusOneBoard } from '@/features/plusone/api';
import { EntryPricesCard, PlusOneCard } from '@/features/plusone/components';
import { VlogCard } from '@/features/vlogs/VlogCard';
import { BookingSheet } from './BookingSheet';
import { DetailHero } from './DetailHero';
import { Bars, CrowdLine, Donut, Faces, PlacePlaceholder, Rail, VerdictBlock } from './components';
import { distance } from './format';
import { useVenue } from './api';
import { MenuDropdown, ReviewsDropdown, WhatsOn } from './VenueExtras';
import type { BookingKind, Venue } from '@/types/explore';

const CTA: Record<Venue['kind'], { kind: BookingKind; guests: string; max: number; sheet: string }> = {
  club: { kind: 'club', guests: 'Guests', max: 12, sheet: 'Plan your night' },
  restaurant: { kind: 'dining', guests: 'Guests', max: 12, sheet: 'Plan a meal' },
  outdoor: { kind: 'outdoor', guests: 'Players', max: 12, sheet: 'Plan a game' },
  celebration: { kind: 'celebration', guests: 'Guests', max: 30, sheet: 'Plan your celebration' },
};

export function VenueDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const venue = useVenue(id);
  const current = useCurrentVenue();
  const bookable = useBookableClubs();
  const plusOnes = usePlusOneBoard();
  const vlogs = useTaggedVlogs('venue', id);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [allHours, setAllHours] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // A solid bar with the name fades in once the photos scroll away, so nothing runs under the clock
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const heroH = Math.round(width * 1.05);
  const topBar = useAnimatedStyle(() => ({ opacity: interpolate(y.value, [heroH - 160, heroH - 80], [0, 1], Extrapolation.CLAMP) }));
  const extras = useVenueExtras(venue.data?.venue_id ?? (venue.data && !venue.data.place_id ? venue.data.id : null), venue.data?.place_id);

  if (venue.isPending) {
    return (
      <View style={styles.root}>
        <Skeleton width="100%" height={400} corner={0} />
        <View style={styles.loadingBody}>
          <Skeleton width="60%" height={28} />
          <Skeleton width="40%" height={14} />
          <Skeleton width="100%" height={120} />
        </View>
      </View>
    );
  }

  if (venue.isError || !venue.data) {
    return (
      <Screen>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <StateView title="This place isn't available." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }

  const v = venue.data;
  const cta = CTA[v.kind];
  // Check-ins and "who's here" run on our venues row; live places get one when first listed
  const venueRow = v.venue_id ?? (v.place_id ? null : v.id);
  const youreHere = !!venueRow && current.data?.venue_id === venueRow;
  // The club sells entry and tables on Circle
  const takesBookings = !!venueRow && (bookable.data ?? []).includes(venueRow);
  type Action = { icon: IconName; label: string; url: string };
  const actions: Action[] = [];
  if (v.maps_url) actions.push({ icon: 'map', label: 'Directions', url: v.maps_url });
  if (v.phone) actions.push({ icon: 'device', label: 'Call', url: `tel:${v.phone.replace(/\s/g, '')}` });
  if (v.booking_url) actions.push({ icon: 'calendar', label: 'Reserve', url: v.booking_url });
  else if (v.website) actions.push({ icon: 'globe', label: 'Website', url: v.website });
  const menu = extras.data?.menu ?? [];

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        bounces={false}
        overScrollMode="never"
        style={styles.scrollView}
      >
        <DetailHero images={[v.image, ...v.gallery]} onShare={() => setShareOpen(true)} placeholder={<PlacePlaceholder kind={v.kind} size={56} />}>
          <Text variant="overline" tone="secondary">
            {v.tags.slice(0, 3).join('  ·  ')}
          </Text>
          <Text variant="display">{v.name}</Text>
          <Text variant="secondary" tone="secondary">
            {[v.area, distance(v.distance_km)].filter(Boolean).join('  ·  ')}
          </Text>
        </DetailHero>

        <View style={styles.body}>
          {/* Quick facts */}
          <View style={styles.facts}>
            {v.rating > 0 ? (
              <Fact icon="star" label={v.rating.toFixed(1)} caption={v.rating_count ? `${v.rating_count.toLocaleString('en-IN')} reviews` : 'Rating'} />
            ) : null}
            {v.hours ? <Fact icon="clock" label={v.open_now ? 'Open now' : 'Closed'} caption={v.hours} live={v.open_now} /> : null}
            {v.price_label ? <Fact icon="ticket" label={v.price_label} caption={v.kind === 'outdoor' ? (v.sport ?? 'Court') : 'Price'} /> : null}
          </View>

          {actions.length ? (
            <View style={styles.actions}>
              {actions.map((a) => (
                <Pressable key={a.label} onPress={() => Linking.openURL(a.url)} style={styles.action} accessibilityRole="link" accessibilityLabel={a.label}>
                  <Icon name={a.icon} size={20} color={color.text.primary} />
                  <Text variant="caption">{a.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View>
            <MenuDropdown
              menu={menu}
              loved={v.loved ?? []}
              kind={v.kind}
              menuUrl={v.menu_url}
              mapsUrl={v.maps_url}
              photos={v.menu_photos}
              placeId={v.place_id}
              venueId={extras.data?.venue_id ?? venueRow}
            />
            <ReviewsDropdown reviews={v.reviews ?? []} rating={v.rating} count={v.rating_count} mapsUrl={v.maps_url} />
          </View>

          {v.discount ? (
            <View style={styles.discount}>
              <Icon name="percent" size={18} />
              <View style={styles.flex}>
                <Text variant="bodyMedium">{v.discount}</Text>
                <Text variant="caption" tone="tertiary">
                  Applied automatically when you book through Circle.
                </Text>
              </View>
            </View>
          ) : null}

          {v.entry ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                At the door
              </Text>
              <EntryPricesCard entry={v.entry} />
              <View style={styles.plusOne}>
                <View style={styles.flex}>
                  <Text variant="bodyMedium">Going solo?</Text>
                  <Text variant="caption" tone="secondary">
                    Find a +1 heading here and walk in as a couple.
                  </Text>
                </View>
                <Button title="Find a +1" variant="secondary" size="md" onPress={() => router.push({ pathname: '/plusone/new', params: { venue: v.id } })} />
              </View>
              {(plusOnes.data?.open ?? [])
                .filter((r) => r.venue.id === v.id)
                .slice(0, 3)
                .map((r) => (
                  <PlusOneCard key={r.id} req={r} onPress={() => router.push({ pathname: '/plusone/[id]', params: { id: r.id } })} />
                ))}
            </View>
          ) : null}

          {youreHere ? (
            <Pressable
              onPress={() => venueRow && router.push({ pathname: '/venue/[id]', params: { id: venueRow } })}
              style={styles.hereNow}
              accessibilityRole="button"
            >
              <View style={styles.liveDot} />
              <Text variant="secondaryMedium" style={styles.flex}>
                You're here. See who else is.
              </Text>
              <Icon name="chevron" size={16} color={color.text.tertiary} />
            </Pressable>
          ) : null}

          {v.tonight ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                Tonight
              </Text>
              <Text variant="h2">{v.tonight.title}</Text>
              <Text variant="secondary" tone="secondary">
                {v.tonight.artist}  ·  {v.tonight.genre}  ·  from {v.tonight.starts}
              </Text>
            </View>
          ) : null}

          <WhatsOn
            extras={extras.data}
            gigs={v.upcoming ?? []}
            club={v.kind === 'club'}
            onNight={(night) => router.push({ pathname: '/club/night/[id]', params: { id: night } })}
            onGig={(gig) => router.push({ pathname: '/explore/event/[id]', params: { id: gig } })}
          />

          {extras.data?.can_edit && extras.data.venue_id ? (
            <Pressable
              onPress={() => router.push({ pathname: '/club-admin/menu', params: { venue: extras.data!.venue_id!, name: v.name } })}
              style={styles.checkin}
              accessibilityRole="button"
            >
              <Icon name="edit" size={20} />
              <Text variant="bodyMedium" style={styles.flex}>
                {menu.length ? 'Edit your menu' : 'Add your menu'}
              </Text>
              <Icon name="chevron" size={16} color={color.text.tertiary} />
            </Pressable>
          ) : null}

          {v.verdict ? <VerdictBlock verdict={v.verdict} /> : null}

          {v.crowd ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                Who’s going
              </Text>
              <CrowdLine crowd={v.crowd} />
              <View style={styles.crowdRow}>
                <Donut value={v.crowd.women_pct / 100} label={`${v.crowd.women_pct}%`} caption="Women" />
                <View style={styles.flex}>
                  <Bars items={v.crowd.age_bands.map((b) => ({ label: b.label, value: b.pct / 100 }))} />
                </View>
              </View>
              {v.crowd.circle_going > 0 ? (
                <View style={styles.circleGoing}>
                  <Faces faces={v.crowd.faces.filter((f) => f.photo)} size={32} />
                  <Text variant="caption" tone="secondary" style={styles.flex}>
                    {v.crowd.faces
                      .filter((f) => f.photo)
                      .map((f) => f.name)
                      .join(', ')}{' '}
                    from your Circle
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {v.vibe.length > 0 ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                The vibe
              </Text>
              <Bars items={v.vibe} />
            </View>
          ) : null}

          {v.about ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                About
              </Text>
              <Text variant="body" tone="secondary">
                {v.about}
              </Text>
              {v.address ? (
                <Text variant="secondary" tone="tertiary">
                  {v.address}
                </Text>
              ) : null}
            </View>
          ) : v.address ? (
            <View style={styles.section}>
              <Text variant="overline" tone="tertiary">
                Address
              </Text>
              <Text variant="body" tone="secondary">
                {v.address}
              </Text>
            </View>
          ) : null}

          {v.week_hours?.length ? (
            <View style={styles.section}>
              <Pressable onPress={() => setAllHours((x) => !x)} style={styles.hoursHead} accessibilityRole="button" accessibilityState={{ expanded: allHours }}>
                <Text variant="overline" tone="tertiary" style={styles.flex}>
                  Hours
                </Text>
                <Text variant="caption" tone="secondary">
                  {allHours ? 'Less' : 'Whole week'}
                </Text>
              </Pressable>
              {(allHours ? v.week_hours : v.week_hours.slice((new Date().getDay() + 6) % 7, ((new Date().getDay() + 6) % 7) + 1)).map((line) => (
                <Text key={line} variant="secondary" tone="secondary">
                  {line}
                </Text>
              ))}
            </View>
          ) : null}

          {/* Verified check-in → badge + automatic highlight */}
          {venueRow ? (
            <Pressable
              onPress={() => router.push({ pathname: '/checkin', params: { venue: venueRow } })}
              style={styles.checkin}
              accessibilityRole="button"
            >
              <Icon name="verified" size={22} />
              <View style={styles.flex}>
                <Text variant="bodyMedium">At {v.name}? Check in</Text>
                <Text variant="caption" tone="tertiary">
                  Verified by your location at the venue. Earns a badge and adds to your highlights.
                </Text>
              </View>
              <Icon name="chevron" size={16} color={color.text.tertiary} />
            </Pressable>
          ) : null}
        </View>

        {vlogs.length > 0 ? (
          <View style={styles.vlogs}>
            <Text variant="overline" tone="tertiary" style={styles.padded}>
              Vlogs from here
            </Text>
            <Rail>
              {vlogs.map((vl) => (
                <VlogCard key={vl.id} vlog={vl} compactCard onPress={() => router.push({ pathname: '/vlogs/watch/[id]', params: { id: vl.id } })} />
              ))}
            </Rail>
          </View>
        ) : null}
      </Animated.ScrollView>

      <Animated.View style={[styles.topBar, { paddingTop: insets.top }, topBar]} pointerEvents="box-none">
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <Text variant="title" numberOfLines={1} style={styles.flex}>
          {v.name}
        </Text>
      </Animated.View>

      <SafeAreaView edges={['bottom']} style={styles.footer}>
        <Divider />
        <View style={styles.footerInner}>
          {takesBookings ? (
            <Button title="Book entry or a table" onPress={() => router.push({ pathname: '/club/[id]', params: { id: venueRow! } })} />
          ) : v.reservable ? (
            <Text variant="caption" tone="tertiary">
              Takes reservations. Call or book on their site, then save it here.
            </Text>
          ) : null}
          <Button title="Add to my plans" variant={takesBookings ? 'ghost' : 'primary'} onPress={() => setBookingOpen(true)} />
        </View>
      </SafeAreaView>

      <BookingSheet
        visible={bookingOpen}
        onClose={() => setBookingOpen(false)}
        kind={cta.kind}
        refId={v.place_id ?? v.id}
        title={cta.sheet}
        planTitle={v.name}
        subtitle={[v.area, v.city].filter(Boolean).join(', ')}
        image={v.image}
        packages={v.packages}
        slots={v.slots}
        discountPct={v.discount_pct}
        guestsLabel={cta.guests}
        maxGuests={cta.max}
      />
      <ShareSheet payload={`venue:${v.id}`} visible={shareOpen} onClose={() => setShareOpen(false)} title="Ask someone to come" />
    </View>
  );
}

function Fact({ icon, label, caption, live }: { icon: 'star' | 'clock' | 'ticket'; label: string; caption: string; live?: boolean }) {
  return (
    <View style={styles.fact}>
      <View style={styles.factTop}>
        {live ? <View style={styles.liveDot} /> : <Icon name={icon} size={14} color={color.text.secondary} />}
        <Text variant="secondaryMedium" numberOfLines={1}>
          {label}
        </Text>
      </View>
      <Text variant="caption" tone="tertiary" numberOfLines={1}>
        {caption}
      </Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  plusOne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  root: {
    flex: 1,
    backgroundColor: color.bg.base,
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
  scrollView: {
    backgroundColor: color.bg.base,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingBottom: space.xs,
    backgroundColor: color.bg.base,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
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
  facts: {
    flexDirection: 'row',
    gap: space.md,
  },
  fact: {
    flex: 1,
    gap: space.xs,
  },
  factTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  discount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  hereNow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.state.live,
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
  circleGoing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  checkin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
    borderTopWidth: hairline,
    borderBottomWidth: hairline,
    borderColor: color.line.subtle,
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
  actions: {
    flexDirection: 'row',
    gap: space.md,
  },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  hoursHead: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  review: {
    gap: space.sm,
  },
  reviewHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.sm,
  },
  footerInner: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
}));
