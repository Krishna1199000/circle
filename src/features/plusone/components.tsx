import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
import { Avatar, Badge, Icon, Text, color, font, hairline, radius, space, usePressScale, themedStyles } from '@/ui';
import { dayLabel, price, timeLabel } from '@/features/explore/format';
import type { EntryPrices, PlusOnePerson, PlusOneRequest } from '@/types/plusone';

/** Couple · Stag · Ladies, side by side, so the saving is obvious. */
export function EntryPricesCard({ entry, compact }: { entry: EntryPrices; compact?: boolean }) {
  const cell = (label: string, value: number | null, highlight?: boolean) => (
    <View style={[styles.cell, highlight && styles.cellOn]}>
      <Text variant="caption" tone={highlight ? 'primary' : 'tertiary'}>
        {label}
      </Text>
      <Text style={[styles.price, value === null && styles.priceOff]}>{value === null ? 'No entry' : value === 0 ? 'Free' : price(value)}</Text>
    </View>
  );
  return (
    <View style={styles.entry}>
      <View style={styles.cells}>
        {cell('Couple', entry.couple, true)}
        {cell('Stag', entry.stag)}
        {cell('Ladies', entry.ladies)}
      </View>
      {entry.note && !compact ? (
        <Text variant="caption" tone="tertiary">
          {entry.note}
        </Text>
      ) : null}
    </View>
  );
}

/** First letter, age, vibe and badges: all you see before you pick someone. */
export function PersonLine({ person, right, size = 48 }: { person: PlusOnePerson; right?: React.ReactNode; size?: number }) {
  return (
    <View style={styles.person}>
      <Avatar size={size} uri={person.photo} initial={person.name} />
      <View style={styles.flex}>
        <Text variant="title">
          {person.name}
          {person.age ? <Text variant="title" tone="secondary">{`, ${person.age}`}</Text> : null}
        </Text>
        <View style={styles.meta}>
          <Text variant="caption" tone="live">
            {person.vibe}% vibe
          </Text>
          {person.badges.slice(0, 3).map((b) => (
            <Badge key={b.id} badge={b} size="mini" />
          ))}
        </View>
      </View>
      {right}
    </View>
  );
}

export const savesLabel = (r: PlusOneRequest) =>
  r.venue.entry.stag === null ? 'Couples only at the door' : r.saves > 0 ? `Saves ${price(r.saves)} each` : 'Same price as stag';

/** A request on the board: the club, when, who's asking (first letter), what you'd save. */
export function PlusOneCard({ req, onPress, width }: { req: PlusOneRequest; onPress: () => void; width?: number }) {
  const press = usePressScale(0.97);
  return (
    <Animated.View style={[press.style, width ? { width } : styles.wide]}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${req.host.name} needs a plus one at ${req.venue.name}`}>
        <View style={styles.image}>
          <Image source={{ uri: req.venue.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          <LinearGradient colors={color.photoFade} locations={[0.3, 1]} style={StyleSheet.absoluteFill} />
          <View style={styles.ribbon}>
            <Text style={styles.ribbonText}>{req.status === 'matched' ? 'MATCHED' : '+1 NEEDED'}</Text>
          </View>
          <View style={styles.when}>
            <Icon name="clock" size={12} />
            <Text variant="caption">
              {dayLabel(req.starts_at)} · {timeLabel(req.starts_at)}
            </Text>
          </View>
          <View style={styles.imageText}>
            <Text variant="h2" numberOfLines={1}>
              {req.venue.name}
            </Text>
            <Text variant="caption" tone="secondary">
              {req.venue.area}
            </Text>
          </View>
        </View>
        <View style={styles.body}>
          <PersonLine person={req.host} size={40} />
          <View style={styles.footer}>
            <Text variant="caption" tone="live" style={styles.flex}>
              {savesLabel(req)}
            </Text>
            <Text variant="caption" tone="tertiary">
              {req.volunteer_count} in
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  entry: {
    gap: space.sm,
  },
  cells: {
    flexDirection: 'row',
    gap: space.sm,
  },
  cell: {
    flex: 1,
    padding: space.md,
    gap: 2,
    borderRadius: radius.sm,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  cellOn: {
    borderColor: color.state.live,
  },
  price: {
    fontFamily: font.displayBold,
    fontSize: 18,
    lineHeight: 22,
    color: color.text.primary,
  },
  priceOff: {
    color: color.accent.text,
    fontSize: 15,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: 2,
  },
  wide: {
    width: '100%',
  },
  image: {
    height: 150,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    justifyContent: 'flex-end',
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
  when: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: color.fill.onPhoto,
  },
  imageText: {
    padding: space.md,
  },
  body: {
    paddingTop: space.md,
    gap: space.sm,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
}));
