import React from 'react';
import { Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';
import { color, font, themedStyles } from './tokens';

/** "circle" in heavy lowercase with a violet dot: the brand mark. */
export function Wordmark({ size = 28, style, tone = 'primary' }: { size?: number; glow?: boolean; style?: StyleProp<ViewStyle>; tone?: 'primary' | 'media' }) {
  const dot = Math.round(size * 0.26);
  return (
    <View style={[styles.row, style]} accessible accessibilityRole="header" accessibilityLabel="Circle">
      <RNText
        allowFontScaling={false}
        style={[
          styles.mark,
          { fontSize: size, lineHeight: Math.round(size * 1.15), letterSpacing: -size * 0.05, color: tone === 'media' ? color.media.text : color.text.primary },
        ]}
      >
        circle
      </RNText>
      <View style={{ width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color.accent.primary, marginLeft: size * 0.06, marginBottom: size * 0.2 }} />
    </View>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  mark: {
    fontFamily: font.black,
  },
}));
