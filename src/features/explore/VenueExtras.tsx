import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Linking, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Avatar, Divider, Icon, IconButton, Skeleton, Text, color, hairline, radius, space, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { useMenuPhotos } from './api';
import { dayLabel, price, timeLabel } from './format';
import type { FriendFace, LovedDish, MenuItem, PlaceReview, VenueExtras, VenueGig, VenueKind } from '@/types/explore';

/**
 * Venue page: what to order (the club's own picks first, then what reviews rave about), the menu,
 * and what's on next with who's going. Each block hides itself when there's nothing real to show.
 */

// ─────────────────────────────────────────────────────────────
// Dropdowns: Menu and Reviews open in place, one tap
// ─────────────────────────────────────────────────────────────
export function Dropdown({
  title,
  meta,
  onOpen,
  children,
}: {
  title: string;
  meta?: string | null;
  onOpen?: () => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) onOpen?.();
  }, [open, onOpen]);
  const reduce = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.value = reduce ? (open ? 1 : 0) : withTiming(open ? 1 : 0, { duration: 220 });
  }, [open, reduce, turn]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <View style={styles.drop}>
      <Pressable
        onPress={() => {
          haptics.selection();
          setOpen((x) => !x);
        }}
        style={styles.dropHead}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={meta ? `${title}, ${meta}` : title}
      >
        <View style={styles.flex}>
          <Text variant="title">{title}</Text>
          {meta ? (
            <Text variant="caption" tone="tertiary" numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
        <Animated.View style={chevron}>
          <Icon name="down" size={18} color={color.text.secondary} />
        </Animated.View>
      </Pressable>
      {open ? (
        <Animated.View entering={reduce ? undefined : FadeIn.duration(200)} exiting={reduce ? undefined : FadeOut.duration(120)} style={styles.dropBody}>
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

function MenuRows({ items }: { items: MenuItem[] }) {
  const groups = useMemo(() => {
    const ordered = [...items.filter((m) => m.signature), ...items.filter((m) => !m.signature)];
    const out: { title: string; items: MenuItem[] }[] = [];
    for (const item of ordered) {
      const title = item.signature ? 'Best sellers' : item.section || 'Menu';
      const g = out.find((x) => x.title === title);
      if (g) g.items.push(item);
      else out.push({ title, items: [item] });
    }
    return out;
  }, [items]);
  return (
    <>
      {groups.map((g) => (
        <View key={g.title} style={styles.menuGroup}>
          <Text variant="overline" tone="tertiary">
            {g.title}
          </Text>
          {g.items.map((m, i) => (
            <View key={m.id ?? `${m.name}-${i}`} style={styles.menuRow}>
              <View style={styles.flex}>
                <Text variant="body">{m.name}</Text>
                {m.note ? (
                  <Text variant="caption" tone="tertiary" numberOfLines={2}>
                    {m.note}
                  </Text>
                ) : null}
              </View>
              <Text variant="secondaryMedium" tone="secondary">
                {m.price !== null ? price(m.price) : ''}
              </Text>
            </View>
          ))}
        </View>
      ))}
    </>
  );
}

/** Only places people eat or drink at have a menu: not a water park, a turf or a banquet hall. */
export const servesFood = (kind: VenueKind) => kind === 'club' || kind === 'restaurant';

/**
 * The menu with prices when the venue has put it on Circle; otherwise photos of their printed menu
 * (from Google Maps, fetched when opened), what's popular in reviews, and a link to the full menu.
 */
export function MenuDropdown({
  menu,
  loved,
  kind,
  menuUrl,
  mapsUrl,
  photos: known = [],
  placeId,
}: {
  menu: MenuItem[];
  loved: LovedDish[];
  kind: VenueKind;
  menuUrl?: string | null;
  mapsUrl?: string | null;
  photos?: string[];
  placeId?: string | null;
}) {
  const [opened, setOpened] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const more = useMenuPhotos(placeId, opened && menu.length === 0);
  const photos = useMemo(() => [...new Set([...known, ...(more.data ?? [])])], [known, more.data]);
  const onOpen = React.useCallback(() => setOpened(true), []);
  if (!servesFood(kind)) return null;
  const link = menuUrl ?? mapsUrl ?? null;
  if (!menu.length && !loved.length && !link && !photos.length && !placeId) return null;
  const meta = menu.length
    ? `${menu.length} ${menu.length === 1 ? 'item' : 'items'} with prices`
    : photos.length
      ? `${photos.length} ${photos.length === 1 ? 'page' : 'pages'} of their menu`
      : loved.length
        ? `Popular: ${loved.slice(0, 2).map((d) => d.name).join(', ')}`
        : 'See what they serve';
  const loading = !menu.length && more.isFetching && !photos.length;
  return (
    <Dropdown title={kind === 'club' ? 'Menu & drinks' : 'Menu'} meta={meta} onOpen={onOpen}>
      {menu.length ? <MenuRows items={menu} /> : null}
      {!menu.length && (photos.length || loading) ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.menuRail}>
          {photos.length
            ? photos.map((uri, i) => (
                <Pressable
                  key={uri}
                  onPress={() => {
                    haptics.light();
                    setViewing(i);
                  }}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Menu page ${i + 1}`}
                >
                  <Image source={{ uri }} style={styles.menuPage} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={uri} />
                </Pressable>
              ))
            : [0, 1, 2].map((n) => <Skeleton key={n} width={120} height={160} />)}
        </ScrollView>
      ) : null}
      {!menu.length && loved.length ? (
        <View style={styles.menuGroup}>
          <Text variant="overline" tone="tertiary">
            Most loved in reviews
          </Text>
          {loved.map((d) => (
            <View key={d.name} style={styles.menuRow}>
              <Icon name={d.drink ? 'drink' : 'dining'} size={16} color={color.text.tertiary} />
              <Text variant="body" style={styles.flex}>
                {d.name}
              </Text>
              <Text variant="caption" tone="tertiary">
                {d.mentions > 1 ? `${d.mentions} mentions` : '1 mention'}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {!menu.length && !photos.length && !loved.length && !loading ? (
        <Text variant="secondary" tone="tertiary">
          They haven’t posted a menu yet.
        </Text>
      ) : null}
      {link ? (
        <Pressable onPress={() => Linking.openURL(link)} style={styles.linkRow} accessibilityRole="link">
          <Text variant="secondaryMedium" style={styles.flex}>
            {menu.length ? 'Full menu online' : 'Full menu and prices'}
          </Text>
          <Icon name="external" size={16} color={color.text.tertiary} />
        </Pressable>
      ) : null}
      <MenuViewer photos={photos} index={viewing} onClose={() => setViewing(null)} />
    </Dropdown>
  );
}

/** Menu pages full screen, uncropped, swipe between them. */
function MenuViewer({ photos, index, onClose }: { photos: string[]; index: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (index !== null) setPage(index);
  }, [index]);
  return (
    <Modal visible={index !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar style="light" />
      <View style={styles.viewer}>
        {index !== null ? (
          <FlatList
            data={photos}
            horizontal
            pagingEnabled
            initialScrollIndex={index}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            showsHorizontalScrollIndicator={false}
            keyExtractor={(u) => u}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item }) => (
              <ScrollView
                style={{ width, height }}
                contentContainerStyle={styles.viewerPage}
                maximumZoomScale={4}
                minimumZoomScale={1}
                centerContent
                showsVerticalScrollIndicator={false}
                showsHorizontalScrollIndicator={false}
              >
                <Image source={{ uri: item }} style={{ width, height }} contentFit="contain" transition={150} cachePolicy="memory-disk" />
              </ScrollView>
            )}
          />
        ) : null}
        <SafeAreaView style={styles.viewerTop} edges={['top']} pointerEvents="box-none">
          <Text variant="secondaryMedium" style={styles.viewerCount}>
            {photos.length > 1 ? `${page + 1} / ${photos.length}` : 'Menu'}
          </Text>
          <IconButton name="close" onPress={onClose} accessibilityLabel="Close menu" tint={color.media.text} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const stars = (n: number) => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));

export function ReviewsDropdown({ reviews, rating, count, mapsUrl }: { reviews: PlaceReview[]; rating: number; count?: number; mapsUrl?: string | null }) {
  if (!reviews.length) return null;
  const meta = [rating > 0 ? `★ ${rating.toFixed(1)}` : null, count ? `${count.toLocaleString('en-IN')} on Google` : null].filter(Boolean).join('  ·  ');
  return (
    <Dropdown title="Reviews" meta={meta}>
      {reviews.map((r, i) => (
        <View key={`${r.author}-${i}`} style={styles.review}>
          {i ? <Divider /> : null}
          <View style={styles.reviewHead}>
            <Avatar size={32} uri={r.photo} initial={r.author} accessibilityLabel={r.author} />
            <View style={styles.flex}>
              <Text variant="secondaryMedium" numberOfLines={1}>
                {r.author}
              </Text>
              <Text variant="caption" tone="tertiary">
                {[r.rating ? stars(r.rating) : null, r.when].filter(Boolean).join('  ·  ')}
              </Text>
            </View>
          </View>
          <Text variant="secondary" tone="secondary">
            {r.text}
          </Text>
        </View>
      ))}
      {mapsUrl ? (
        <Pressable onPress={() => Linking.openURL(mapsUrl)} style={styles.linkRow} accessibilityRole="link">
          <Text variant="secondaryMedium" style={styles.flex}>
            All reviews on Google Maps
          </Text>
          <Icon name="external" size={16} color={color.text.tertiary} />
        </Pressable>
      ) : null}
    </Dropdown>
  );
}

// ─────────────────────────────────────────────────────────────
// Lineup: who's playing when, live now first; and who's going
// ─────────────────────────────────────────────────────────────
type Upcoming = {
  kind: 'night' | 'gig';
  id: string;
  at: string;
  /** When it's over; unknown for some listings (then it's "on" for 4 hours) */
  until: string | null;
  title: string;
  who: string;
  image: string | null;
  meta: string;
  friends: FriendFace[];
};

const FOUR_HOURS = 4 * 60 * 60_000;
const endOf = (it: Upcoming) => (it.until ? Date.parse(it.until) : Date.parse(it.at) + FOUR_HOURS);

/** The time, ticking once a minute, so "Live now" turns on and off by itself. */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function LiveDot() {
  const reduce = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    pulse.set(withRepeat(withTiming(0.35, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(pulse);
  }, [reduce, pulse]);
  const style = useAnimatedStyle(() => ({ opacity: pulse.get() }));
  return <Animated.View style={[styles.liveDot, style]} />;
}

export function WhatsOn({
  extras,
  gigs,
  club,
  onNight,
  onGig,
}: {
  extras: VenueExtras | undefined;
  gigs: VenueGig[];
  /** Bars and clubs call it the lineup */
  club?: boolean;
  onNight: (id: string) => void;
  onGig: (id: string) => void;
}) {
  const now = useNow();
  const items = useMemo<Upcoming[]>(() => {
    const nights: Upcoming[] = (extras?.nights ?? []).map((n) => ({
      kind: 'night',
      id: n.id,
      at: n.starts_at,
      until: n.ends_at,
      title: n.title || 'Club night',
      who: n.lineup,
      image: n.image,
      meta: [n.from_price !== null ? `from ${price(n.from_price)}` : null, n.going > 0 ? `${n.going} going` : null].filter(Boolean).join('  ·  '),
      friends: n.friends,
    }));
    const known: Upcoming[] = gigs.map((g) => ({
      kind: 'gig',
      id: g.id,
      at: g.starts_at,
      until: g.ends_at ?? null,
      title: g.title,
      who: g.artist ?? '',
      image: g.image || null,
      meta: g.genre ?? '',
      friends: [],
    }));
    return [...nights, ...known]
      .filter((it) => endOf(it) > now)
      .sort((a, b) => (a.at < b.at ? -1 : 1))
      .slice(0, 8);
  }, [extras?.nights, gigs, now]);

  const going = extras?.going;
  if (items.length === 0 && !going?.total) return null;

  return (
    <View style={styles.section}>
      {items.length ? (
        <Text variant="overline" tone="tertiary">
          {club ? 'Lineup' : 'What’s on'}
        </Text>
      ) : null}
      {items.map((it, i) => {
        const live = Date.parse(it.at) <= now && now < endOf(it);
        const when = it.until ? `${timeLabel(it.at)} – ${timeLabel(it.until)}` : `from ${timeLabel(it.at)}`;
        return (
          <Pressable
            key={`${it.kind}-${it.id}`}
            onPress={() => (it.kind === 'night' ? onNight(it.id) : onGig(it.id))}
            style={styles.onRow}
            accessibilityRole="button"
            accessibilityLabel={`${live ? 'Live now: ' : ''}${it.who || it.title}, ${dayLabel(it.at)}, ${when}`}
          >
            {i ? <Divider /> : null}
            <View style={styles.onInner}>
              <View style={styles.date}>
                <Text variant="caption" tone="secondary">
                  {new Date(it.at).toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}
                </Text>
                <Text variant="h2">{new Date(it.at).getDate()}</Text>
              </View>
              <View style={styles.flex}>
                {live ? (
                  <View style={styles.livePill}>
                    <LiveDot />
                    <Text variant="overline" style={styles.liveText}>
                      Live now
                    </Text>
                  </View>
                ) : null}
                <Text variant="bodyMedium" numberOfLines={1}>
                  {it.who || it.title}
                </Text>
                {it.who ? (
                  <Text variant="caption" tone="secondary" numberOfLines={1}>
                    {it.title}
                  </Text>
                ) : null}
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {`${dayLabel(it.at)}  ·  ${when}`}
                </Text>
                {it.meta || it.friends.length ? (
                  <View style={styles.metaRow}>
                    {it.friends.length ? <FriendStack friends={it.friends} size={20} /> : null}
                    {it.meta ? (
                      <Text variant="caption" tone="tertiary" numberOfLines={1}>
                        {it.meta}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
              {it.image ? <Image source={{ uri: it.image }} style={styles.thumb} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={it.image} /> : null}
            </View>
          </Pressable>
        );
      })}

      {going && going.total > 0 ? (
        <View style={styles.going}>
          <View style={styles.metaRow}>
            {going.friends.length ? <FriendStack friends={going.friends} size={28} /> : <Icon name="users" size={18} color={color.text.secondary} />}
            <Text variant="secondaryMedium" style={styles.flex} numberOfLines={2}>
              {goingLine(going.total, going.friends)}
            </Text>
          </View>
          {going.days.length > 1 ? (
            <View style={styles.days}>
              {going.days.slice(0, 7).map((d) => (
                <View key={d.day} style={styles.day}>
                  <Text variant="caption" tone="tertiary">
                    {dayLabel(`${d.day}T12:00:00`)}
                  </Text>
                  <Text variant="secondaryMedium">{d.count}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function goingLine(total: number, friends: FriendFace[]) {
  if (friends.length === 0) return `${total} ${total === 1 ? 'person has' : 'people have'} plans here soon`;
  const names = friends.slice(0, 2).map((f) => f.first_name);
  const others = total - names.length;
  return `${names.join(' and ')}${others > 0 ? ` and ${others} ${others === 1 ? 'other' : 'others'}` : ''} ${total === 1 ? 'is' : 'are'} going soon`;
}

function FriendStack({ friends, size }: { friends: FriendFace[]; size: number }) {
  return (
    <View style={styles.stack}>
      {friends.slice(0, 4).map((f, i) => (
        <View key={f.user_id} style={[styles.stackFace, { marginLeft: i ? -size * 0.3 : 0, borderRadius: size }]}>
          <PersonAvatar photo={f.photo} initial={f.first_name.slice(0, 1)} size={size} />
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  drop: {
    borderTopWidth: hairline,
    borderBottomWidth: hairline,
    borderColor: color.line.subtle,
  },
  dropHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
  },
  dropBody: {
    gap: space.lg,
    paddingBottom: space.lg,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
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
  section: {
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  menuGroup: {
    gap: space.sm,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  menuRail: {
    gap: space.sm,
  },
  menuPage: {
    width: 120,
    height: 160,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
  viewer: {
    flex: 1,
    backgroundColor: color.media.bg,
  },
  viewerPage: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  viewerTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: space.lg,
    paddingRight: space.sm,
  },
  viewerCount: {
    color: color.media.text,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginBottom: space.xs,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.state.live,
  },
  liveText: {
    color: color.state.live,
  },
  onRow: {
    gap: space.md,
  },
  onInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  date: {
    width: 44,
    alignItems: 'center',
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  going: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  days: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.lg,
  },
  day: {
    gap: space.xs,
  },
  stack: {
    flexDirection: 'row',
  },
  stackFace: {
    borderWidth: 2,
    borderColor: color.bg.canvas,
    overflow: 'hidden',
  },
}));
