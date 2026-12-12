import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import * as ScreenCapture from 'expo-screen-capture';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { IconButton, StateView, Text, color, radius, screenPadding, space, Spinner, themedStyles } from '@/ui';
import { openSnap, reportSnapScreenshot, snapKeys } from './api';
import { FilterLayer } from './filters';

const PHOTO_SECONDS = 10;

/**
 * One-time snap viewer (claude.md §11.2): full screen, hold to view, thin progress bar.
 * Letting go ends it — the snap is gone after one view.
 * Android blocks screenshots (FLAG_SECURE); iOS tells the sender if one is taken.
 */
export function SnapViewerScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [media, setMedia] = useState<{ url: string; media_type: 'photo' | 'video'; filter?: string | null } | null>(null);
  const [phase, setPhase] = useState<'ready' | 'loading' | 'showing' | 'gone'>('ready');
  const finished = useRef(false);
  const progress = useSharedValue(0);
  const player = useVideoPlayer(media?.media_type === 'video' ? media.url : null);

  useEffect(() => {
    ScreenCapture.preventScreenCaptureAsync().catch(() => undefined);
    const sub = ScreenCapture.addScreenshotListener(() => {
      reportSnapScreenshot(id).catch(() => undefined);
    });
    return () => {
      sub.remove();
      ScreenCapture.allowScreenCaptureAsync().catch(() => undefined);
      qc.invalidateQueries({ queryKey: snapKeys.inbox });
    };
  }, [id, qc]);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    player.pause();
    router.back();
  };

  // Start the clock once media is on screen
  useEffect(() => {
    if (phase !== 'showing' || !media) return;
    if (media.media_type === 'video') {
      player.play();
      const sub = player.addListener('playToEnd', finish);
      const duration = player.duration > 0 ? player.duration : PHOTO_SECONDS;
      progress.value = withTiming(1, { duration: duration * 1000, easing: Easing.linear });
      return () => sub.remove();
    }
    progress.value = withTiming(1, { duration: PHOTO_SECONDS * 1000, easing: Easing.linear });
    const t = setTimeout(finish, PHOTO_SECONDS * 1000);
    return () => clearTimeout(t);
    // finish is stable for the lifetime of this screen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, media, player, progress]);

  const onPressIn = async () => {
    if (phase !== 'ready') return;
    setPhase('loading');
    const opened = await openSnap(id);
    if (!opened) {
      setPhase('gone');
      return;
    }
    setMedia(opened);
    setPhase('showing');
  };

  const onPressOut = () => {
    if (phase === 'showing') finish();
  };

  const bar = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  if (phase === 'gone') {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.padded}>
          <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close" />
          <StateView title="This snap has already been opened." body="Snaps can be viewed once, then they're gone." />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <Pressable style={styles.root} onPressIn={onPressIn} onPressOut={onPressOut} accessibilityRole="button" accessibilityLabel="Hold to view snap">
      <StatusBar style="light" hidden={phase === 'showing'} />
      {media && phase === 'showing' ? (
        media.media_type === 'photo' ? (
          <Image source={{ uri: media.url }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
        )
      ) : null}
      {media && phase === 'showing' ? <FilterLayer filter={media.filter} /> : null}

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.track}>
          <Animated.View style={[styles.fill, bar]} />
        </View>

        {phase !== 'showing' ? (
          <View style={styles.prompt} pointerEvents="none">
            {phase === 'loading' ? <Spinner size={36} /> : null}
            <Text variant="h2" align="center">
              {name ? `From ${name}` : 'A snap for you'}
            </Text>
            <Text variant="secondary" tone="secondary" align="center">
              Press and hold to view. You get one look.
            </Text>
          </View>
        ) : null}

        {phase === 'ready' ? (
          <View style={styles.close}>
            <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close without viewing" />
          </View>
        ) : null}
      </SafeAreaView>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.media.bg,
  },
  padded: {
    paddingHorizontal: screenPadding,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  track: {
    height: 2,
    marginHorizontal: space.md,
    marginTop: space.sm,
    borderRadius: radius.full,
    backgroundColor: color.line.onPhoto,
    overflow: 'hidden',
  },
  // Out of flow and childless, so animating its width lays nothing else out again
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: color.text.primary,
  },
  prompt: {
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  close: {
    alignItems: 'center',
    paddingBottom: space.xl,
  },
}));
