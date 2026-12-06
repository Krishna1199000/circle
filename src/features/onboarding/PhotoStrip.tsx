import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Skeleton, radius, space, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { usePhotos } from './api';

function Thumb({ path }: { path: string }) {
  const url = useSignedUrl('profile-photos', path);
  return (
    <View style={styles.thumb}>
      {url.data ? (
        <Image source={{ uri: url.data }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
      ) : (
        <Skeleton fill />
      )}
    </View>
  );
}

/** The user's photos, small, as their "answer" in the conversation. */
export function PhotoStrip() {
  const photos = usePhotos();
  return (
    <View style={styles.row}>
      {(photos.data ?? []).slice(0, 4).map((p) => (
        <Thumb key={p.id} path={p.storage_path} />
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    gap: space.xs,
  },
  thumb: {
    width: 40,
    height: 50,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
}));
