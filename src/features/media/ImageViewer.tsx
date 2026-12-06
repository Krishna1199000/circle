import React from 'react';
import { Modal, View } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconButton, Skeleton, Text, color, space, themedStyles } from '@/ui';
import { Bucket, useSignedUrl } from '@/lib/media';

interface Props {
  bucket: Bucket;
  /** Storage path of the photo; null closes the viewer */
  path: string | null;
  onClose: () => void;
  caption?: string;
}

/** A photo, full screen and uncropped. The X (or the back button) closes it. */
export function ImageViewer({ bucket, path, onClose, caption }: Props) {
  const url = useSignedUrl(bucket, path);
  return (
    <Modal visible={!!path} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar style="light" />
      <View style={styles.root}>
        {url.data ? (
          <Image source={{ uri: url.data }} style={styles.fill} contentFit="contain" transition={200} accessibilityLabel="Photo" />
        ) : (
          <Skeleton fill corner={0} />
        )}
        <SafeAreaView style={styles.top} edges={['top']} pointerEvents="box-none">
          {caption ? (
            <Text variant="secondary" style={styles.caption} numberOfLines={1}>
              {caption}
            </Text>
          ) : (
            <View />
          )}
          <IconButton name="close" onPress={onClose} accessibilityLabel="Close photo" tint={color.media.text} />
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.media.bg,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: space.xl,
    paddingRight: space.sm,
    paddingTop: space.sm,
  },
  caption: {
    color: color.media.text,
    flex: 1,
  },
}));
