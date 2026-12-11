import React, { useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn } from 'react-native-reanimated';
import {
  Avatar,
  Button,
  GlassCard,
  GlassIconButton,
  GlassSurface,
  Icon,
  MapPreview,
  Skeleton,
  Spinner,
  Text,
  Wordmark,
  color,
  font,
  googleMapsUrl,
  radius,
  space,
  toast,
  type IconName,
  themedStyles,
  reflow,
  enter,
  riseAt,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { SignedImage } from '@/features/media/SignedImage';
import { friendlyError } from '@/lib/errors';
import { price } from './format';
import { useWeather } from './weather';
import { shareInvite, useAddPartyPhotos, useRsvp } from './api';
import type { HouseParty, InviteLink, RsvpStatus } from '@/types/explore';
import { count } from '@/lib/plural';

const MAX_W = 520;

const LINK_ICON: Record<InviteLink['kind'], IconName> = { spotify: 'spotify', youtube: 'youtube', instagram: 'instagram', maps: 'map', link: 'link' };
/** Brand marks keep their own colours, as the services require */
const LINK_TINT: Partial<Record<InviteLink['kind'], string>> = { spotify: '#1ED760', youtube: '#FF0033' };

const dateRange = (startIso: string, endIso: string | null) => {
  const s = new Date(startIso);
  const day: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
  const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  const start = `${s.toLocaleDateString('en-IN', day)}, ${s.toLocaleTimeString('en-IN', time)}`;
  if (!endIso) return start;
  const e = new Date(endIso);
  const sameDay = e.toDateString() === s.toDateString() || e.getTime() - s.getTime() < 12 * 3600_000;
  return sameDay ? `${start} – ${e.toLocaleTimeString('en-IN', time)}` : `${start} – ${e.toLocaleDateString('en-IN', day)}, ${e.toLocaleTimeString('en-IN', time)}`;
};

const statusPill = (): Record<RsvpStatus, { label: string; dot: string } | null> => ({
  none: { label: 'Invited', dot: color.text.secondary },
  requested: { label: 'Requested', dot: color.text.secondary },
  going: { label: 'Going', dot: color.state.live },
  maybe: { label: 'Maybe', dot: color.text.primary },
  not_going: { label: 'Not going', dot: color.state.danger },
});

// ─────────────────────────────────────────────────────────────
// Cover: photo pager + title, the left card on iCloud Invites
// ─────────────────────────────────────────────────────────────
function Cover({ party, width, status }: { party: HouseParty; width: number; status: RsvpStatus | 'host' }) {
  const [page, setPage] = useState(0);
  const height = Math.round(width * 1.28);
  const pill = status === 'host' ? { label: 'Hosting', dot: color.text.primary } : statusPill()[status];
  return (
    <View style={[styles.cover, { width, height }]}>
      <FlatList
        data={party.photos}
        keyExtractor={(u, i) => `${i}-${u}`}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        scrollEventThrottle={32}
        renderItem={({ item }) => <Image source={{ uri: item }} style={{ width, height }} contentFit="cover" transition={300} />}
      />
      <LinearGradient colors={['rgba(10,10,11,0)', 'rgba(10,10,11,0.55)', 'rgba(10,10,11,0.92)']} locations={[0.4, 0.7, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {pill ? (
        <GlassSurface style={styles.pill}>
          <View style={styles.pillInner}>
            <View style={[styles.pillDot, { backgroundColor: pill.dot }]} />
            <Text variant="caption">{pill.label}</Text>
          </View>
        </GlassSurface>
      ) : null}
      {party.photos.length > 1 ? (
        <View style={styles.dots} pointerEvents="none">
          {party.photos.map((u, i) => (
            <View key={`${i}-${u}`} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
      ) : null}
      <View style={styles.coverText} pointerEvents="none">
        <Text variant="display" align="center" numberOfLines={2}>
          {party.title}
        </Text>
        <Text variant="secondaryMedium" tone="secondary" align="center">
          {dateRange(party.starts_at, party.ends_at)}
        </Text>
        <Text variant="secondary" tone="secondary" align="center">
          {party.place?.exact ? party.place.name : party.area}
        </Text>
        <Text variant="caption" tone="tertiary" align="center">
          {party.place?.exact ? party.place.address : `${party.area}, ${party.city}`}
        </Text>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Guest list + RSVP
// ─────────────────────────────────────────────────────────────
const RSVP_OPTIONS: { value: 'going' | 'not_going' | 'maybe'; label: string; icon: IconName }[] = [
  { value: 'going', label: 'Going', icon: 'check' },
  { value: 'not_going', label: 'Not going', icon: 'close' },
  { value: 'maybe', label: 'Maybe', icon: 'help' },
];

function RsvpControl({ value, disabled, onChange }: { value: RsvpStatus; disabled?: boolean; onChange: (v: 'going' | 'not_going' | 'maybe') => void }) {
  const selected = value === 'requested' ? 'going' : value;
  return (
    <View style={styles.rsvp} accessibilityRole="radiogroup">
      {RSVP_OPTIONS.map((o) => {
        const on = selected === o.value;
        return (
          <Animated.View key={o.value} layout={reflow} style={styles.flex}>
            <Pressable
              onPress={() => onChange(o.value)}
              disabled={disabled}
              style={[styles.rsvpItem, on && styles.rsvpOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.label}
            >
              <Icon name={o.icon} size={16} color={on ? color.accent.on : color.text.secondary} />
              <Text variant="caption" tone={on ? 'onAccent' : 'secondary'}>
                {o.value === 'going' && value === 'requested' ? 'Requested' : o.label}
              </Text>
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

function GuestList({ party, status, onRsvp, busy, publicMode, onOpenApp }: {
  party: HouseParty;
  status: RsvpStatus | 'host';
  onRsvp: (v: 'going' | 'not_going' | 'maybe') => void;
  busy: boolean;
  publicMode: boolean;
  onOpenApp?: () => void;
}) {
  const spots = Math.max(0, party.capacity - party.going);
  const faces = party.faces.slice(0, 5);
  const more = Math.max(0, party.going - faces.length);
  return (
    <GlassCard icon="users" title="Guest List" subtitle={`${party.going} going${party.maybe ? ` · ${party.maybe} maybe` : ''}`}>
      <View style={styles.faces}>
        {faces.length ? (
          faces.map((f, i) => (
            <View key={f.id} style={[styles.face, i > 0 && styles.faceOverlap]}>
              <Avatar size={56} uri={f.photo} initial={f.name} accessibilityLabel={f.name} />
            </View>
          ))
        ) : (
          <Avatar size={56} uri={party.host.photo} initial={party.host.name} />
        )}
        {more > 0 ? (
          <View style={[styles.face, styles.faceOverlap, styles.moreFace]}>
            <Text variant="secondaryMedium">+{more}</Text>
          </View>
        ) : null}
      </View>

      {status === 'host' ? (
        <Text variant="caption" tone="secondary" align="center">
          You’re hosting. Share the invite and approve guests as they come in.
        </Text>
      ) : publicMode ? (
        <Button title="RSVP on Circle" variant="brand" size="md" onPress={() => onOpenApp?.()} />
      ) : (
        <>
          <RsvpControl value={status} disabled={busy} onChange={onRsvp} />
          {status === 'requested' ? (
            <View style={styles.waiting}>
              <Spinner size={14} />
              <Text variant="caption" tone="secondary">
                Waiting for {party.host.name} to approve
              </Text>
            </View>
          ) : null}
        </>
      )}

      <Text variant="caption" tone="tertiary" align="center" style={styles.terms}>
        {[party.entry ? `${price(party.entry)} entry` : 'Free entry', party.byob ? 'BYOB' : 'Drinks covered', `${count(spots, 'spot')} left`, party.approval ? 'Host approves guests' : null]
          .filter(Boolean)
          .join(' · ')}
      </Text>
    </GlassCard>
  );
}

// ─────────────────────────────────────────────────────────────
// Weather on the day
// ─────────────────────────────────────────────────────────────
function WeatherCard({ party }: { party: HouseParty }) {
  const w = useWeather(party.place?.lat, party.place?.lng, party.starts_at);
  if (!party.place) return null;
  return (
    <GlassCard icon="cloudSun" title="Weather" subtitle="On the day">
      {!w.data ? (
        // Same boxes as the forecast below (city + temperature, then the hours row), so the card
        // doesn't grow and push the page when the weather arrives
        <View accessibilityLabel="Loading the weather">
          <View style={styles.skelCity}>
            <Skeleton width={72} height={14} />
          </View>
          <View style={styles.skelTemp}>
            <Skeleton width={96} height={48} />
          </View>
          <View style={styles.hours}>
            <Skeleton height={62} />
          </View>
        </View>
      ) : (
        <Animated.View entering={FadeIn.duration(300)}>
          <View style={styles.weatherTop}>
            <View style={styles.flex}>
              <Text numberOfLines={1} variant="secondaryMedium">{party.city}</Text>
              <Text style={styles.temp}>{w.data.temp}°</Text>
            </View>
            <View style={styles.weatherRight}>
              <Icon name={w.data.icon} size={22} />
              <Text variant="caption" tone="secondary">
                {w.data.label}
              </Text>
              <Text variant="caption" tone="secondary">
                H: {w.data.high}°  L: {w.data.low}°
              </Text>
            </View>
          </View>
          <View style={styles.hours}>
            {w.data.hours.map((h) => (
              <View key={h.time} style={styles.hour}>
                <Text variant="caption" tone="secondary">
                  {h.time}
                </Text>
                <Icon name={h.icon} size={18} />
                <Text variant="caption">{h.temp}°</Text>
              </View>
            ))}
          </View>
          {w.data.estimated ? (
            <Text variant="caption" tone="tertiary" style={styles.terms}>
              Typical for this time of year. The forecast appears closer to the day.
            </Text>
          ) : null}
        </Animated.View>
      )}
    </GlassCard>
  );
}

// ─────────────────────────────────────────────────────────────
// Shared album
// ─────────────────────────────────────────────────────────────
function AlbumCard({ party, canSee, onJoin }: { party: HouseParty; canSee: boolean; onJoin?: () => void }) {
  const add = useAddPartyPhotos(party.id);
  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 0.8 });
    if (res.canceled) return;
    add.mutate(
      res.assets.map((a) => a.uri),
      {
        onSuccess: (n) => {
          haptics.success();
          toast(`${n} photo${n === 1 ? '' : 's'} added to the album.`);
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );
  };
  return (
    <GlassCard icon="images" title="Photos" subtitle={canSee ? `Shared album · ${count(party.album.length, 'photo')}` : 'Shared album'}>
      {canSee ? (
        <View style={styles.album}>
          {party.album.length ? (
            <View style={styles.albumGrid}>
              {party.album.slice(0, 6).map((u, i) => (
                <SignedImage key={`${i}-${u}`} bucket="party-album" path={u} style={styles.albumImg} corner={radius.xs} />
              ))}
            </View>
          ) : (
            <Text variant="caption" tone="secondary" align="center">
              No photos yet. Everyone going can add theirs, before or after the night.
            </Text>
          )}
          <Button title="Add photos" variant="secondary" size="md" icon={<Icon name="plus" size={16} />} loading={add.isPending} onPress={pick} />
        </View>
      ) : (
        <View style={styles.album}>
          <Icon name="lock" size={22} color={color.text.secondary} />
          <Text variant="caption" tone="secondary" align="center">
            The shared album opens once you’re going.
          </Text>
          {onJoin ? <Button title="I’m going" variant="secondary" size="md" onPress={onJoin} /> : null}
        </View>
      )}
    </GlassCard>
  );
}

function LinkCard({ link }: { link: InviteLink }) {
  const domain = link.url.replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
  return (
    <GlassCard icon="link" title="Link">
      <Pressable onPress={() => Linking.openURL(link.url)} style={styles.link} accessibilityRole="link" accessibilityLabel={`${link.title}, ${domain}`}>
        <Icon name={LINK_ICON[link.kind]} size={34} filled={link.kind !== 'link'} color={LINK_TINT[link.kind] ?? color.text.primary} />
        <Text variant="secondaryMedium" align="center" numberOfLines={2}>
          {link.title}
        </Text>
        <View style={styles.domain}>
          <Text variant="caption">{domain}</Text>
          <Icon name="external" size={12} />
        </View>
      </Pressable>
    </GlassCard>
  );
}

// ─────────────────────────────────────────────────────────────
// The page
// ─────────────────────────────────────────────────────────────
export function InviteView({
  party,
  onBack,
  onSendToCircle,
  publicMode = false,
  onOpenApp,
}: {
  party: HouseParty;
  onBack?: () => void;
  onSendToCircle?: () => void;
  publicMode?: boolean;
  onOpenApp?: () => void;
}) {
  const { width } = useWindowDimensions();
  const rsvp = useRsvp();
  const colW = Math.min(width - space.lg * 2, MAX_W);
  const status: RsvpStatus | 'host' = party.hosted_by_me ? 'host' : party.my_status;
  const going = status === 'going' || status === 'host';

  const answer = (v: 'going' | 'not_going' | 'maybe') => {
    if (v === party.my_status) return;
    haptics.selection();
    rsvp.mutate(
      { id: party.id, status: v },
      {
        onSuccess: (s) => {
          if (s === 'going') {
            haptics.success();
            toast('You’re on the list.');
          } else if (s === 'requested') toast(`Request sent to ${party.host.name}.`);
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      {/* The cover, blurred, behind everything (the iCloud Invites backdrop) */}
      <Image source={{ uri: party.photos[0] }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={70} />
      <LinearGradient colors={['rgba(10,10,11,0.35)', 'rgba(10,10,11,0.55)', 'rgba(10,10,11,0.8)']} style={StyleSheet.absoluteFill} />

      <SafeAreaView edges={['top']} style={styles.flex}>
        <View style={styles.bar}>
          {onBack ? <GlassIconButton name="back" onPress={onBack} accessibilityLabel="Back" /> : <Wordmark size={22} />}
          <View style={styles.barRight}>
            {onSendToCircle ? <GlassIconButton name="share" onPress={onSendToCircle} accessibilityLabel="Send to someone in your Circle" /> : null}
            <GlassIconButton name="shareOut" onPress={() => shareInvite(party)} accessibilityLabel="Share invite link" />
          </View>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
          <Animated.View entering={enter.fade} style={[styles.column, { width: colW }]}>
            <Cover party={party} width={colW} status={status} />

            <Animated.View entering={riseAt(1, 40)}>
              <GuestList party={party} status={status} onRsvp={answer} busy={rsvp.isPending} publicMode={publicMode} onOpenApp={onOpenApp} />
            </Animated.View>

            {party.host_note ? (
              <Animated.View entering={riseAt(2, 40)}>
                <GlassCard iconNode={<Avatar size={32} uri={party.host.photo} initial={party.host.name} />} title={party.hosted_by_me ? 'You' : party.host.name} subtitle="Host Note">
                  <Text variant="secondary" align="center">
                    {party.host_note}
                  </Text>
                  {party.vibe.length ? (
                    <View style={styles.vibes}>
                      {party.vibe.map((v) => (
                        <View key={v} style={styles.vibe}>
                          <Text variant="caption">{v}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </GlassCard>
              </Animated.View>
            ) : null}

            <Animated.View entering={riseAt(3, 40)}>
              <WeatherCard party={party} />
            </Animated.View>

            {party.place ? (
              <Animated.View entering={riseAt(4, 40)}>
                <GlassCard
                  icon="map"
                  title="Maps"
                  subtitle={party.place.exact ? party.place.address : `${party.area}, ${party.city}`}
                  bodyStyle={styles.mapBody}
                >
                  <MapPreview lat={party.place.lat} lng={party.place.lng} exact={party.place.exact} label={party.place.exact ? party.place.address : `${party.area}, ${party.city}`} height={190} />
                  <View style={styles.mapFoot}>
                    <Text variant="caption" tone="secondary" style={styles.flex}>
                      {party.place.exact ? 'Exact address' : 'Exact address is shared once you’re going'}
                    </Text>
                    <Pressable
                      onPress={() => Linking.openURL(googleMapsUrl(party.place?.exact ? `${party.place.lat},${party.place.lng}` : `${party.area}, ${party.city}`))}
                      style={styles.domain}
                      accessibilityRole="link"
                      accessibilityLabel="Open in Google Maps"
                    >
                      <Text variant="caption">Google Maps</Text>
                      <Icon name="external" size={12} />
                    </Pressable>
                  </View>
                </GlassCard>
              </Animated.View>
            ) : null}

            <Animated.View entering={riseAt(5, 40)}>
              <AlbumCard party={party} canSee={going && !publicMode} onJoin={publicMode ? onOpenApp : () => answer('going')} />
            </Animated.View>

            {party.links.map((l, i) => (
              <Animated.View key={l.id} entering={riseAt(6 + i, 40)}>
                <LinkCard link={l} />
              </Animated.View>
            ))}

            {publicMode ? (
              <View style={styles.publicFoot}>
                <Text variant="caption" tone="secondary" align="center">
                  Invites, guest lists and shared albums, on
                </Text>
                <Wordmark size={20} />
              </View>
            ) : null}
          </Animated.View>
        </ScrollView>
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
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  barRight: {
    flexDirection: 'row',
    gap: space.sm,
  },
  scroll: {
    alignItems: 'center',
    paddingTop: space.sm,
    paddingBottom: space.huge,
  },
  column: {
    gap: space.md,
  },
  cover: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line.subtle,
  },
  pill: {
    position: 'absolute',
    top: space.md,
    left: space.md,
    borderRadius: radius.full,
  },
  pillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  pillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dots: {
    position: 'absolute',
    top: space.lg,
    right: space.md,
    flexDirection: 'row',
    gap: space.xs,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.line.onPhoto,
  },
  dotOn: {
    backgroundColor: color.text.primary,
  },
  coverText: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.xl,
    gap: space.xs,
  },
  faces: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: space.lg,
  },
  face: {
    borderRadius: 30,
    borderWidth: 2,
    // A ring in the card's own colour separates overlapping faces
    borderColor: color.bg.raised,
  },
  faceOverlap: {
    marginLeft: -space.md,
  },
  moreFace: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
  },
  rsvp: {
    flexDirection: 'row',
    padding: space.xs,
    gap: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  rsvpItem: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 48,
    borderRadius: radius.full,
  },
  rsvpOn: {
    backgroundColor: color.accent.primary,
  },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    marginTop: space.md,
  },
  terms: {
    marginTop: space.md,
  },
  vibes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.xs,
    marginTop: space.md,
  },
  vibe: {
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: color.fill.highlight,
  },
  // Line boxes of the real forecast: secondaryMedium (20) and the 62pt temperature
  skelCity: {
    height: 20,
    justifyContent: 'center',
  },
  skelTemp: {
    height: 62,
    justifyContent: 'center',
  },
  weatherTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  temp: {
    fontFamily: font.displaySemi,
    fontSize: 56,
    lineHeight: 62,
    letterSpacing: -2,
    color: color.text.primary,
  },
  weatherRight: {
    alignItems: 'flex-end',
    gap: 2,
    paddingTop: space.xs,
  },
  hours: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: space.md,
  },
  hour: {
    alignItems: 'center',
    gap: space.xs,
  },
  mapBody: {
    padding: 0,
  },
  mapFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
  },
  album: {
    alignItems: 'center',
    gap: space.md,
  },
  albumGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
    alignSelf: 'stretch',
  },
  albumImg: {
    width: '32.4%',
    aspectRatio: 1,
    borderRadius: radius.xs,
    backgroundColor: color.bg.elevated,
  },
  link: {
    alignItems: 'center',
    gap: space.sm,
  },
  domain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  publicFoot: {
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.xl,
  },
}));
