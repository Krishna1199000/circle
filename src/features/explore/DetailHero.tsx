import React, { useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { IconButton, color, screenPadding, space, themedStyles } from '@/ui';

interface Props {
  images: string[];
  children?: React.ReactNode;
  onShare?: () => void;
  /** Drawn when there are no photos (e.g. a place Google has none for) */
  placeholder?: React.ReactNode;
}

/** Full-bleed photos with a dark fade at the bottom for the title (claude.md §4.5). */
export function DetailHero({ images: all, children, onShare, placeholder }: Props) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const images = all.filter(Boolean);
  const height = Math.round(width * (images.length ? 1.05 : 0.8));
  const [page, setPage] = useState(0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => setPage(Math.round(e.nativeEvent.contentOffset.x / width));

  return (
    <View style={{ width, height, backgroundColor: color.bg.raised }}>
      {!images.length ? placeholder : null}
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScroll}>
        {images.map((uri) => (
          <Image key={uri} source={{ uri }} style={{ width, height }} contentFit="cover" transition={300} />
        ))}
      </ScrollView>
      <LinearGradient colors={color.photoFade} style={styles.fade} pointerEvents="none" />

      <SafeAreaView edges={['top']} style={styles.bar} pointerEvents="box-none">
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        {onShare ? <IconButton name="share" onPress={onShare} accessibilityLabel="Send to someone in your Circle" /> : null}
      </SafeAreaView>

      {images.length > 1 ? (
        <View style={styles.pages} pointerEvents="none">
          {images.map((uri, i) => (
            <View key={uri} style={[styles.page, i === page && styles.pageActive]} />
          ))}
        </View>
      ) : null}

      <View style={styles.overlay} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '60%',
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: screenPadding - space.md,
  },
  pages: {
    position: 'absolute',
    bottom: space.sm,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xs,
  },
  page: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: color.line.onPhoto,
  },
  pageActive: {
    backgroundColor: color.text.primary,
  },
  overlay: {
    position: 'absolute',
    left: screenPadding,
    right: screenPadding,
    bottom: space.xl,
    gap: space.xs,
  },
}));
