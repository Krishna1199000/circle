import { scheduleOnRN } from 'react-native-worklets';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused } from 'expo-router';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Icon, Text, Wordmark, color, radius, space, themedStyles, EasedGradient } from '@/ui';
import type { MontageClip } from '@/types/memories';

const FADE_MS = 550;
const TITLE_MS = 2300;

function Segment({ state, progress }: { state: 'done' | 'active' | 'todo'; progress: SharedValue<number> }) {
  const fill = useAnimatedStyle(() => ({ width: `${(state === 'done' ? 1 : state === 'active' ? progress.value : 0) * 100}%` }));
  return (
    <View style={styles.segment}>
      <Animated.View style={[styles.segmentFill, fill]} />
    </View>
  );
}

/** Slow push-in and drift, alternating direction shot to shot (Ken Burns). */
function KenBurns({ uri, index, progress, live, reduce }: { uri: string; index: number; progress: SharedValue<number>; live: boolean; reduce: boolean }) {
  const dir = index % 2 === 0 ? 1 : -1;
  const style = useAnimatedStyle(() => {
    const p = live && !reduce ? progress.value : 1;
    return {
      transform: [{ scale: reduce ? 1.04 : 1.05 + 0.11 * p }, { translateX: reduce ? 0 : dir * (-10 + 20 * p) }, { translateY: reduce ? 0 : -6 * p }],
    };
  });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
    </Animated.View>
  );
}

function ClipVideo({ uri, playing, muted }: { uri: string; playing: boolean; muted: boolean }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.muted = true;
  });
  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [playing, player]);
  return <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />;
}

function Shot({
  clip,
  index,
  progress,
  live,
  playing,
  muted,
  reduce,
}: {
  clip: MontageClip;
  index: number;
  progress: SharedValue<number>;
  live: boolean;
  playing: boolean;
  muted: boolean;
  reduce: boolean;
}) {
  return (
    <Animated.View entering={FadeIn.duration(FADE_MS)} style={StyleSheet.absoluteFill}>
      {clip.type === 'photo' ? (
        <KenBurns uri={clip.uri} index={index} progress={progress} live={live} reduce={reduce} />
      ) : (
        <>
          {clip.poster ? <Image source={{ uri: clip.poster }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          {live ? <ClipVideo uri={clip.uri} playing={playing} muted={muted} /> : null}
        </>
      )}
    </Animated.View>
  );
}

/**
 * Plays a mini vlog made from photos and clips: slow camera motion on photos, cross-fades,
 * a title card, place captions and a closing card. Tap to pause.
 */
export function MontagePlayer({
  clips,
  title,
  subtitle,
  autoPlay = true,
  loop = false,
  onEnd,
  style,
  controls = true,
}: {
  clips: MontageClip[];
  title?: string;
  subtitle?: string;
  autoPlay?: boolean;
  loop?: boolean;
  onEnd?: () => void;
  style?: StyleProp<ViewStyle>;
  controls?: boolean;
}) {
  const reduce = useReducedMotion();
  const focused = useIsFocused();
  const [index, setIndex] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [paused, setPaused] = useState(!autoPlay);
  const [ended, setEnded] = useState(false);
  const [showTitle, setShowTitle] = useState(!!title);
  const [muted, setMuted] = useState(true);
  const progress = useSharedValue(0);
  const clipsRef = useRef(clips);
  clipsRef.current = clips;

  const playing = !paused && !ended && focused;
  const clip = clips[index];

  const indexRef = useRef(index);
  indexRef.current = index;

  const next = useCallback(() => {
    const i = indexRef.current;
    progress.value = 0;
    if (i + 1 < clipsRef.current.length) {
      setPrev(i);
      setIndex(i + 1);
    } else {
      setEnded(true);
    }
  }, [progress]);

  // Drive the current shot; resume from where it paused
  useEffect(() => {
    if (!clip || !playing) {
      cancelAnimation(progress);
      return;
    }
    const remaining = Math.max(60, (1 - progress.value) * clip.duration_s * 1000);
    progress.value = withTiming(1, { duration: remaining, easing: Easing.linear }, (finished) => {
      if (finished) scheduleOnRN(next);
    });
    return () => cancelAnimation(progress);
  }, [index, playing, clip, next, progress]);

  useEffect(() => {
    if (!showTitle) return;
    const t = setTimeout(() => setShowTitle(false), TITLE_MS);
    return () => clearTimeout(t);
  }, [showTitle]);

  // Let the old shot sit under the new one until the fade completes
  useEffect(() => {
    if (prev === null) return;
    const t = setTimeout(() => setPrev(null), FADE_MS + 50);
    return () => clearTimeout(t);
  }, [prev]);

  useEffect(() => {
    if (!ended) return;
    onEnd?.();
    if (!loop) return;
    const t = setTimeout(() => replay(), 1800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);

  const replay = () => {
    progress.value = 0;
    setPrev(null);
    setIndex(0);
    setEnded(false);
    setPaused(false);
    setShowTitle(!!title);
  };

  if (!clip) return <View style={[styles.root, style]} />;

  const hasVideo = clips.some((c) => c.type === 'video');

  return (
    <Pressable
      onPress={() => (ended ? replay() : setPaused((p) => !p))}
      style={[styles.root, style]}
      accessibilityRole="button"
      accessibilityLabel={ended ? 'Play again' : paused ? 'Play' : 'Pause'}
    >
      {prev !== null && clips[prev] ? (
        <View style={StyleSheet.absoluteFill}>
          {clips[prev].type === 'photo' ? (
            <KenBurns uri={clips[prev].uri} index={prev} progress={progress} live={false} reduce={reduce} />
          ) : clips[prev].poster ? (
            <Image source={{ uri: clips[prev].poster ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : null}
        </View>
      ) : null}
      <Shot key={`${clip.id}-${index}`} clip={clip} index={index} progress={progress} live playing={playing} muted={muted} reduce={reduce} />

      <EasedGradient colors={color.topFade} style={styles.topFade} pointerEvents="none" />
      <EasedGradient colors={color.photoFade} locations={[0.55, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />

      <View style={styles.segments} pointerEvents="none">
        {clips.map((c, i) => (
          <Segment key={`${c.id}-${i}`} state={i < index || ended ? 'done' : i === index ? 'active' : 'todo'} progress={progress} />
        ))}
      </View>

      {showTitle && title ? (
        <Animated.View entering={FadeIn.duration(500)} exiting={FadeOut.duration(500)} style={styles.titleCard} pointerEvents="none">
          <Text variant="display" align="center" style={styles.titleText}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="secondaryMedium" tone="secondary" align="center">
              {subtitle}
            </Text>
          ) : null}
        </Animated.View>
      ) : clip.caption && !ended ? (
        <Animated.View key={`cap-${index}`} entering={FadeInDown.duration(400)} style={styles.caption} pointerEvents="none">
          <Icon name="pin" size={13} filled color={color.media.text} />
          <Text variant="caption" numberOfLines={1}>
            {clip.caption}
          </Text>
        </Animated.View>
      ) : null}

      {ended ? (
        <Animated.View entering={FadeIn.duration(500)} style={styles.endCard}>
          <Text variant="caption" tone="secondary">
            Made with
          </Text>
          <Wordmark size={30} />
          <View style={styles.replay}>
            <Icon name="play" size={14} filled />
            <Text variant="caption">Play again</Text>
          </View>
        </Animated.View>
      ) : paused ? (
        <View style={styles.pauseBadge} pointerEvents="none">
          <Icon name="play" size={26} filled />
        </View>
      ) : null}

      {controls && hasVideo && !ended ? (
        <Pressable onPress={() => setMuted((m) => !m)} style={styles.sound} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel={muted ? 'Unmute' : 'Mute'}>
          <Icon name={muted ? 'muted' : 'sound'} size={16} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  root: {
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    borderRadius: radius.lg,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 90,
  },
  segments: {
    position: 'absolute',
    top: space.sm,
    left: space.sm,
    right: space.sm,
    flexDirection: 'row',
    gap: 3,
  },
  segment: {
    flex: 1,
    height: 2,
    borderRadius: 1,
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
  titleCard: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: space.xxl,
    gap: space.xs,
  },
  titleText: {
    textShadowColor: color.media.scrim,
    textShadowRadius: 12,
  },
  caption: {
    position: 'absolute',
    left: space.md,
    bottom: space.md,
    maxWidth: '80%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: color.fill.onPhoto,
  },
  endCard: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    backgroundColor: color.glass,
  },
  replay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  pauseBadge: {
    position: 'absolute',
    alignSelf: 'center',
    top: '42%',
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.onPhoto,
  },
  sound: {
    position: 'absolute',
    right: space.md,
    bottom: space.md,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.onPhoto,
  },
}));
