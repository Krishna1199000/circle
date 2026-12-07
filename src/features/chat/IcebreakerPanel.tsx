import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { Icon, IconButton, Skeleton, Text, color, font, radius, screenPadding, space, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { useIcebreakers } from '@/features/social/api';

/**
 * For two people who don't text first: things you have in common, openers written for you,
 * a this-or-that game, and a one-tap wave. Everything sends in a single tap.
 */
export function IcebreakerPanel({
  otherId,
  name,
  onSend,
  onShare,
  onClose,
}: {
  otherId: string;
  name: string;
  onSend: (text: string) => void;
  onShare: (payload: string) => void;
  onClose?: () => void;
}) {
  const reduce = useReducedMotion();
  const ice = useIcebreakers(otherId);
  const tap = (fn: () => void) => () => {
    haptics.light();
    fn();
  };

  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.springify().damping(18)} exiting={FadeOut.duration(150)} style={styles.panel}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="title">break the ice 🧊</Text>
          <Text variant="caption" tone="tertiary">
            shy? same. pick one, it sends in one tap
          </Text>
        </View>
        {onClose ? <IconButton name="close" size={18} onPress={onClose} accessibilityLabel="Hide icebreakers" tint={color.text.secondary} /> : null}
      </View>

      {ice.isPending ? (
        <View style={styles.pad}>
          <Skeleton height={36} corner={radius.full} />
          <Skeleton height={36} corner={radius.full} width="70%" />
        </View>
      ) : ice.data ? (
        <>
          {ice.data.common.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
              {ice.data.common.map((c) => (
                <View key={c} style={styles.common}>
                  <Icon name="sparkle" size={12} color={color.accent.text} filled />
                  <Text style={styles.commonText} tone="accent">
                    {c}
                  </Text>
                </View>
              ))}
            </ScrollView>
          ) : null}

          <View style={styles.openers}>
            {ice.data.openers.map((o) => (
              <Pressable key={o} onPress={tap(() => onSend(o))} style={styles.opener} accessibilityRole="button" accessibilityLabel={`Send: ${o}`}>
                <Text variant="secondary" style={styles.flex}>
                  {o}
                </Text>
                <Icon name="send" size={16} color={color.text.secondary} />
              </Pressable>
            ))}
          </View>

          <Text variant="overline" tone="tertiary" style={styles.label}>
            Play this or that
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {ice.data.games.map((g) => (
              <Pressable key={g.id} onPress={tap(() => onShare(`tot:${g.id}`))} style={styles.game} accessibilityRole="button" accessibilityLabel={`${g.a} or ${g.b}`}>
                <Text style={styles.gameText}>{g.a}</Text>
                <Text style={styles.or} tone="tertiary">
                  or
                </Text>
                <Text style={styles.gameText}>{g.b}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.quick}>
            <Pressable onPress={tap(() => onShare('wave'))} style={[styles.quickBtn, styles.wave]} accessibilityRole="button" accessibilityLabel={`Wave at ${name}`}>
              <Text style={styles.waveText}>👋</Text>
              <Text style={styles.quickText} tone="onAccent">
                just wave
              </Text>
            </Pressable>
            {ice.data.quick.slice(1).map((q) => (
              <Pressable key={q} onPress={tap(() => onSend(q))} style={styles.quickBtn} accessibilityRole="button" accessibilityLabel={`Send: ${q}`}>
                <Text style={styles.quickText} numberOfLines={1}>
                  {q}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  panel: {
    marginHorizontal: screenPadding - space.sm,
    marginBottom: space.sm,
    paddingVertical: space.md,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
    gap: space.md,
  },
  flex: {
    flex: 1,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.lg,
    paddingRight: space.xs,
  },
  pad: {
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  row: {
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  common: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: color.accent.soft,
  },
  commonText: {
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 15,
  },
  openers: {
    paddingHorizontal: space.lg,
    gap: space.sm,
  },
  opener: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.lg,
    borderBottomLeftRadius: 6,
    backgroundColor: color.fill.secondary,
  },
  label: {
    paddingHorizontal: space.lg,
    marginBottom: -space.xs,
  },
  game: {
    width: 150,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.bg.elevated,
    alignItems: 'center',
    gap: 2,
  },
  gameText: {
    fontFamily: font.sansBold,
    fontSize: 13,
    lineHeight: 17,
    color: color.text.primary,
    textAlign: 'center',
  },
  or: {
    fontFamily: font.display,
    fontSize: 10,
    lineHeight: 12,
    textTransform: 'uppercase',
  },
  quick: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
    maxWidth: '100%',
  },
  wave: {
    backgroundColor: color.accent.primary,
  },
  waveText: {
    fontSize: 16,
    lineHeight: 20,
  },
  quickText: {
    fontFamily: font.sansBold,
    fontSize: 13,
    lineHeight: 17,
    flexShrink: 1,
  },
}));
