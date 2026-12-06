import React from 'react';
import { Text as RNText, TextProps as RNTextProps } from 'react-native';
import { color, typeScale, TypeVariant, themedStyles } from './tokens';
import { useOnMedia } from './surface';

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
}

export function Text({ variant = 'body', tone = 'primary', align, style, ...rest }: TextProps) {
  const onMedia = useOnMedia();
  return (
    <RNText
      {...rest}
      style={[typeScale[variant], { color: onMedia ? mediaTone(tone) : toneColor(tone) }, align && { textAlign: align }, style]}
      maxFontSizeMultiplier={1.4}
    />
  );
}

export const textStyles = themedStyles(() => ({
  flex: { flexShrink: 1 },
}));
