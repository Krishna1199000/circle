import React from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Text, color, font, radius, themedStyles } from '@/ui';

/** Classic meme text: heavy caps, white with a black outline, so it reads on any photo. */
function Caption({ text, size }: { text: string; size: number }) {
  if (!text) return null;
  const stroke = Math.max(1.5, size / 14);
  return (
    <Text
      style={[
        styles.caption,
        {
          fontSize: size,
          lineHeight: Math.round(size * 1.08),
          textShadowRadius: stroke * 2,
        },
        Platform.OS === 'web' ? ({ WebkitTextStroke: `${stroke}px ${color.media.bg}` } as object) : null,
      ]}
      numberOfLines={3}
      adjustsFontSizeToFit
      align="center"
    >
      {text.toUpperCase()}
    </Text>
  );
}

/** A meme: square photo, top and bottom captions. Used in the feed, the editor and chat. */
export function MemeView({
  image,
  top,
  bottom,
  width,
  style,
}: {
  image: string;
  top: string;
  bottom: string;
  width: number;
  style?: StyleProp<ViewStyle>;
}) {
  const size = Math.round(width / 11);
  return (
    <View style={[styles.frame, { width, height: width }, style]}>
      <Image source={{ uri: image }} style={styles.image} contentFit="cover" transition={200} />
      <View style={styles.top}>
        <Caption text={top} size={size} />
      </View>
      <View style={styles.bottom}>
        <Caption text={bottom} size={size} />
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  frame: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  image: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  top: {
    position: 'absolute',
    top: '4%',
    left: '5%',
    right: '5%',
  },
  bottom: {
    position: 'absolute',
    bottom: '4%',
    left: '5%',
    right: '5%',
  },
  caption: {
    fontFamily: font.meme,
    color: color.media.text,
    textShadowColor: color.media.bg,
    textShadowOffset: { width: 0, height: 0 },
    letterSpacing: 0.5,
  },
}));
