import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button, Icon, IconButton, Input, Screen, StateView, Text, color, font, radius, space, themedStyles, MediaView, EasedGradient, enter } from '@/ui';
import { haptics } from '@/lib/haptics';
import { endLive, liveHeartbeat, startLive, useLiveChat } from './api';
import { LiveChatOverlay } from './LiveChat';

type Phase = 'setup' | 'countdown' | 'live' | 'ended';
/** Aim for about three frames a second; slower phones simply send fewer */
const FRAME_MS = 330;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Go live from your phone. Streaming ingest (Mux / Cloudflare Stream live inputs) plugs in where the
 * stream starts. Live chat is real (Realtime broadcast).
 */
export function GoLiveScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [camPerm, requestCam] = useCameraPermissions();
  const [micPerm, requestMic] = useMicrophonePermissions();
  const [phase, setPhase] = useState<Phase>('setup');
  const [title, setTitle] = useState('');
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [peak, setPeak] = useState(0);
  const [messageCount, setMessageCount] = useState(0);
  const [streamId, setStreamId] = useState<string | null>(null);
  const [pictureSize, setPictureSize] = useState<string | undefined>();
  const camera = useRef<CameraView>(null);
  const chat = useLiveChat(phase === 'live' ? streamId : null, { host: true });
  const viewers = chat.viewers;

  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) {
      haptics.success();
      setPhase('live');
      return;
    }
    if (count === 3) {
      // Register while the countdown runs, so the squad's notification goes out as you go live
      startLive(title).then((id) => setStreamId(id ?? `me-${Date.now()}`));
    }
    haptics.light();
    const t = setTimeout(() => setCount((c) => c - 1), 900);
    return () => clearTimeout(t);
  }, [phase, count, title]);

  useEffect(() => {
    if (phase !== 'live') return;
    const t = setInterval(() => {
      setElapsed((e) => e + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => setPeak((p) => Math.max(p, viewers)), [viewers]);

  // Keeps the stream listed (and tells the server the audience size)
  const viewersRef = useRef(0);
  viewersRef.current = viewers;
  useEffect(() => {
    if (phase !== 'live' || !streamId || streamId.startsWith('me-')) return;
    const id = streamId;
    liveHeartbeat(id, viewersRef.current);
    const t = setInterval(() => liveHeartbeat(id, viewersRef.current), 20_000);
    return () => clearInterval(t);
  }, [phase, streamId]);

  // Close the stream however the screen is left (back gesture, app switch to another screen)
  const liveRef = useRef<{ id: string | null; live: boolean }>({ id: null, live: false });
  liveRef.current = { id: streamId, live: phase === 'live' };
  useEffect(
    () => () => {
      const { id, live } = liveRef.current;
      if (live && id && !id.startsWith('me-')) endLive(id);
    },
    [],
  );

  // The picture viewers see: small JPEG frames, one after another, as fast as the phone takes them
  useEffect(() => {
    if (phase !== 'live' || !streamId) return;
    let stopped = false;
    const loop = async () => {
      while (!stopped) {
        const started = Date.now();
        try {
          const shot = await camera.current?.takePictureAsync({ quality: 0.3, base64: true, skipProcessing: true, shutterSound: false, imageType: 'jpg' });
          // Realtime takes messages up to ~250 KB; a frame that big would only stall the room
          if (!stopped && shot?.base64 && shot.base64.length < 200_000) chat.sendFrame(shot.base64);
        } catch {
          // A dropped frame is fine; the next one follows
        }
        await new Promise((r) => setTimeout(r, Math.max(150, FRAME_MS - (Date.now() - started))));
      }
    };
    loop();
    return () => {
      stopped = true;
    };
    // chat.sendFrame is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, streamId]);

  /** Smallest picture size that still looks fine on a phone, so frames stay light. */
  const pickPictureSize = async () => {
    try {
      const sizes = (await camera.current?.getAvailablePictureSizesAsync()) ?? [];
      const preset = ['640x480', 'Medium', 'Low', 'vga640x480'].find((s) => sizes.includes(s));
      if (preset) return setPictureSize(preset);
      const parsed = sizes
        .map((s) => {
          const [w, h] = s.split('x').map(Number);
          return { s, w: Math.max(w, h), h: Math.min(w, h) };
        })
        .filter((x) => x.h >= 360)
        .sort((a, b) => a.w * a.h - b.w * b.h);
      if (parsed[0]) setPictureSize(parsed[0].s);
    } catch {
      // Default size works, just heavier
    }
  };

  const finish = () => {
    haptics.light();
    setMessageCount(chat.messages.length);
    chat.sendEnd();
    if (streamId && !streamId.startsWith('me-')) endLive(streamId);
    setPhase('ended');
  };

  if (!camPerm || !micPerm) return <Screen>{null}</Screen>;

  if (!camPerm.granted || !micPerm.granted) {
    const blocked = (!camPerm.granted && !camPerm.canAskAgain) || (!micPerm.granted && !micPerm.canAskAgain);
    return (
      <Screen>
        <View style={styles.permTop}>
          <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close" />
        </View>
        <StateView
          icon="live"
          title="Camera and mic, please."
          body="Going live needs your camera and microphone. Nothing streams until you tap Go live."
          actionLabel={blocked ? 'Open settings' : 'Allow'}
          actionVariant="primary"
          onAction={async () => {
            if (blocked) Linking.openSettings();
            else {
              await requestCam();
              await requestMic();
            }
          }}
        />
      </Screen>
    );
  }

  if (phase === 'ended') {
    return (
      <Screen footer={<Button title="Done" onPress={() => router.back()} />}>
        <Animated.View entering={FadeIn.duration(500)} style={styles.ended}>
          <Text variant="overline" tone="tertiary">
            Stream ended
          </Text>
          <Text variant="display" numeric>{clock(elapsed)}</Text>
          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text variant="h1">{peak}</Text>
              <Text variant="caption" tone="tertiary">
                Peak viewers
              </Text>
            </View>
            <View style={styles.stat}>
              <Text variant="h1">{messageCount}</Text>
              <Text variant="caption" tone="tertiary">
                Messages
              </Text>
            </View>
          </View>
          <Text variant="secondary" tone="secondary">
            Nice one. Your next night out could be a vlog too.
          </Text>
        </Animated.View>
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing={facing}
        mode="picture"
        animateShutter={false}
        pictureSize={pictureSize}
        onCameraReady={pickPictureSize}
      />
      <LinearGradient colors={[color.media.scrim, 'transparent']} style={styles.topFade} pointerEvents="none" />
      <EasedGradient colors={color.photoFade} style={styles.bottomFade} pointerEvents="none" />

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <IconButton
          name="close"
          onPress={() => (phase === 'live' ? finish() : router.back())}
          accessibilityLabel={phase === 'live' ? 'End stream' : 'Close'}
        />
        {phase === 'live' ? (
          <Animated.View entering={FadeIn.duration(300)} style={styles.liveMeta}>
            <MediaView style={styles.livePill}>
              <View style={styles.liveDot} />
              <Text variant="overline">Live</Text>
              <Text variant="caption" numeric>{clock(elapsed)}</Text>
            </MediaView>
            <MediaView style={styles.livePill}>
              <Icon name="eye" size={12} />
              <Text variant="caption">{viewers}</Text>
            </MediaView>
          </Animated.View>
        ) : (
          <View style={styles.flex} />
        )}
        <IconButton name="flip" onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))} accessibilityLabel="Flip camera" />
      </View>

      {phase === 'countdown' ? (
        <View style={styles.countWrap} pointerEvents="none">
          <Animated.Text key={count} entering={FadeIn.duration(250)} style={styles.count}>
            {count}
          </Animated.Text>
        </View>
      ) : null}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.md }]}>
        {phase === 'setup' ? (
          <Animated.View entering={enter.rise} style={styles.setup}>
            <Text variant="h2">What's happening?</Text>
            <Input value={title} onChangeText={setTitle} placeholder="Pre-drinks at Bandra, come through" maxLength={80} />
            <Text variant="caption" tone="secondary">
              Your Circle gets a notification. Anyone on Circle can watch.
            </Text>
            <Button title="Go live" onPress={() => setPhase('countdown')} disabled={!title.trim()} />
          </Animated.View>
        ) : phase === 'live' ? (
          <LiveChatOverlay messages={chat.messages} onSend={chat.send} />
        ) : null}
      </View>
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
  permTop: {
    marginLeft: -space.md,
    paddingTop: space.sm,
    marginBottom: space.xl,
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 160,
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '55%',
  },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.sm,
  },
  liveMeta: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.sm,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    minHeight: 32,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.state.danger,
  },
  countWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    fontFamily: font.display,
    fontSize: 120,
    lineHeight: 140,
    color: color.text.primary,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
  },
  setup: {
    gap: space.md,
  },
  ended: {
    flex: 1,
    justifyContent: 'center',
    gap: space.lg,
  },
  stats: {
    flexDirection: 'row',
    gap: space.xxxl,
    marginVertical: space.lg,
  },
  stat: {
    gap: space.xs,
  },
}));
