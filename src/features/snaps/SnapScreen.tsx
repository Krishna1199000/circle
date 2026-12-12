import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import Animated, { Easing, FadeIn, FadeOut, cancelAnimation, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Button, Icon, IconButton, Screen, StateView, Text, color, font, radius, screenPadding, space, toast, themedStyles } from '@/ui';
import { uploadFile } from '@/lib/media';
import { friendlyError } from '@/lib/errors';
import { useUserId } from '@/features/auth/session';
import { saveMoment } from '@/features/memories/api';
import { useQueryClient } from '@tanstack/react-query';
import { haptics } from '@/lib/haptics';
import { SendSheet } from './SendSheet';
import { FILTERS, FilterLayer, filterIndex } from './filters';
import { useSendSnap, type Capture } from './api';

const MAX_VIDEO_S = 15;
/** Longest video that can be shared from the gallery */
const MAX_GALLERY_VIDEO_S = 60;
/** The stories/snaps buckets take files up to 50 MB */
const MAX_BYTES = 50 * 1024 * 1024;
const THUMB = 54;
type Mode = 'picture' | 'video';

function Preview({ capture }: { capture: Capture }) {
  const player = useVideoPlayer(capture.type === 'video' ? capture.uri : null, (p) => {
    p.loop = true;
    p.play();
  });
  return (
    <>
      {capture.type === 'photo' ? (
        <Image source={{ uri: capture.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : (
        <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      )}
      <FilterLayer filter={capture.filter} />
    </>
  );
}

/** Filter picker: swipe the picture sideways, or tap a thumbnail. The name flashes up on change. */
function FilterStrip({ capture, onChange }: { capture: Capture; onChange: (filter: string | null) => void }) {
  const [thumb, setThumb] = useState<string | null>(capture.type === 'photo' ? capture.uri : null);
  const list = useRef<ScrollView>(null);
  const current = filterIndex(capture.filter);

  useEffect(() => {
    if (capture.type !== 'video') return;
    VideoThumbnails.getThumbnailAsync(capture.uri, { time: 0, quality: 0.4 })
      .then((t) => setThumb(t.uri))
      .catch(() => undefined);
  }, [capture.type, capture.uri]);

  useEffect(() => {
    list.current?.scrollTo({ x: Math.max(0, current * (THUMB + space.md) - THUMB * 2), animated: true });
  }, [current]);

  return (
    <ScrollView ref={list} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
      {FILTERS.map((f, i) => (
        <Pressable
          key={f.name}
          onPress={() => {
            haptics.selection();
            onChange(f.key);
          }}
          style={styles.filterItem}
          accessibilityRole="button"
          accessibilityState={{ selected: i === current }}
          accessibilityLabel={`${f.name} filter`}
        >
          <View style={[styles.thumb, i === current && styles.thumbOn]}>
            {thumb ? <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            <FilterLayer filter={f.key} />
          </View>
          <Text style={[styles.filterName, i === current && styles.filterNameOn]}>{f.name}</Text>
        </Pressable>
      ))}
    </ScrollView>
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
  const [flash, setFlash] = useState<{ name: string; n: number } | null>(null);
  const send = useSendSnap();
  const progress = useSharedValue(0);

  const setFilter = (filter: string | null) => {
    setCapture((c) => (c ? { ...c, filter } : c));
    setFlash((f) => ({ name: FILTERS[filterIndex(filter)].name, n: (f?.n ?? 0) + 1 }));
  };
  const stepFilter = (delta: number) => {
    if (!capture) return;
    const next = filterIndex(capture.filter) + delta;
    if (next < 0 || next >= FILTERS.length) return;
    haptics.selection();
    setFilter(FILTERS[next].key);
  };
  const stepRef = useRef(stepFilter);
  stepRef.current = stepFilter;
  const swipe = Gesture.Pan()
    .activeOffsetX([-20, 20])
    .failOffsetY([-20, 20])
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 40 || Math.abs(e.velocityX) > 500) scheduleOnRN(stepRef.current, e.translationX < 0 ? 1 : -1);
    });

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 900);
    return () => clearTimeout(t);
  }, [flash]);

  /** Share something already on the phone (Instagram's gallery button). */
  const pickFromGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images', 'videos'],
      quality: 0.85,
      videoMaxDuration: MAX_GALLERY_VIDEO_S,
      videoQuality: ImagePicker.UIImagePickerControllerQualityType.High,
    });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const video = a.type === 'video';
    if (video && (a.duration ?? 0) > (MAX_GALLERY_VIDEO_S + 1) * 1000) {
      toast(`Pick a video up to ${MAX_GALLERY_VIDEO_S} seconds long.`, 'danger');
      return;
    }
    if ((a.fileSize ?? 0) > MAX_BYTES) {
      toast('That file is too big. Try a shorter video.', 'danger');
      return;
    }
    haptics.light();
    setCapture({ uri: a.uri, type: video ? 'video' : 'photo', mimeType: a.mimeType ?? undefined, filter: null });
  };

  /** One tap to your story, like Instagram's "Your story" button. */
  const postToStory = () => {
    if (!capture) return;
    send.mutate(
      { capture, recipients: [], toStory: true },
      {
        onSuccess: () => {
          haptics.success();
          toast('Added to your story.');
          keepMoment(capture).catch(() => undefined);
          setCapture(null);
          router.back();
        },
        onError: (e) => toast(friendlyError(e, "That didn't post. Try again."), 'danger'),
      },
    );
  };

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
        <Button title="Choose from gallery" variant="ghost" size="md" onPress={pickFromGallery} />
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
        <GestureDetector gesture={swipe}>
          <View style={StyleSheet.absoluteFill}>
            <Preview capture={capture} />
          </View>
        </GestureDetector>
        {flash ? (
          <Animated.View key={flash.n} entering={FadeIn.duration(150)} exiting={FadeOut.duration(250)} style={styles.flash} pointerEvents="none">
            <Text style={styles.flashText}>{flash.name}</Text>
          </Animated.View>
        ) : null}
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']} pointerEvents="box-none">
          <View style={styles.topBar}>
            <IconButton name="close" onPress={() => setCapture(null)} accessibilityLabel="Discard" tint={color.media.text} />
          </View>
          <View style={styles.previewActions}>
            <FilterStrip capture={capture} onChange={setFilter} />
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
              <View style={styles.sendRow}>
                <Pressable
                  onPress={postToStory}
                  disabled={send.isPending}
                  style={styles.storyPill}
                  accessibilityRole="button"
                  accessibilityLabel="Share to your story"
                >
                  <Icon name="plus" size={16} color={color.media.bg} />
                  <Text style={styles.storyPillText}>{send.isPending ? 'Posting…' : 'Your story'}</Text>
                </Pressable>
                <Pressable
                  onPress={() => setSendOpen(true)}
                  disabled={send.isPending}
                  style={styles.sendPill}
                  accessibilityRole="button"
                  accessibilityLabel="Send to people"
                >
                  <Text style={styles.sendPillText}>Send to</Text>
                  <Icon name="share" size={16} color={color.accent.on} />
                </Pressable>
              </View>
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
            <View style={styles.side}>
              <Pressable onPress={pickFromGallery} disabled={recording} style={styles.gallery} accessibilityRole="button" accessibilityLabel="Choose from your gallery">
                <Icon name="images" size={22} color={color.media.text} />
              </Pressable>
            </View>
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
    paddingBottom: space.lg,
    gap: space.lg,
  },
  filterRow: {
    paddingHorizontal: screenPadding,
    gap: space.md,
  },
  filterItem: {
    alignItems: 'center',
    gap: space.xs,
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: color.media.scrim,
  },
  thumbOn: {
    borderColor: color.media.text,
  },
  filterName: {
    fontFamily: font.sansMedium,
    fontSize: 11,
    lineHeight: 14,
    color: color.media.muted,
  },
  filterNameOn: {
    color: color.media.text,
  },
  flash: {
    position: 'absolute',
    top: '40%',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  flashText: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 42,
    color: color.media.text,
    textShadowColor: color.media.scrim,
    textShadowRadius: 12,
  },
  sendRow: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: screenPadding,
  },
  storyPill: {
    flex: 1,
    height: 48,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    backgroundColor: color.media.text,
  },
  storyPillText: {
    fontFamily: font.sansBold,
    fontSize: 15,
    lineHeight: 20,
    color: color.media.bg,
  },
  sendPill: {
    flex: 1,
    height: 48,
    borderRadius: radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    backgroundColor: color.accent.primary,
  },
  sendPillText: {
    fontFamily: font.sansBold,
    fontSize: 15,
    lineHeight: 20,
    color: color.accent.on,
  },
  gallery: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: color.media.text,
    alignItems: 'center',
    justifyContent: 'center',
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
