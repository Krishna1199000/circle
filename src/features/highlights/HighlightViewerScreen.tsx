import React, { useCallback, useEffect, useRef, useState } from 'react';
import { scheduleOnRN } from 'react-native-worklets';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, FadeIn, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Icon, IconButton, Text, color, radius, space, themedStyles, EasedGradient } from '@/ui';
import { relativeTime } from '@/features/circle/time';
import { SignedImage } from '@/features/media/SignedImage';
import { useHighlights } from '@/features/badges/api';

const PHOTO_MS = 4500;

function Segment({ state, progress }: { state: 'done' | 'active' | 'todo'; progress: SharedValue<number> }) {
  const fill = useAnimatedStyle(() => ({
    width: `${(state === 'done' ? 1 : state === 'active' ? progress.value : 0) * 100}%`,
  }));
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, fill]} />
    </View>
  );
}

/** Auto-built highlight: verification photos, newest first, with where and when. */
export function HighlightViewerScreen() {
  const { id, user } = useLocalSearchParams<{ id: string; user: string }>();
  const router = useRouter();
  const highlights = useHighlights(user ?? 'me');
  const highlight = highlights.data?.find((h) => h.id === id);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const progress = useSharedValue(0);
  const item = highlight?.items[index];
  const count = highlight?.items.length ?? 0;

  const go = (delta: number) => {
    const next = index + delta;
    cancelAnimation(progress);
    progress.value = 0;
    if (next >= count) router.back();
    else setIndex(Math.max(0, next));
  };
  const goRef = useRef(go);
  goRef.current = go;
  const advance = useCallback(() => goRef.current(1), []);

  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;
  }, [item?.id, progress]);

  // One clock for the bar and the advance; holding pauses it, letting go runs only what was left
  useEffect(() => {
    if (!item || held) {
      cancelAnimation(progress);
      return;
    }
    const left = Math.max(0, (1 - progress.value) * PHOTO_MS);
    progress.value = withTiming(1, { duration: left, easing: Easing.linear }, (finished) => {
      if (finished) scheduleOnRN(advance);
    });
  }, [item?.id, held, progress, advance]);

  if (!highlight || !item) {
    return (
      <SafeAreaView style={styles.root}>
        <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close" />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <Animated.View key={item.id} entering={FadeIn.duration(250)} style={StyleSheet.absoluteFill}>
        <SignedImage bucket="badge-proofs" path={item.image} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <EasedGradient colors={color.photoFade} style={styles.fade} pointerEvents="none" />

      <View style={styles.taps}>
        <Pressable
          style={styles.tapLeft}
          onPress={() => go(-1)}
          onLongPress={() => setHeld(true)}
          onPressOut={() => setHeld(false)}
          delayLongPress={200}
          accessibilityLabel="Previous"
        />
        <Pressable
          style={styles.tapRight}
          onPress={() => go(1)}
          onLongPress={() => setHeld(true)}
          onPressOut={() => setHeld(false)}
          delayLongPress={200}
          accessibilityLabel="Next"
        />
      </View>

      <SafeAreaView style={styles.header} edges={['top']} pointerEvents="box-none">
        <View style={styles.segments}>
          {highlight.items.map((h, i) => (
            <Segment key={h.id} state={i < index ? 'done' : i === index ? 'active' : 'todo'} progress={progress} />
          ))}
        </View>
        <View style={styles.who}>
          <Text numberOfLines={1} variant="secondaryMedium" style={styles.flex}>
            {highlight.title}
          </Text>
          <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close" />
        </View>
      </SafeAreaView>

      <SafeAreaView style={styles.footer} edges={['bottom']} pointerEvents="none">
        <View style={styles.place}>
          <Icon name="verified" size={16} color={color.text.secondary} />
          <Text variant="caption" tone="secondary">
            Checked in
          </Text>
        </View>
        <Text variant="h2">{item.place}</Text>
        <Text variant="caption" tone="secondary">
          {relativeTime(item.created_at)}
        </Text>
      </SafeAreaView>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.media.bg,
  },
  flex: {
    flex: 1,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '40%',
  },
  taps: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
  },
  tapLeft: {
    flex: 1,
  },
  tapRight: {
    flex: 2,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  segments: {
    flexDirection: 'row',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  segment: {
    flex: 1,
    height: 2,
    borderRadius: radius.full,
    backgroundColor: color.line.onPhoto,
    overflow: 'hidden',
  },
  // Out of flow and childless, so animating its width lays nothing else out again
  segmentFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: color.text.primary,
  },
  who: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.lg,
    paddingRight: space.xs,
    paddingTop: space.sm,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.xl,
    paddingBottom: space.xl,
    gap: space.xs,
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
}));
