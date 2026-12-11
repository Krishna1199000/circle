import React from 'react';
import { Pressable, type PressableProps, type StyleProp, View, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from './Text';
import { Icon, type IconName } from './icons';
import { usePressScale } from './motion';
import { categoryTint, color, font, radius, space, themedStyles } from './tokens';

type Tint = 'accent' | 'pink' | 'sky' | 'lilac' | 'orange' | 'mint' | 'neutral' | 'media';

function tintColors(tint: Tint): { fg: string; bg: string } {
  const s = color.sticker;
  switch (tint) {
    case 'accent':
      return { fg: color.accent.on, bg: color.accent.primary };
    case 'pink':
      return { fg: s.pink, bg: s.pinkSoft };
    case 'sky':
      return { fg: s.sky, bg: s.skySoft };
    case 'lilac':
      return { fg: s.lilac, bg: s.lilacSoft };
    case 'orange':
      return { fg: s.orange, bg: s.orangeSoft };
    case 'mint':
      return { fg: s.mint, bg: s.mintSoft };
    case 'media':
      return { fg: color.media.text, bg: color.media.scrim };
    default:
      return { fg: color.text.secondary, bg: color.fill.secondary };
  }
}

/** A small sticker label: kinds of places, statuses, "verified". */
export function Tag({
  label,
  tint = 'neutral',
  kind,
  icon,
  dot,
  style,
}: {
  label: string;
  tint?: Tint;
  /** Colour by place kind instead of a fixed tint */
  kind?: string;
  icon?: IconName;
  dot?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const c = kind ? categoryTint(kind) : tintColors(tint);
  return (
    <View style={[styles.tag, { backgroundColor: c.bg }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      {icon ? <Icon name={icon} size={12} color={c.fg} filled /> : null}
      <Text style={[styles.label, { color: c.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Pressable that gives a little squish on touch. For cards and tiles. */
export function Tap({ children, style, scale = 0.97, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; scale?: number; children: React.ReactNode }) {
  const press = usePressScale(scale);
  return (
    <Animated.View style={[press.style, style]}>
      {/* Small pills reach the 44pt touch minimum through hitSlop, without growing */}
      <Pressable hitSlop={6} pressRetentionOffset={16} {...rest} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={styles.fill}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  fill: {
    flexGrow: 1,
  },
}));
