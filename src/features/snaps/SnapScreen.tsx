import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Button, IconButton, Screen, StateView, Text, color, radius, screenPadding, space, toast, themedStyles } from '@/ui';
import { uploadFile } from '@/lib/media';
import { useUserId } from '@/features/auth/session';
import { saveMoment } from '@/features/memories/api';
import { useQueryClient } from '@tanstack/react-query';
import { haptics } from '@/lib/haptics';
import { SendSheet } from './SendSheet';
import type { Capture } from './api';

const MAX_VIDEO_S = 10;
type Mode = 'picture' | 'video';

function Preview({ capture }: { capture: Capture }) {
  const player = useVideoPlayer(capture.type === 'video' ? capture.uri : null, (p) => {
    p.loop = true;
    p.play();
  });
  return capture.type === 'photo' ? (
    <Image source={{ uri: capture.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
  ) : (
    <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
  );
}

/** Snap camera, opened from the Circle tab. In-app capture only (claude.md §11.2). */
export function SnapScreen() {
  const router = useRouter();
  const { save } = useLocalSearchParams<{ save?: string }>();
  const forMemories = save === 'memories';
  const userId = useUserId();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);

  /** Keep a private copy in Memories (the server skips it if "Save to Memories" is off). */
  const keepMoment = async (c: Capture) => {
    if (!userId) return;
    const path = await uploadFile({ bucket: 'memories', folder: userId, uri: c.uri, contentType: c.type === 'video' ? 'video/mp4' : 'image/jpeg' });
    await saveMoment({ path, mediaType: c.type });
    qc.invalidateQueries({ queryKey: ['memories'] });
  };
  const focused = useIsFocused();
  const [cameraPermission, requestCamera] = useCameraPermissions();
  const [micPermission, requestMic] = useMicrophonePermissions();
  const camera = useRef<CameraView>(null);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const [mode, setMode] = useState<Mode>('picture');
  const [recording, setRecording] = useState(false);
  const [capture, setCapture] = useState<Capture | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!recording) {
      cancelAnimation(progress);
      progress.value = 0;
    }
  }, [recording, progress]);

  const progressStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  if (!cameraPermission) return <View style={styles.black} />;

  if (!cameraPermission.granted) {
    return (
      <Screen>
        <View style={styles.permTop}>
          <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close camera" />
        </View>
        <Text variant="overline" tone="tertiary" style={styles.overline}>
          Snap
        </Text>
        <StateView
          icon="camera"
          title="Seen once, then gone."
          body="Snaps are captured in-app and disappear after they're opened. Allow the camera to start."
          actionLabel={cameraPermission.canAskAgain ? 'Allow camera' : 'Open settings'}
          actionVariant="primary"
          onAction={() => (cameraPermission.canAskAgain ? requestCamera() : Linking.openSettings())}
        />
      </Screen>
    );
  }

  const shoot = async () => {
    if (!camera.current) return;
    haptics.light();

    if (mode === 'picture') {
      const photo = await camera.current.takePictureAsync({ quality: 0.8 });
      if (photo?.uri) setCapture({ uri: photo.uri, type: 'photo' });
      return;
    }

    if (recording) {
      camera.current.stopRecording();
      return;
    }
    if (!micPermission?.granted) {
      const res = await requestMic();
      if (!res.granted) return;
    }
    setRecording(true);
    progress.value = withTiming(1, { duration: MAX_VIDEO_S * 1000, easing: Easing.linear });
    try {
      const video = await camera.current.recordAsync({ maxDuration: MAX_VIDEO_S });
      if (video?.uri) setCapture({ uri: video.uri, type: 'video' });
    } finally {
      setRecording(false);
    }
  };

  // ── Preview → send ──
  if (capture) {
    return (
      <View style={styles.black}>
        <StatusBar style="light" />
        <Preview capture={capture} />
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
          <View style={styles.topBar}>
            <IconButton name="close" onPress={() => setCapture(null)} accessibilityLabel="Discard" />
          </View>
          <View style={styles.previewActions}>
            {forMemories ? (
              <Button
                title="Save to Memories"
                variant="brand"
                loading={saving}
                onPress={async () => {
                  setSaving(true);
                  try {
                    await keepMoment(capture);
                    haptics.success();
                    toast('Saved to Memories.');
                    router.back();
                  } catch {
                    toast('Couldn’t save that. Check your connection and try again.', 'danger');
                  } finally {
                    setSaving(false);
                  }
                }}
              />
            ) : (
              <Button title="Send to" onPress={() => setSendOpen(true)} />
            )}
          </View>
        </SafeAreaView>
        <SendSheet
          capture={capture}
          visible={sendOpen}
          onClose={() => setSendOpen(false)}
          onSent={() => {
            keepMoment(capture).catch(() => undefined);
            setSendOpen(false);
            setCapture(null);
            router.back();
          }}
        />
      </View>
    );
  }

  // ── Camera ──
  return (
    <View style={styles.black}>
      <StatusBar style="light" />
      {focused ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing={facing}
          mode={mode}
          mute={false}
          videoQuality="720p"
        />
      ) : null}

      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <View>
          <View style={styles.topBar}>
            <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close camera" disabled={recording} />
          </View>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, progressStyle]} />
          </View>
        </View>

        <View style={styles.controls}>
          <View style={styles.modes}>
            {(['picture', 'video'] as Mode[]).map((m) => (
              <Pressable
                key={m}
                onPress={() => !recording && setMode(m)}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
                hitSlop={space.sm}
              >
                <Text variant="overline" tone={mode === m ? 'primary' : 'tertiary'}>
                  {m === 'picture' ? 'Photo' : 'Video'}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.shutterRow}>
            <View style={styles.side} />
            <Pressable
              onPress={shoot}
              accessibilityRole="button"
              accessibilityLabel={mode === 'picture' ? 'Take photo' : recording ? 'Stop recording' : 'Record video'}
              style={styles.shutter}
            >
              <View style={[styles.shutterInner, recording && styles.shutterRecording]} />
            </Pressable>
            <View style={styles.side}>
              <IconButton
                name="flip"
                onPress={() => setFacing((f) => (f === 'back' ? 'front' : 'back'))}
                accessibilityLabel="Switch camera"
                disabled={recording}
              />
            </View>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const SHUTTER = 76;

const styles = themedStyles(() => ({
  black: {
    flex: 1,
    backgroundColor: color.media.bg,
  },
  overline: {
    marginTop: space.lg,
  },
  permTop: {
    marginLeft: -space.md,
    paddingTop: space.sm,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    paddingHorizontal: screenPadding - space.md,
    paddingTop: space.sm,
  },
  previewActions: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.lg,
  },
  progressTrack: {
    height: 2,
    marginHorizontal: screenPadding,
    marginTop: space.sm,
    backgroundColor: color.line.onPhoto,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  // Out of flow and childless, so animating its width lays nothing else out again
  progressFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: color.text.primary,
  },
  controls: {
    paddingBottom: space.xl,
    gap: space.xl,
  },
  modes: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.xl,
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: screenPadding,
  },
  side: {
    width: 44,
    alignItems: 'center',
  },
  shutter: {
    width: SHUTTER,
    height: SHUTTER,
    borderRadius: SHUTTER / 2,
    borderWidth: 2,
    borderColor: color.text.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: SHUTTER - 14,
    height: SHUTTER - 14,
    borderRadius: (SHUTTER - 14) / 2,
    backgroundColor: color.text.primary,
  },
  shutterRecording: {
    width: 28,
    height: 28,
    borderRadius: radius.sm / 2,
    backgroundColor: color.state.danger,
  },
}));
