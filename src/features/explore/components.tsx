import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Rect } from 'react-native-svg';
import { Avatar, Icon, type IconName, Text, categoryTint, color, font, hairline, lift, radius, screenPadding, space, usePressScale, themedStyles, MediaView, EasedGradient } from '@/ui';
import { haptics } from '@/lib/haptics';
import { compact, dayLabel, distance, fromPrice, listenersLabel, price, timeLabel } from './format';
import type { Artist, Crowd, EventItem, Face, HouseParty, Movie, Package, Venue, Verdict } from '@/types/explore';

// ─────────────────────────────────────────────────────────────
// Section header + horizontal rail
// ─────────────────────────────────────────────────────────────
export function SectionHeader({ title, caption, action, onAction }: { title: string; caption?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.flex}>
        <Text variant="h2">{title}</Text>
        {caption ? (
          <Text variant="caption" tone="tertiary">
            {caption}
          </Text>
        ) : null}
      </View>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={space.sm} accessibilityRole="button" style={styles.sectionAction}>
          <Text variant="secondaryMedium" tone="accent">
            {action}
          </Text>
          <Icon name="chevron" size={14} color={color.accent.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Rail({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.rail} contentContainerStyle={styles.railContent}>
      {children}
    </ScrollView>
  );
}

function PressCard({ onPress, label, style, children }: { onPress: () => void; label: string; style?: object; children: React.ReactNode }) {
  const press = usePressScale(0.98);
  return (
    <Animated.View style={[press.style, style]}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={label}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────────
// Crowd: faces, donut, age bands
// ─────────────────────────────────────────────────────────────
export function Faces({ faces, size = 26, max = 5 }: { faces: Face[]; size?: number; max?: number }) {
  return (
    <View style={styles.faces}>
      {faces.slice(0, max).map((f, i) => (
        <View key={f.id} style={[styles.face, { marginLeft: i === 0 ? 0 : -size * 0.32, borderRadius: size }]}>
          <Avatar size={size} uri={f.photo} initial={f.name} accessibilityLabel={f.name} />
        </View>
      ))}
    </View>
  );
}

export function CrowdLine({ crowd }: { crowd: Crowd }) {
  return (
    <View style={styles.crowdLine}>
      <Faces faces={crowd.faces} />
      <Text variant="caption" tone="secondary" style={styles.flex} numberOfLines={1}>
        {compact(crowd.going)} going
        {crowd.circle_going > 0 ? `  ·  ${crowd.circle_going} from your Circle` : ''}
      </Text>
    </View>
  );
}

export function Donut({ value, size = 96, label, caption }: { value: number; size?: number; label: string; caption: string }) {
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={styles.donutWrap} accessible accessibilityLabel={`${label} ${caption}`}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={styles.rotate}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={color.line.strong} strokeWidth={stroke} fill="none" />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={color.text.primary}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${c * value} ${c}`}
            strokeLinecap="round"
          />
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Text style={styles.donutValue}>{label}</Text>
        </View>
      </View>
      <Text variant="caption" tone="tertiary" align="center">
        {caption}
      </Text>
    </View>
  );
}

export function Bars({ items }: { items: { label: string; value: number }[] }) {
  return (
    <View style={styles.bars}>
      {items.map((i) => (
        <View key={i.label} style={styles.barRow}>
          <Text variant="caption" tone="secondary" style={styles.barLabel}>
            {i.label}
          </Text>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${Math.round(i.value * 100)}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// "Circle says": is it worth going?
// ─────────────────────────────────────────────────────────────
export function VerdictBlock({ verdict }: { verdict: Verdict }) {
  return (
    <View style={styles.verdict}>
      <Text variant="overline" tone="tertiary">
        Circle says
      </Text>
      <View style={styles.verdictTop}>
        <Text style={styles.verdictScore}>{verdict.score.toFixed(1)}</Text>
        <View>
          <Text variant="h2">{verdict.label}</Text>
          <Text variant="caption" tone="tertiary">
            out of 10, for you
          </Text>
        </View>
      </View>
      {verdict.reasons.map((r) => (
        <View key={r} style={styles.reason}>
          <Icon name="check" size={14} color={color.text.secondary} />
          <Text variant="secondary" tone="secondary" style={styles.flex}>
            {r}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Cards
// ─────────────────────────────────────────────────────────────
const PLACE_ICON: Record<string, IconName> = { club: 'drink', restaurant: 'dining', outdoor: 'sports', celebration: 'confetti' };

/** Stands in for a place's photo when Google has none: the kind's sticker colour and icon. */
export function PlacePlaceholder({ kind, size = 32 }: { kind: string; size?: number }) {
  const tint = categoryTint(kind === 'celebration' ? 'party' : kind);
  return (
    <View style={[StyleSheet.absoluteFill, styles.placeholder, { backgroundColor: tint.bg }]}>
      <Icon name={PLACE_ICON[kind] ?? 'pin'} size={size} color={tint.fg} />
    </View>
  );
}

export function VenueCard({ venue, onPress, wide }: { venue: Venue; onPress: () => void; wide?: boolean }) {
  const meta = [venue.area, distance(venue.distance_km), venue.price_label].filter(Boolean).join('  ·  ');
  return (
    <PressCard onPress={onPress} label={venue.name} style={wide ? styles.wideCard : styles.venueCard}>
      <View style={[styles.cardImage, wide ? styles.wideImage : styles.venueImage]}>
        {venue.image ? (
          <Image source={{ uri: venue.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        ) : (
          <PlacePlaceholder kind={venue.kind} />
        )}
        {venue.tonight ? (
          <MediaView style={styles.imageTag}>
            <Text variant="overline">{venue.tonight.genre}</Text>
          </MediaView>
        ) : venue.trending || (venue.circle_heat ?? 0) >= 3 ? (
          <MediaView style={styles.imageTag}>
            <Text variant="overline">{(venue.circle_heat ?? 0) >= 3 ? 'Busy on Circle' : 'Trending'}</Text>
          </MediaView>
        ) : null}
      </View>
      <View style={styles.cardBody}>
        <View style={styles.titleRow}>
          <Text variant="bodyMedium" numberOfLines={1} style={styles.flex}>
            {venue.name}
          </Text>
          {venue.rating > 0 ? (
            <View style={styles.rating}>
              <Icon name="star" size={12} color={color.text.secondary} filled />
              <Text variant="caption" tone="secondary">
                {venue.rating.toFixed(1)}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {meta}
        </Text>
        {venue.discount ? (
          <View style={styles.discount}>
            <Icon name="percent" size={12} color={color.text.primary} />
            <Text variant="caption" numberOfLines={1}>
              {venue.discount}
            </Text>
          </View>
        ) : venue.tonight ? (
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            Tonight: {venue.tonight.artist} · {venue.tonight.starts}
          </Text>
        ) : venue.hours ? (
          <View style={styles.discount}>
            {venue.open_now ? <View style={styles.openDot} /> : null}
            <Text variant="caption" tone={venue.open_now ? 'secondary' : 'tertiary'} numberOfLines={1}>
              {venue.open_now ? 'Open now' : 'Closed now'} · {venue.hours}
            </Text>
          </View>
        ) : null}
        {wide && venue.crowd ? <CrowdLine crowd={venue.crowd} /> : null}
      </View>
    </PressCard>
  );
}

export function EventCard({ event, onPress, wide }: { event: EventItem; onPress: () => void; wide?: boolean }) {
  const place = [event.venue_name, event.city_label ?? (event.distance_km === null ? event.city : event.area)].filter(Boolean).join(', ');
  return (
    <PressCard onPress={onPress} label={event.title} style={wide ? styles.wideCard : styles.eventCard}>
      <View style={[styles.cardImage, wide ? styles.wideImage : styles.eventImage]}>
        <Image source={{ uri: event.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        <DateBadge iso={event.starts_at} />
        {event.rank ? (
          <MediaView style={styles.fastTag}>
            <Icon name="chart" size={12} />
            <Text variant="overline">#{event.rank} on the charts</Text>
          </MediaView>
        ) : event.selling_fast ? (
          <MediaView style={styles.fastTag}>
            <Icon name="fire" size={12} />
            <Text variant="overline">Selling fast</Text>
          </MediaView>
        ) : null}
      </View>
      <View style={styles.cardBody}>
        <Text variant="title" numberOfLines={wide ? 2 : 1}>
          {event.title}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {event.rank && event.artist && !event.title.toLowerCase().includes(event.artist.toLowerCase()) ? `${event.artist}  ·  ` : ''}
          {place}  ·  {timeLabel(event.starts_at)}
        </Text>
        <View style={styles.titleRow}>
          {event.crowd.faces.length ? <Faces faces={event.crowd.faces} size={22} max={3} /> : null}
          <Text variant="caption" tone="secondary" style={styles.flex} numberOfLines={1}>
            {event.crowd.going > 0 ? `+${compact(event.crowd.going)} going` : fromPrice(event)}
          </Text>
        </View>
      </View>
    </PressCard>
  );
}

/** SAT / 20 / DEC, stacked on a dark tile in the photo's corner. */
export function DateBadge({ iso }: { iso: string }) {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase();
  const month = d.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase();
  return (
    <MediaView style={styles.dateTag} accessibilityLabel={dayLabel(iso)}>
      <Text variant="overline" style={styles.dateSmall}>
        {day}
      </Text>
      <Text numeric style={styles.dateBig}>
        {d.getDate()}
      </Text>
      <Text variant="overline" style={styles.dateSmall}>
        {month}
      </Text>
    </MediaView>
  );
}

/** Poster card: in theatres / coming soon */
export function MovieCard({ movie, onPress, soon, width }: { movie: Movie; onPress: () => void; soon?: boolean; width?: number }) {
  const meta = soon && movie.release_date
    ? new Date(movie.release_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : [movie.language, movie.genres[0]].filter(Boolean).join(' · ');
  return (
    <PressCard onPress={onPress} label={movie.title} style={width ? { width } : styles.movieCard}>
      <View style={[styles.cardImage, styles.movieImage]}>
        <Image source={{ uri: movie.poster }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        {movie.rating && !soon ? (
          <MediaView style={styles.dateTag}>
            <View style={styles.rating}>
              <Icon name="star" size={11} filled />
              <Text variant="overline">{movie.rating.toFixed(1)}</Text>
            </View>
          </MediaView>
        ) : null}
      </View>
      <View style={styles.cardBody}>
        <Text variant="secondaryMedium" numberOfLines={1}>
          {movie.title}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {meta}
        </Text>
      </View>
    </PressCard>
  );
}

/** Trending artist: photo, chart position, their biggest song right now */
export function ArtistCard({ artist, onPress }: { artist: Artist; onPress: () => void }) {
  const line = listenersLabel(artist.monthly_listeners, true) ?? artist.top_song;
  return (
    <PressCard onPress={onPress} label={`${artist.name}, number ${artist.rank} on the charts`} style={styles.artistCard}>
      <View style={styles.artistImage}>
        <Image source={{ uri: artist.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
      </View>
      <View style={styles.artistBody}>
        <Text variant="overline" tone="tertiary">
          #{artist.rank}
        </Text>
        <Text variant="secondaryMedium" numberOfLines={1} align="center">
          {artist.name}
        </Text>
        {line ? (
          <Text variant="caption" tone="tertiary" numberOfLines={1} align="center">
            {line}
          </Text>
        ) : null}
      </View>
    </PressCard>
  );
}

export function PartyCard({ party, onPress, wide }: { party: HouseParty; onPress: () => void; wide?: boolean }) {
  return (
    <PressCard onPress={onPress} label={party.title} style={wide ? styles.wideCard : styles.eventCard}>
      <View style={[styles.cardImage, wide ? styles.wideImage : styles.eventImage]}>
        <Image source={{ uri: party.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        <EasedGradient colors={color.photoFade} style={styles.fade} pointerEvents="none" />
        <MediaView style={styles.dateTag}>
          <Text variant="overline">{dayLabel(party.starts_at)}</Text>
        </MediaView>
        <View style={styles.onImage}>
          <Text variant="h2" numberOfLines={2}>
            {party.title}
          </Text>
        </View>
      </View>
      <View style={styles.cardBody}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {party.hosted_by_me ? 'Hosted by you' : `Hosted by ${party.host.name}`}  ·  {party.area}
        </Text>
        <View style={styles.titleRow}>
          <Text variant="secondaryMedium" style={styles.flex}>
            {party.entry ? price(party.entry) : 'Free'}  ·  {party.going}/{party.capacity}
          </Text>
          {party.my_status !== 'none' ? (
            <Text variant="caption" tone="secondary">
              {party.my_status === 'going' ? 'You’re going' : 'Requested'}
            </Text>
          ) : null}
        </View>
      </View>
    </PressCard>
  );
}

// ─────────────────────────────────────────────────────────────
// Booking controls
// ─────────────────────────────────────────────────────────────
export function DateChips({ days, value, onChange }: { days: Date[]; value: number; onChange: (i: number) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {days.map((d, i) => {
        const active = i === value;
        return (
          <Pressable
            key={d.toISOString()}
            onPress={() => {
              haptics.selection();
              onChange(i);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={[styles.dateChip, active && styles.chipActive]}
          >
            <Text variant="overline" tone={active ? 'onAccent' : 'tertiary'}>
              {i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' })}
            </Text>
            <Text style={[styles.dateNum, { color: active ? color.accent.on : color.text.primary }]}>{d.getDate()}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SlotChips({ slots, value, onChange }: { slots: string[]; value: string | null; onChange: (s: string) => void }) {
  return (
    <View style={styles.slotWrap}>
      {slots.map((s) => {
        const active = s === value;
        return (
          <Pressable
            key={s}
            onPress={() => {
              haptics.selection();
              onChange(s);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={[styles.slot, active && styles.chipActive]}
          >
            <Text variant="caption" tone={active ? 'onAccent' : 'primary'}>
              {s}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({
  value,
  min = 1,
  max = 20,
  increment = 1,
  onChange,
  label,
}: {
  value: number;
  min?: number;
  max?: number;
  increment?: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const step = (d: number) => {
    const next = Math.max(min, Math.min(max, value + d * increment));
    if (next !== value) haptics.selection();
    onChange(next);
  };
  return (
    <View style={styles.stepper}>
      <Text variant="body" style={styles.flex}>
        {label}
      </Text>
      <Pressable onPress={() => step(-1)} disabled={value <= min} style={[styles.stepBtn, value <= min && styles.dim]} accessibilityLabel="Fewer">
        <Icon name="minus" size={16} />
      </Pressable>
      <Text style={styles.stepValue} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <Pressable onPress={() => step(1)} disabled={value >= max} style={[styles.stepBtn, value >= max && styles.dim]} accessibilityLabel="More">
        <Icon name="plus" size={16} />
      </Pressable>
    </View>
  );
}

export function PackageOption({ pkg, selected, onPress }: { pkg: Package; selected: boolean; onPress: () => void }) {
  const per = pkg.per === 'person' ? ' / person' : pkg.per === 'ticket' ? ' / ticket' : pkg.per === 'slot' ? ' / hour' : '';
  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={[styles.pkg, selected && styles.pkgActive]}
    >
      <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
      <View style={styles.flex}>
        <Text variant="bodyMedium">{pkg.name}</Text>
        <Text variant="caption" tone="tertiary">
          {pkg.description}
        </Text>
      </View>
      <Text variant="secondaryMedium">
        {price(pkg.price)}
        <Text variant="caption" tone="tertiary">
          {per}
        </Text>
      </Text>
    </Pressable>
  );
}

// ─────────────────────────────────────────────────────────────
// Ticket pattern (visual only; the booking code underneath is what the door checks)
// ─────────────────────────────────────────────────────────────
export function TicketPattern({ value, size = 168 }: { value: string; size?: number }) {
  const cells = 21;
  const cell = size / cells;
  const bits = useMemo(() => {
    let h = 2166136261;
    const out: boolean[] = [];
    for (let i = 0; i < cells * cells; i++) {
      h ^= value.charCodeAt(i % value.length) + i;
      h = Math.imul(h, 16777619);
      out.push((h >>> 0) % 3 === 0);
    }
    return out;
  }, [value]);
  const finder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= cells - 7 && y < 7) || (x < 7 && y >= cells - 7);

  return (
    <Svg width={size} height={size} accessibilityLabel="Booking pass">
      <Rect width={size} height={size} fill={color.text.primary} rx={radius.sm} />
      {bits.map((on, i) => {
        const x = i % cells;
        const y = Math.floor(i / cells);
        if (finder(x, y) || !on) return null;
        return <Rect key={i} x={x * cell} y={y * cell} width={cell} height={cell} fill={color.bg.base} />;
      })}
      {[
        [0, 0],
        [cells - 7, 0],
        [0, cells - 7],
      ].map(([fx, fy]) => (
        <React.Fragment key={`${fx}-${fy}`}>
          <Rect x={(fx + 0.5) * cell} y={(fy + 0.5) * cell} width={6 * cell} height={6 * cell} fill="none" stroke={color.bg.base} strokeWidth={cell} />
          <Rect x={(fx + 2) * cell} y={(fy + 2) * cell} width={3 * cell} height={3 * cell} fill={color.bg.base} />
        </React.Fragment>
      ))}
    </Svg>
  );
}

const CARD_W = 240;
const EVENT_W = 280;
const MOVIE_W = 136;
const ARTIST_W = 128;

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: {
    opacity: 0.35,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: screenPadding,
    marginBottom: space.lg,
    gap: space.md,
  },
  sectionAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 32,
  },
  rail: {
    flexGrow: 0,
  },
  railContent: {
    paddingHorizontal: screenPadding,
    // Room for the cards' shadows, which a horizontal scroller would otherwise clip
    paddingTop: space.xs,
    paddingBottom: space.lg,
    gap: space.md + space.xs,
  },
  // White cards lifted off the cream page; the photo fills the top, text sits below on white
  venueCard: {
    width: CARD_W,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    ...lift(1),
  },
  eventCard: {
    width: EVENT_W,
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    ...lift(1),
  },
  wideCard: {
    width: '100%',
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    ...lift(1),
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  movieCard: {
    width: MOVIE_W,
  },
  movieImage: {
    width: MOVIE_W,
    height: MOVIE_W * 1.5,
  },
  artistCard: {
    width: ARTIST_W,
    alignItems: 'center',
  },
  artistImage: {
    width: ARTIST_W,
    height: ARTIST_W,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  artistBody: {
    alignItems: 'center',
    paddingTop: space.md,
    gap: 2,
    width: ARTIST_W,
  },
  openDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.state.live,
  },
  cardImage: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.fill.secondary,
  },
  venueImage: {
    width: CARD_W,
    height: CARD_W * 0.75,
  },
  eventImage: {
    width: EVENT_W,
    height: EVENT_W * 0.72,
  },
  wideImage: {
    width: '100%',
    aspectRatio: 16 / 10,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '65%',
  },
  imageTag: {
    position: 'absolute',
    left: space.md,
    top: space.md,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  dateTag: {
    position: 'absolute',
    left: space.md,
    top: space.md,
    minWidth: 44,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs + 2,
    borderRadius: radius.xs + 2,
    alignItems: 'center',
    backgroundColor: color.media.scrim,
  },
  dateSmall: {
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.8,
  },
  dateBig: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 26,
  },
  fastTag: {
    position: 'absolute',
    right: space.md,
    top: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  onImage: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.md,
  },
  cardBody: {
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
    gap: space.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  discount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  faces: {
    flexDirection: 'row',
  },
  face: {
    borderWidth: 2,
    borderColor: color.bg.base,
  },
  crowdLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  donutWrap: {
    alignItems: 'center',
    gap: space.sm,
  },
  rotate: {
    transform: [{ rotate: '-90deg' }],
  },
  donutValue: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
    color: color.text.primary,
  },
  bars: {
    gap: space.md,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  barLabel: {
    width: 96,
  },
  barTrack: {
    flex: 1,
    height: 2,
    borderRadius: radius.full,
    backgroundColor: color.line.subtle,
    overflow: 'hidden',
  },
  barFill: {
    height: 2,
    backgroundColor: color.text.primary,
  },
  verdict: {
    borderTopWidth: hairline,
    borderBottomWidth: hairline,
    borderColor: color.line.subtle,
    paddingVertical: space.xl,
    gap: space.md,
  },
  verdictTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  verdictScore: {
    fontFamily: font.display,
    fontSize: 40,
    lineHeight: 48,
    color: color.text.primary,
  },
  reason: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  chipRow: {
    gap: space.sm,
  },
  dateChip: {
    width: 56,
    paddingVertical: space.md,
    borderRadius: radius.sm,
    borderWidth: hairline,
    borderColor: color.line.strong,
    alignItems: 'center',
    gap: space.xs,
  },
  chipActive: {
    backgroundColor: color.accent.primary,
    borderColor: color.text.primary,
  },
  dateNum: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
  },
  slotWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  slot: {
    paddingHorizontal: space.md,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    borderWidth: hairline,
    borderColor: color.line.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    minWidth: 28,
    textAlign: 'center',
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
    color: color.text.primary,
  },
  pkg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.sm,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  pkgActive: {
    borderColor: color.text.secondary,
    backgroundColor: color.bg.raised,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.line.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderColor: color.text.primary,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
}));
