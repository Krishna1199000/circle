import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated from 'react-native-reanimated';
import { EasedGradient, Icon, MediaView, Text, color, font, lift, radius, space, themedStyles, usePressScale } from '@/ui';
import { Faces } from '@/features/explore/components';
import { compact } from '@/features/explore/format';
import type { EventItem } from '@/types/explore';

/** The one big night to know about: full-bleed photo, title, when and what, a soft "View event" pill. */
export function FeaturedEvent({ event, onPress }: { event: EventItem; onPress: () => void }) {
  const press = usePressScale(0.98);
  const when = new Date(event.starts_at).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const where = event.city_label ?? event.city;
  return (
    <Animated.View style={[styles.shadow, press.style]}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`Featured: ${event.title}, ${when}`} style={styles.card}>
        <Image source={{ uri: event.image }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        <EasedGradient colors={color.media.heavyFade} style={styles.fade} pointerEvents="none" />
        <MediaView style={styles.content}>
          <View style={styles.pill}>
            <View style={styles.dot} />
            <Text variant="caption">Featured</Text>
          </View>
          <View style={styles.bottom}>
            <Text style={styles.title} numberOfLines={2}>
              {event.title}
            </Text>
            <View style={styles.meta}>
              <Icon name="calendar" size={16} />
              <Text variant="secondary" numberOfLines={1}>
                {[where, when].filter(Boolean).join(' â€¢ ')}
              </Text>
            </View>
            {event.genre ? (
              <View style={styles.meta}>
                <Icon name="music" size={16} />
                <Text variant="secondary" numberOfLines={1}>
                  {event.genre}
                </Text>
              </View>
            ) : null}
            <View style={styles.footer}>
              <View style={styles.cta}>
                <Text variant="secondaryMedium" style={styles.ctaText}>
                  View event
                </Text>
                <Icon name="chevron" size={14} color={color.accent.onPill} />
              </View>
              {event.crowd.going > 0 ? (
                <View style={styles.going}>
                  <Faces faces={event.crowd.faces} size={26} max={3} />
                  <Text variant="secondaryMedium">+{compact(event.crowd.going)}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </MediaView>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  shadow: {
    borderRadius: radius.xl,
    ...lift(2),
  },
  card: {
    height: 340,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '75%',
  },
  content: {
    flex: 1,
    padding: space.lg + space.xs,
    justifyContent: 'space-between',
  },
  pill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs + 2,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line.onPhoto,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: color.media.text,
  },
  bottom: {
    gap: space.sm,
  },
  title: {
    fontFamily: font.black,
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -0.5,
    textTransform: 'uppercase',
    color: color.media.text,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  footer: {
    marginTop: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    height: 44,
    paddingHorizontal: space.lg + space.xs,
    borderRadius: radius.full,
    backgroundColor: color.accent.pill,
  },
  ctaText: {
    color: color.accent.onPill,
  },
  going: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
}));
