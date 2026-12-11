import React from 'react';
import { Text as RNText, TextProps as RNTextProps, StyleSheet } from 'react-native';
import { color, typeScale, TypeVariant, themedStyles } from './tokens';
import { useOnMedia } from './surface';
import { stretch, useStressOn } from './stress';

type Tone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'onAccent' | 'danger' | 'live' | 'inverse' | 'media';

/** On photos and video: light text whatever the theme */
function mediaTone(tone: Tone): string {
  switch (tone) {
    case 'secondary':
    case 'tertiary':
      return color.media.muted;
    case 'primary':
    case 'media':
      return color.media.text;
    default:
      return toneColor(tone);
  }
}

/** Read at render so a theme switch is picked up */
function toneColor(tone: Tone): string {
  switch (tone) {
    case 'secondary':
      return color.text.secondary;
    case 'tertiary':
      return color.text.tertiary;
    case 'accent':
      return color.accent.text;
    case 'onAccent':
      return color.accent.on;
    case 'danger':
      return color.state.danger;
    case 'live':
      return color.state.live;
    case 'inverse':
      return color.text.inverse;
    case 'media':
      return color.media.text;
    default:
      return color.text.primary;
  }
}

export interface TextProps extends RNTextProps {
  variant?: TypeVariant;
  tone?: Tone;
  align?: 'left' | 'center' | 'right';
  /** Fixed-width digits, for numbers that change in place (timers, counts), so they don't jitter */
  numeric?: boolean;
}

/**
 * How far each style grows with the phone's text-size setting (Dynamic Type). Reading text grows
 * a lot, so people who need big text get it. Big headings grow less, as Apple's large titles do,
 * since they are already large. Chrome in fixed-size bars passes its own lower cap.
 */
const growth: Record<TypeVariant, number> = {
  display: 1.3,
  h1: 1.4,
  h2: 1.6,
  title: 2,
  body: 2,
  bodyMedium: 2,
  secondary: 2,
  secondaryMedium: 2,
  button: 1.6,
  caption: 2,
  overline: 1.6,
};

export function Text({ variant = 'body', tone = 'primary', align, numeric, style, children, ...rest }: TextProps) {
  const onMedia = useOnMedia();
  const stress = useStressOn();
  // A hand-set fontSize means chrome sized to a fixed shape (badge, ribbon, bubble): it keeps the gentler cap
  const custom = style ? StyleSheet.flatten(style)?.fontSize !== undefined : false;
  return (
    <RNText
      maxFontSizeMultiplier={custom ? 1.4 : growth[variant]}
      {...rest}
      style={[typeScale[variant], { color: onMedia ? mediaTone(tone) : toneColor(tone) }, align && { textAlign: align }, numeric && textStyles.numeric, style]}
    >
      {stress ? stretch(children) : children}
    </RNText>
  );
}

export const textStyles = themedStyles(() => ({
  flex: { flexShrink: 1 },
  numeric: { fontVariant: ['tabular-nums'] },
}));
