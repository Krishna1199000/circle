import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Text } from './Text';
import { color, font, themedStyles } from './tokens';

interface AvatarProps {
  size?: number;
  /** First letter on a sticker-coloured disc, used before a connection exists. */
  initial?: string;
  /** Signed image URL, only available once connected (or for yourself). */
  uri?: string | null;
  /** Green dot for "active now". */
  live?: boolean;
  /** Lime ring: someone in your squad, or an unseen story. */
  ring?: boolean;
  accessibilityLabel?: string;
}

const TINTS = ['lilac', 'pink', 'sky', 'orange', 'mint'] as const;

/** Stable sticker colour for a letter, so "M" always looks like "M". */
export function initialTint(initial?: string): { fg: string; bg: string } {
  const code = (initial ?? '?').toUpperCase().charCodeAt(0) || 0;
  const k = TINTS[code % TINTS.length];
  const s = color.sticker;
  return { fg: s[k], bg: s[`${k}Soft` as const] };
}

export function Avatar({ size = 56, initial, uri, live, ring, accessibilityLabel }: AvatarProps) {
  const r = size / 2;
  const dot = Math.max(8, Math.round(size * 0.18));
  const tint = initialTint(initial);
  const inner = ring ? size - 6 : size;

  const face = uri ? (
    <Image
      source={{ uri }}
      style={[styles.image, { width: inner, height: inner, borderRadius: inner / 2 }]}
      contentFit="cover"
      transition={320}
      cachePolicy="memory-disk"
    />
  ) : (
    <View style={[styles.disc, { width: inner, height: inner, borderRadius: inner / 2 }]}>
      <View style={[styles.discTint, { backgroundColor: tint.bg, borderRadius: inner / 2 }]} />
      <Text
        // The letter is drawn to fit its disc, so it doesn't grow with text size
        maxFontSizeMultiplier={1}
        style={{
          fontFamily: font.black,
          fontSize: Math.round(inner * 0.46),
          lineHeight: Math.round(inner * 0.58),
          color: tint.fg,
        }}
      >
        {(initial ?? '').slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );

  return (
    <View
      style={{ width: size, height: size, flexShrink: 0 }}
      accessible
      accessibilityRole="image"
      // The green dot is colour only, so say it in words too (Apple › Color › Inclusive color)
      accessibilityLabel={live ? [accessibilityLabel ?? initial, 'active now'].filter(Boolean).join(', ') : accessibilityLabel}
    >
      {ring ? <View style={[styles.ring, { width: size, height: size, borderRadius: r }]}>{face}</View> : face}
      {live ? (
        <View style={[styles.live, { width: dot, height: dot, borderRadius: dot / 2, right: size * 0.02, bottom: size * 0.02 }]} />
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  image: {
    backgroundColor: color.bg.raised,
  },
  disc: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.raised,
    overflow: 'hidden',
  },
  discTint: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  ring: {
    borderWidth: 2,
    borderColor: color.accent.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  live: {
    position: 'absolute',
    backgroundColor: color.state.live,
    borderWidth: 2,
    borderColor: color.bg.base,
  },
}));
