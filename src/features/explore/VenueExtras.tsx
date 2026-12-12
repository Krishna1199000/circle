import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Avatar, Divider, Icon, Text, color, hairline, radius, space, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { dayLabel, price, timeLabel } from './format';
import type { FriendFace, LovedDish, MenuItem, PlaceReview, VenueExtras, VenueGig, VenueKind } from '@/types/explore';

/**
 * Venue page: what to order (the club's own picks first, then what reviews rave about), the menu,
 * and what's on next with who's going. Each block hides itself when there's nothing real to show.
 */

// ─────────────────────────────────────────────────────────────
// Dropdowns: Menu and Reviews open in place, one tap
// ─────────────────────────────────────────────────────────────
export function Dropdown({ title, meta, children }: { title: string; meta?: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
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

/**
 * The menu with prices when the venue has put it on Circle; otherwise what's popular there (from
 * reviews) and a link to the full menu on Google Maps, where restaurants post their menu photos.
 */
export function MenuDropdown({ menu, loved, kind, menuUrl, mapsUrl }: { menu: MenuItem[]; loved: LovedDish[]; kind: VenueKind; menuUrl?: string | null; mapsUrl?: string | null }) {
  const link = menuUrl ?? mapsUrl ?? null;
  if (!menu.length && !loved.length && !link) return null;
  const meta = menu.length
    ? `${menu.length} ${menu.length === 1 ? 'item' : 'items'} with prices`
    : loved.length
      ? `Popular: ${loved.slice(0, 2).map((d) => d.name).join(', ')}`
      : 'See what they serve';
  return (
    <Dropdown title={kind === 'club' ? 'Menu & drinks' : 'Menu'} meta={meta}>
      {menu.length ? (
        <MenuRows items={menu} />
      ) : loved.length ? (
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
      {link ? (
        <Pressable onPress={() => Linking.openURL(link)} style={styles.linkRow} accessibilityRole="link">
          <Text variant="secondaryMedium" style={styles.flex}>
            {menu.length ? 'Full menu online' : 'Full menu and prices'}
          </Text>
          <Icon name="external" size={16} color={color.text.tertiary} />
        </Pressable>
      ) : null}
    </Dropdown>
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
// What's on + who's going
// ─────────────────────────────────────────────────────────────
type Upcoming =
  | { kind: 'night'; id: string; at: string; title: string; who: string; image: string | null; meta: string; friends: FriendFace[] }
  | { kind: 'gig'; id: string; at: string; title: string; who: string; image: string | null; meta: string; friends: FriendFace[] };

export function WhatsOn({
  extras,
  gigs,
  onNight,
  onGig,
}: {
  extras: VenueExtras | undefined;
  gigs: VenueGig[];
  onNight: (id: string) => void;
  onGig: (id: string) => void;
}) {
  const items = useMemo<Upcoming[]>(() => {
    const nights: Upcoming[] = (extras?.nights ?? []).map((n) => ({
      kind: 'night',
      id: n.id,
      at: n.starts_at,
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
      title: g.title,
      who: g.artist ?? '',
      image: g.image || null,
      meta: g.genre ?? '',
      friends: [],
    }));
    return [...nights, ...known].sort((a, b) => (a.at < b.at ? -1 : 1)).slice(0, 8);
  }, [extras?.nights, gigs]);

  const going = extras?.going;
  if (items.length === 0 && !going?.total) return null;

  return (
    <View style={styles.section}>
      <Text variant="overline" tone="tertiary">
        What’s on
      </Text>
      {items.map((it, i) => (
        <Pressable
          key={`${it.kind}-${it.id}`}
          onPress={() => (it.kind === 'night' ? onNight(it.id) : onGig(it.id))}
          style={styles.onRow}
          accessibilityRole="button"
          accessibilityLabel={`${it.title}, ${dayLabel(it.at)}`}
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
              <Text variant="bodyMedium" numberOfLines={1}>
                {it.title}
              </Text>
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                {[it.who, `${dayLabel(it.at)} · ${timeLabel(it.at)}`].filter(Boolean).join('  ·  ')}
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
            {it.image ? <Image source={{ uri: it.image }} style={styles.thumb} contentFit="cover" transition={200} /> : null}
          </View>
        </Pressable>
      ))}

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
