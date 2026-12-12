import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useRouter, type Href } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import {
  EasedGradient,
  Icon,
  IconButton,
  OnMedia,
  Skeleton,
  StateView,
  Tag,
  Tap,
  Text,
  color,
  font,
  radius,
  screenPadding,
  space,
  type IconName,
  themedStyles,
  enter,
} from '@/ui';
import { useTabBarInset } from '@/features/navigation/TabBar';
import { BellButton } from '@/features/notifications/BellButton';
import { useBadgeCounts } from '@/features/notifications/api';
import { useLocationPermission } from '@/features/location/store';
import { usePlusOneBoard } from '@/features/plusone/api';
import { PlusOneCard } from '@/features/plusone/components';
import { useCampus, useCircleEvents } from '@/features/social/api';
import { CircleEventCard } from '@/features/presents/components';
import { dayLabel, timeLabel } from './format';
import { ArtistCard, EventCard, MovieCard, PartyCard, Rail, SectionHeader, VenueCard } from './components';
import { useExploreHome, useMyBookings } from './api';
import type { ArtistBoard } from '@/types/explore';

// Real campus photos (Unsplash, assets/campus/CREDITS.txt): the box never sits there plain black
const CAMPUS_BG = require('../../../assets/campus/grads.jpg');
const CAMPUS_PRINTS = [require('../../../assets/campus/table.jpg'), require('../../../assets/campus/wall.jpg')];

type Tint = 'pink' | 'sky' | 'lilac' | 'orange' | 'mint';

const CATEGORIES: { label: string; icon: IconName; tint: Tint; href: Href }[] = [
  { label: 'Clubs', icon: 'music', tint: 'lilac', href: { pathname: '/explore/list/[category]', params: { category: 'clubs' } } },
  { label: 'Gigs', icon: 'stage', tint: 'pink', href: { pathname: '/explore/list/[category]', params: { category: 'concerts' } } },
  { label: 'Movies', icon: 'film', tint: 'sky', href: '/explore/movies' },
  { label: 'Charts', icon: 'chart', tint: 'orange', href: '/explore/charts' },
  { label: 'Food', icon: 'dining', tint: 'orange', href: { pathname: '/explore/list/[category]', params: { category: 'dining' } } },
  { label: 'Parties', icon: 'house', tint: 'pink', href: { pathname: '/explore/list/[category]', params: { category: 'parties' } } },
  { label: 'Games', icon: 'game', tint: 'sky', href: '/games' },
  { label: 'Play', icon: 'tennis', tint: 'mint', href: { pathname: '/explore/list/[category]', params: { category: 'outdoor' } } },
  { label: 'Plus One', icon: 'users', tint: 'lilac', href: '/plusone' },
  { label: 'Book artists', icon: 'stage', tint: 'orange', href: '/artists' },
  { label: 'Host', icon: 'host', tint: 'mint', href: '/host' },
  { label: 'Celebrate', icon: 'boat', tint: 'sky', href: { pathname: '/explore/list/[category]', params: { category: 'celebrations' } } },
];

function CategoryTile({ c, i }: { c: (typeof CATEGORIES)[number]; i: number }) {
  const router = useRouter();
  const s = color.sticker;
  return (
    <Animated.View>
      <Pressable onPress={() => router.push(c.href)} style={styles.cat} accessibilityRole="button" accessibilityLabel={c.label}>
        <View style={[styles.catIcon, { backgroundColor: s[`${c.tint}Soft`] }]}>
          <Icon name={c.icon} size={24} color={s[c.tint]} />
        </View>
        <Text variant="caption" numberOfLines={1}>
          {c.label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function CampusCard() {
  const router = useRouter();
  const campus = useCampus();
  const c = campus.data;
  const fest = c?.fests[0];
  return (
    <Tap onPress={() => router.push('/campus')} style={styles.campus} accessibilityRole="button" accessibilityLabel="Campus">
      {(() => {
        const uri = c?.me.campus?.image || fest?.image;
        return <Image source={uri ? { uri } : CAMPUS_BG} style={styles.fill} contentFit="cover" transition={300} />;
      })()}
      <EasedGradient colors={color.photoFade} locations={[0.15, 1]} style={styles.fill} />
      {/* Two prints pinned in the corner, like a dorm-room wall */}
      <View style={[styles.campusPrint, styles.campusPrintA]} pointerEvents="none">
        <Image source={CAMPUS_PRINTS[0]} style={styles.campusPrintImg} contentFit="cover" />
      </View>
      <View style={[styles.campusPrint, styles.campusPrintB]} pointerEvents="none">
        <Image source={CAMPUS_PRINTS[1]} style={styles.campusPrintImg} contentFit="cover" />
      </View>
      <View style={styles.campusSticker} pointerEvents="none">
        <Text style={styles.campusStickerText}>NO RANDOMS</Text>
      </View>
      <OnMedia>
        <View style={styles.campusBody}>
          <Tag label={c?.me.verified ? c.me.campus?.short ?? 'Campus' : 'New'} tint="media" icon="campus" />
          <Text style={styles.campusTitle}>{c?.me.verified ? `${c.me.campus?.short} on Circle` : 'Campus mode'}</Text>
          <Text variant="secondary" tone="secondary">
            {c?.me.verified
              ? `${c.groups.filter((g) => g.joined).length} groups · ${fest ? `${fest.name} in ${Math.max(0, Math.round((Date.parse(fest.starts_at) - Date.now()) / 86_400_000))} days` : 'fests soon'}`
              : 'your college crowd, class groups, fest squads. verify with your college email.'}
          </Text>
        </View>
      </OnMedia>
    </Tap>
  );
}

/** Explore: where to go. All live: events, charts, movies, places near you, and what people on Circle host. */
export function ExploreScreen() {
  const router = useRouter();
  const bottom = useTabBarInset();
  const home = useExploreHome();
  // Only a pull shows the spinner; background refreshes stay silent
  const [pulling, setPulling] = useState(false);
  const plans = useMyBookings();
  const plusOnes = usePlusOneBoard();
  const events = useCircleEvents();
  const counts = useBadgeCounts();
  const permission = useLocationPermission((s) => s.permission);

  const openEvent = (id: string) => router.push({ pathname: '/explore/event/[id]', params: { id } });
  const openVenue = (id: string) => router.push({ pathname: '/explore/venue/[id]', params: { id } });
  const openMovie = (id: string) => router.push({ pathname: '/explore/movie/[id]', params: { id } });
  const openArtist = (id: string, board: ArtistBoard = 'india') => router.push({ pathname: '/explore/artist/[id]', params: { id, chart: board } });
  const openCharts = (board: ArtistBoard) => router.push({ pathname: '/explore/charts', params: { chart: board } });
  const list = (category: string) => router.push({ pathname: '/explore/list/[category]', params: { category } });
  const data = home.data;
  const near = data?.clubs.some((v) => v.distance_km !== null) ? 'near you' : `in ${data?.city ?? 'your city'}`;
  const nothing =
    data &&
    !data.tonight.length && !data.concerts.length && !data.festivals.length && !data.artists.length && !data.global_artists.length &&
    !data.movies.now_playing.length && !data.clubs.length && !data.dining.length && !data.parties.length;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottom }}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={async () => {
              setPulling(true);
              await home.refetch().catch(() => undefined);
              setPulling(false);
            }}
            tintColor={color.text.secondary}
            colors={[color.text.secondary]}
          />
        }
      >
        <View style={styles.header}>
          <Text variant="display" style={styles.flex}>
            Discover
          </Text>
          <IconButton name="ticket" onPress={() => router.push('/plans')} accessibilityLabel="Your plans" />
          <BellButton count={counts.data?.alerts ?? 0} />
        </View>

        <Pressable onPress={() => router.push('/explore/search')} style={styles.search} accessibilityRole="search" accessibilityLabel="Search">
          <Icon name="search" size={18} color={color.text.tertiary} />
          <Text variant="secondary" tone="tertiary">
            clubs, gigs, movies, artists…
          </Text>
        </Pressable>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats}>
          {CATEGORIES.map((c, i) => (
            <CategoryTile key={c.label} c={c} i={i} />
          ))}
        </ScrollView>

        {events.data?.length ? (
          <View style={styles.block}>
            <SectionHeader title="Circle Presents" caption="nights we host. balanced lists, vibe-matched, badge included" />
            <Rail>
              {events.data.map((e) => (
                <CircleEventCard key={e.id} e={e} onPress={() => router.push({ pathname: '/presents/[id]', params: { id: e.id } })} />
              ))}
            </Rail>
          </View>
        ) : null}

        <View style={[styles.block, styles.pad]}>
          <CampusCard />
        </View>

        {home.isPending ? (
          <View style={[styles.pad, styles.block, styles.loading]}>
            <Skeleton height={220} corner={radius.lg} />
            <Skeleton height={160} corner={radius.lg} />
          </View>
        ) : home.isError || !data ? (
          <View style={styles.pad}>
            <StateView icon="explore" title="Couldn't load what's on." body="Check your connection and try again." actionLabel="Try again" onAction={() => home.refetch()} />
          </View>
        ) : (
          <Animated.View entering={enter.fade}>
            {plans.data?.length ? (
              <View style={styles.block}>
                <SectionHeader title="Your plans" action="All" onAction={() => router.push('/plans')} />
                <Rail>
                  {plans.data.slice(0, 6).map((b) => (
                    <Tap key={b.id} onPress={() => router.push({ pathname: '/plans/[id]', params: { id: b.id } })} style={styles.plan} accessibilityRole="button" accessibilityLabel={b.title}>
                      <View style={styles.planInner}>
                        <Image source={{ uri: b.image }} style={styles.planImg} contentFit="cover" />
                        <View style={styles.flex}>
                          <Text variant="secondaryMedium" numberOfLines={1}>
                            {b.title}
                          </Text>
                          <Text variant="caption" tone="tertiary" numberOfLines={1}>
                            {dayLabel(b.when)} · {timeLabel(b.when)}
                          </Text>
                        </View>
                      </View>
                    </Tap>
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.tonight.length ? (
              <View style={styles.block}>
                <SectionHeader title="Tonight" caption={`what's on in ${data.city}`} />
                <Rail>
                  {data.tonight.map((e) => (
                    <EventCard key={e.id} event={e} onPress={() => openEvent(e.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {plusOnes.data?.open.length ? (
              <View style={styles.block}>
                <SectionHeader title="Need a +1" caption="couple entry, stag-friendly" action="Plus One" onAction={() => router.push('/plusone')} />
                <Rail>
                  {plusOnes.data.open.slice(0, 6).map((r) => (
                    <PlusOneCard key={r.id} req={r} width={280} onPress={() => router.push({ pathname: '/plusone/[id]', params: { id: r.id } })} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.artists.length ? (
              <View style={styles.block}>
                <SectionHeader title="Top artists in India" caption="most monthly listeners on Spotify" action="Charts" onAction={() => openCharts('india')} />
                <Rail>
                  {data.artists.slice(0, 12).map((a) => (
                    <ArtistCard key={a.id} artist={a} onPress={() => openArtist(a.id, 'india')} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.global_artists.length ? (
              <View style={styles.block}>
                <SectionHeader title="Top artists worldwide" caption="most monthly listeners on Spotify" action="Charts" onAction={() => openCharts('global')} />
                <Rail>
                  {data.global_artists.slice(0, 12).map((a) => (
                    <ArtistCard key={a.id} artist={a} onPress={() => openArtist(a.id, 'global')} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.festivals.length ? (
              <View style={styles.block}>
                <SectionHeader title="Big events" caption={`festivals and the big shows in ${data.city}`} />
                <Rail>
                  {data.festivals.map((e) => (
                    <EventCard key={e.id} event={e} onPress={() => openEvent(e.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.concerts.length ? (
              <View style={styles.block}>
                <SectionHeader
                  title="Gigs"
                  caption={data.concerts.some((e) => e.rank) ? 'ranked by who’s topping the charts' : `coming up in ${data.city}`}
                  action="See all"
                  onAction={() => list('concerts')}
                />
                <Rail>
                  {data.concerts.map((e) => (
                    <EventCard key={e.id} event={e} onPress={() => openEvent(e.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.elsewhere.length ? (
              <View style={styles.block}>
                <SectionHeader
                  title="Other cities"
                  caption="worth the trip: festivals and gigs across India"
                  action="See all"
                  onAction={() => router.push({ pathname: '/explore/list/[category]', params: { category: 'concerts', tab: 'other' } })}
                />
                <Rail>
                  {data.elsewhere.slice(0, 12).map((e) => (
                    <EventCard key={e.id} event={e} onPress={() => openEvent(e.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {(
              [
                ['Hindi', 'Bollywood in theatres'],
                ['English', 'Hollywood in theatres'],
              ] as const
            ).map(([lang, title]) => {
              const items = data.movies.now_playing.filter((m) => m.language === lang);
              return items.length ? (
                <View key={lang} style={styles.block}>
                  <SectionHeader
                    title={title}
                    caption={`${items.length} ${lang} movies showing now`}
                    action="See all"
                    onAction={() => router.push({ pathname: '/explore/movies', params: { lang } })}
                  />
                  <Rail>
                    {items.slice(0, 15).map((m) => (
                      <MovieCard key={m.id} movie={m} onPress={() => openMovie(m.id)} />
                    ))}
                  </Rail>
                </View>
              ) : null;
            })}

            {data.movies.now_playing.some((m) => m.language !== 'Hindi' && m.language !== 'English') ? (
              <View style={styles.block}>
                <SectionHeader title="South & regional" caption="Tamil, Telugu, Malayalam, Kannada and more" action="All movies" onAction={() => router.push('/explore/movies')} />
                <Rail>
                  {data.movies.now_playing
                    .filter((m) => m.language !== 'Hindi' && m.language !== 'English')
                    .slice(0, 15)
                    .map((m) => (
                      <MovieCard key={m.id} movie={m} onPress={() => openMovie(m.id)} />
                    ))}
                </Rail>
              </View>
            ) : null}

            {!data.sources.places && permission !== 'granted' ? (
              <View style={[styles.block, styles.pad]}>
                <Text variant="secondary" tone="tertiary">
                  Turn on location to see clubs, food and places to play near you.
                </Text>
              </View>
            ) : null}

            {data.clubs.length ? (
              <View style={styles.block}>
                <SectionHeader title="Clubs & bars" caption={near} action="See all" onAction={() => list('clubs')} />
                <Rail>
                  {data.clubs.map((v) => (
                    <VenueCard key={v.id} venue={v} onPress={() => openVenue(v.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.parties.length ? (
              <View style={styles.block}>
                <SectionHeader title="House parties" caption="approve-only, address after you're in" action="See all" onAction={() => list('parties')} />
                <Rail>
                  {data.parties.map((p) => (
                    <PartyCard key={p.id} party={p} onPress={() => router.push({ pathname: '/explore/party/[id]', params: { id: p.id } })} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.dining.length ? (
              <View style={styles.block}>
                <SectionHeader title="Food" caption={near} action="See all" onAction={() => list('dining')} />
                <Rail>
                  {data.dining.map((v) => (
                    <VenueCard key={v.id} venue={v} onPress={() => openVenue(v.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.movies.upcoming.length ? (
              <View style={styles.block}>
                <SectionHeader title="Coming soon" caption="releasing in theatres" />
                <Rail>
                  {data.movies.upcoming.slice(0, 15).map((m) => (
                    <MovieCard key={m.id} movie={m} soon onPress={() => openMovie(m.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.outdoor.length ? (
              <View style={styles.block}>
                <SectionHeader title="Play" caption="pickleball, box cricket, karting, bowling" action="See all" onAction={() => list('outdoor')} />
                <Rail>
                  {data.outdoor.map((v) => (
                    <VenueCard key={v.id} venue={v} onPress={() => openVenue(v.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {data.celebrations.length ? (
              <View style={styles.block}>
                <SectionHeader title="Party venues" caption="birthdays, rooftops, yachts" action="See all" onAction={() => list('celebrations')} />
                <Rail>
                  {data.celebrations.map((v) => (
                    <VenueCard key={v.id} venue={v} onPress={() => openVenue(v.id)} />
                  ))}
                </Rail>
              </View>
            ) : null}

            {nothing ? (
              <View style={[styles.pad, styles.block]}>
                <StateView icon="explore" title="Nothing live right now." body="Pull down to refresh in a bit." />
              </View>
            ) : null}
          </Animated.View>
        )}
      </ScrollView>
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
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  pad: {
    paddingHorizontal: screenPadding,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: screenPadding,
    paddingRight: screenPadding - space.sm,
    paddingTop: space.md,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 48,
    marginHorizontal: screenPadding,
    marginTop: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  cats: {
    gap: space.md,
    paddingHorizontal: screenPadding,
    paddingTop: space.xl,
  },
  cat: {
    width: 64,
    alignItems: 'center',
    gap: 6,
  },
  catIcon: {
    width: 60,
    height: 60,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  block: {
    marginTop: space.xxl,
  },
  loading: {
    gap: space.xl,
  },
  campusPrint: {
    position: 'absolute',
    padding: 5,
    paddingBottom: 16,
    borderRadius: 3,
    backgroundColor: color.media.text,
    shadowColor: color.shadow,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  campusPrintA: {
    top: space.lg,
    right: space.xxxl + space.sm,
    transform: [{ rotate: '-8deg' }],
  },
  campusPrintB: {
    top: space.xl + space.sm,
    right: space.md,
    transform: [{ rotate: '7deg' }],
  },
  campusPrintImg: {
    width: 66,
    height: 74,
  },
  campusSticker: {
    position: 'absolute',
    top: space.lg,
    left: space.lg,
    paddingHorizontal: space.sm + 2,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.sticker.pink,
    transform: [{ rotate: '-5deg' }],
  },
  campusStickerText: {
    fontFamily: font.black,
    fontSize: 12,
    lineHeight: 15,
    letterSpacing: 0.6,
    color: color.media.bg,
  },
  campus: {
    height: 210,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  campusBody: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.lg,
    gap: space.xs,
  },
  campusTitle: {
    fontFamily: font.black,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.7,
    color: color.media.text,
    marginTop: space.xs,
  },
  plan: {
    width: 250,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  planInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  planImg: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
  },
}));
