import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
import { Icon, Text, color, font, radius, space, usePressScale, themedStyles } from '@/ui';
import { compact, price } from '@/features/explore/format';
import type { Artist } from '@/types/artists';

export function Stars({ rating, size = 12 }: { rating: number; size?: number }) {
  return (
    <View style={styles.stars} accessibilityLabel={`${rating.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" size={size} filled={rating >= i - 0.25} color={rating >= i - 0.25 ? color.text.primary : color.text.tertiary} />
      ))}
    </View>
  );
}

/** Artist card: photo, kind ribbon, name, what they play, rating and price from. */
export function ArtistCard({ artist, onPress, width }: { artist: Artist; onPress: () => void; width?: number }) {
  const press = usePressScale(0.97);
  return (
    <Animated.View style={[press.style, width ? { width } : styles.wide]}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${artist.stage_name}, ${artist.kind}`}>
        <View style={[styles.image, width ? { height: width * 1.15 } : styles.imageWide]}>
          <Image source={{ uri: artist.photos[0] }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          <LinearGradient colors={color.photoFade} locations={[0.4, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.ribbon}>
            <Text style={styles.ribbonText}>{artist.kind.toUpperCase()}</Text>
          </View>
          <View style={styles.imageText}>
            <View style={styles.nameRow}>
              <Text variant="h2" numberOfLines={1} style={styles.shrink}>
                {artist.stage_name}
              </Text>
              {artist.verified ? <Icon name="verified" size={16} filled color={color.accent.text} /> : null}
            </View>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {artist.tags.slice(0, 3).join(' · ')}
            </Text>
          </View>
        </View>
        <View style={styles.meta}>
          {artist.reviews_count ? (
            <>
              <Icon name="star" size={12} filled />
              <Text variant="caption">{artist.rating.toFixed(1)}</Text>
              <Text variant="caption" tone="tertiary">
                ({compact(artist.reviews_count)})
              </Text>
            </>
          ) : (
            <Text variant="caption" tone="tertiary">
              New on Stage
            </Text>
          )}
          <View style={styles.flex} />
          <Text variant="caption" tone="secondary">
            from <Text variant="secondaryMedium">{price(artist.price_from)}</Text>
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Next few weeks: days they don't take bookings, or are already booked, are struck through. */
export function AvailabilityChips({
  artist,
  days,
  value,
  onChange,
}: {
  artist: Artist;
  days: Date[];
  value: number | null;
  onChange?: (i: number) => void;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days} style={styles.rail}>
      {days.map((d, i) => {
        const free = artist.available_days.includes(d.getDay()) && !artist.booked_dates.includes(ymd(d));
        const on = value === i;
        return (
          <Pressable
            key={d.toISOString()}
            onPress={() => free && onChange?.(i)}
            disabled={!free || !onChange}
            style={[styles.day, on && styles.dayOn, !free && styles.dayOff]}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: !free }}
            accessibilityLabel={`${d.toDateString()}${free ? '' : ', unavailable'}`}
          >
            <Text variant="caption" tone={on ? 'onAccent' : 'tertiary'}>
              {DAY[d.getDay()]}
            </Text>
            <Text style={[styles.dayNum, on && styles.dayNumOn, !free && styles.dayNumOff]}>{d.getDate()}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const isFree = (artist: Artist, d: Date) => artist.available_days.includes(d.getDay()) && !artist.booked_dates.includes(ymd(d));

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
  },
  wide: {
    width: '100%',
  },
  image: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    justifyContent: 'flex-end',
  },
  imageWide: {
    height: 220,
  },
  ribbon: {
    position: 'absolute',
    top: 0,
    left: 0,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderBottomRightRadius: radius.xs,
    backgroundColor: color.accent.primary,
  },
  ribbonText: {
    fontFamily: font.sansBold,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.6,
    color: color.accent.on,
  },
  imageText: {
    padding: space.md,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingTop: space.sm,
  },
  rail: {
    flexGrow: 0,
  },
  days: {
    gap: space.sm,
  },
  day: {
    width: 48,
    paddingVertical: space.sm,
    alignItems: 'center',
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  dayOn: {
    backgroundColor: color.accent.primary,
  },
  dayOff: {
    opacity: 0.35,
  },
  dayNum: {
    fontFamily: font.displayBold,
    fontSize: 18,
    lineHeight: 22,
    color: color.text.primary,
  },
  dayNumOn: {
    color: color.accent.on,
  },
  dayNumOff: {
    textDecorationLine: 'line-through',
  },
}));
