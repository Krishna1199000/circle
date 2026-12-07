import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { OnMedia, Tag, Tap, Text, color, font, radius, space, themedStyles } from '@/ui';
import { dayLabel, price, timeLabel } from '@/features/explore/format';
import type { CircleEvent } from '@/types/social';

export function statusTag(e: CircleEvent) {
  switch (e.status) {
    case 'applied':
      return <Tag label="Applied · curating" tint="media" icon="hourglass" />;
    case 'confirmed':
      return <Tag label="You're in" tint="accent" icon="checkCircle" />;
    case 'waitlist':
      return <Tag label="Waitlist" tint="media" />;
    case 'attended':
      return <Tag label={e.sparks_open ? 'Pick your sparks' : 'You were there'} tint="accent" icon="sparkle" />;
    default:
      return <Tag label={`${e.applied} applied`} tint="media" icon="fire" />;
  }
}

/** A Circle Presents night: a tall photo card with the series, title, date and your status. */
export function CircleEventCard({ e, onPress, width = 280 }: { e: CircleEvent; onPress: () => void; width?: number }) {
  return (
    <Tap onPress={onPress} style={[styles.card, { width, height: width * 1.3 }]} accessibilityRole="button" accessibilityLabel={`${e.series}: ${e.title}`}>
      <Image source={{ uri: e.image }} style={styles.fill} contentFit="cover" transition={300} />
      <LinearGradient colors={color.media.fade} locations={[0.3, 1]} style={styles.fill} />
      <OnMedia>
        <View style={styles.top}>{statusTag(e)}</View>
        <View style={styles.bottom}>
          <Text style={styles.series}>{e.series}</Text>
          <Text style={styles.title} numberOfLines={2}>
            {e.title}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {dayLabel(e.starts_at)} · {timeLabel(e.starts_at)} · {e.area} · {price(e.price)}
          </Text>
        </View>
      </OnMedia>
    </Tap>
  );
}

const styles = themedStyles(() => ({
  card: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  top: {
    padding: space.md,
    flexDirection: 'row',
  },
  bottom: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.lg,
    gap: 4,
  },
  series: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: color.accent.text,
  },
  title: {
    fontFamily: font.black,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: color.media.text,
  },
}));
