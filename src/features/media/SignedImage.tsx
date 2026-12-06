import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image, ImageContentFit } from 'expo-image';
import { Skeleton, themedStyles } from '@/ui';
import { Bucket, useSignedUrl } from '@/lib/media';

interface Props {
  bucket: Bucket;
  path: string | null | undefined;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  corner?: number;
  accessibilityLabel?: string;
}

/** An image from a private bucket. Storage RLS decides whether the viewer may see it. */
export function SignedImage({ bucket, path, style, contentFit = 'cover', corner = 0, accessibilityLabel }: Props) {
  const url = useSignedUrl(bucket, path);
  return (
    <View style={[styles.box, { borderRadius: corner }, style]} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
      {url.data ? (
        <Image source={{ uri: url.data }} style={StyleSheet.absoluteFill} contentFit={contentFit} transition={300} />
      ) : (
        <Skeleton fill corner={corner} />
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  box: {
    overflow: 'hidden',
  },
}));
