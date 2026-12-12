import React, { useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { Divider, Icon, Tag, Text, color, hairline, radius, space, themedStyles } from '@/ui';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { dayLabel, price, timeLabel } from './format';
import type { FriendFace, LovedDish, MenuItem, VenueExtras, VenueGig, VenueKind } from '@/types/explore';

/**
 * Venue page: what to order (the club's own picks first, then what reviews rave about), the menu,
 * and what's on next with who's going. Each block hides itself when there's nothing real to show.
 */

// ─────────────────────────────────────────────────────────────
// Loved here
// ─────────────────────────────────────────────────────────────
export function LovedHere({ loved, menu, kind }: { loved: LovedDish[]; menu: MenuItem[]; kind: VenueKind }) {
  const picks = menu.filter((m) => m.signature).slice(0, 6);
  const fromReviews = loved.filter((d) => !picks.some((p) => p.name.toLowerCase() === d.name.toLowerCase()));
  if (picks.length === 0 && fromReviews.length === 0) return null;
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="tertiary">
        {kind === 'club' ? 'What to order' : 'Loved here'}
      </Text>
      {picks.map((p, i) => (
        <View key={p.id ?? `${p.name}-${i}`} style={styles.pick}>
          <Text variant="h2" style={styles.rank}>
            {i + 1}
          </Text>
          <View style={styles.flex}>
            <Text variant="bodyMedium">{p.name}</Text>
            {p.note ? (
              <Text variant="caption" tone="secondary" numberOfLines={2}>
                {p.note}
              </Text>
            ) : null}
          </View>
          {p.price !== null ? (
            <Text variant="secondary" tone="secondary">
              {price(p.price)}
            </Text>
          ) : null}
        </View>
      ))}
      {fromReviews.length ? (
        <View style={styles.dishes}>
          {fromReviews.map((d, i) => (
            <Tag key={d.name} label={d.mentions > 1 ? `${d.name} · ${d.mentions}` : d.name} tint={i === 0 && picks.length === 0 ? 'orange' : 'neutral'} icon={d.drink ? 'drink' : 'dining'} />
          ))}
        </View>
      ) : null}
      <Text variant="caption" tone="tertiary">
        {picks.length ? (fromReviews.length ? 'The venue’s picks, then what reviews mention most' : 'The venue’s picks') : 'Mentioned most in recent reviews'}
      </Text>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Menu
// ─────────────────────────────────────────────────────────────
const FOLDED = 8;

export function MenuBlock({ menu, menuUrl }: { menu: MenuItem[]; menuUrl?: string | null }) {
  const [open, setOpen] = useState(false);
  const sections = useMemo(() => {
    const ordered = [...menu.filter((m) => m.signature), ...menu.filter((m) => !m.signature)];
    const shown = open ? ordered : ordered.slice(0, FOLDED);
    const groups: { title: string; items: MenuItem[] }[] = [];
    for (const item of shown) {
      const title = item.signature ? 'Best sellers' : item.section || 'Menu';
      const g = groups.find((x) => x.title === title);
      if (g) g.items.push(item);
      else groups.push({ title, items: [item] });
    }
    return groups;
  }, [menu, open]);

  if (menu.length === 0) {
    if (!menuUrl) return null;
    return (
      <Pressable onPress={() => Linking.openURL(menuUrl)} style={styles.rowLink} accessibilityRole="link">
        <Icon name="dining" size={20} color={color.text.primary} />
        <Text variant="bodyMedium" style={styles.flex}>
          See the menu
        </Text>
        <Icon name="external" size={16} color={color.text.tertiary} />
      </Pressable>
    );
  }

  return (
    <View style={styles.section}>
      <Text variant="overline" tone="tertiary">
        Menu
      </Text>
      {sections.map((g) => (
        <View key={g.title} style={styles.menuGroup}>
          <Text variant="secondaryMedium" tone="secondary">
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
              {m.price !== null ? (
                <Text variant="secondary" tone="secondary">
                  {price(m.price)}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ))}
      {menu.length > FOLDED ? (
        <Pressable onPress={() => setOpen((x) => !x)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8}>
          <Text variant="secondaryMedium">{open ? 'Show less' : `Full menu · ${menu.length} items`}</Text>
        </Pressable>
      ) : null}
    </View>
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
  section: {
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  rank: {
    width: 24,
    color: color.text.tertiary,
  },
  dishes: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  rowLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.lg,
    borderTopWidth: hairline,
    borderBottomWidth: hairline,
    borderColor: color.line.subtle,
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
