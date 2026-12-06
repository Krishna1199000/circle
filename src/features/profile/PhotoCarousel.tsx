import React, { useEffect, useState } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Skeleton, color, motion, space, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';

function Photo({ path, width, height }: { path: string; width: number; height: number }) {
  const url = useSignedUrl('profile-photos', path);
  return (
    <View style={{ width, height }}>
      {url.data ? (
        <Image source={{ uri: url.data }} style={StyleSheet.absoluteFill} contentFit="cover" transition={400} />
      ) : (
        <Skeleton fill corner={0} />
      )}
    </View>
  );
}

interface Props {
  paths: string[];
  /** Slow reveal used the moment a connection is accepted (claude.md §9). */
  reveal?: boolean;
  children?: React.ReactNode;
}

/** Full-bleed, edge-to-edge photos with a dark fade at the bottom only for legibility (§4.5). */
export function PhotoCarousel({ paths, reveal, children }: Props) {
  const { width } = useWindowDimensions();
  const height = Math.round(width * 1.25);
  const [page, setPage] = useState(0);
  const reduce = useReducedMotion();
  const opacity = useSharedValue(reveal && !reduce ? 0 : 1);
  const scale = useSharedValue(reveal && !reduce ? 1.04 : 1);

  useEffect(() => {
    if (!reveal || reduce) return;
    const easing = Easing.out(Easing.cubic);
    opacity.value = withTiming(1, { duration: motion.duration.reveal, easing });
    scale.value = withTiming(1, { duration: motion.duration.reveal * 1.4, easing });
  }, [reveal, reduce, opacity, scale]);

  const revealStyle = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(e.nativeEvent.contentOffset.x / width));
  };

  return (
    <View style={{ width, height, backgroundColor: color.bg.raised }}>
      <Animated.View style={[StyleSheet.absoluteFill, revealStyle]}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScroll}
          accessibilityLabel={`Photos, ${paths.length}`}
        >
          {paths.map((p) => (
            <Photo key={p} path={p} width={width} height={height} />
          ))}
        </ScrollView>
      </Animated.View>

      <LinearGradient colors={color.photoFade} style={styles.fade} pointerEvents="none" />

      {paths.length > 1 ? (
        <View style={styles.pages} pointerEvents="none">
          {paths.map((p, i) => (
            <View key={p} style={[styles.page, i === page && styles.pageActive]} />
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
    height: '45%',
  },
  pages: {
    position: 'absolute',
    top: space.lg,
    left: space.xl,
    right: space.xl,
    flexDirection: 'row',
    gap: space.xs,
  },
  page: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    backgroundColor: color.line.onPhoto,
  },
  pageActive: {
    backgroundColor: color.text.primary,
  },
  overlay: {
    position: 'absolute',
    left: space.xl,
    right: space.xl,
    bottom: space.xl,
  },
}));
