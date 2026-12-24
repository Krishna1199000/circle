import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, View, useWindowDimensions, type LayoutChangeEvent, type ViewToken } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused, useRouter } from 'expo-router';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Avatar, Icon, OnMedia, Text, color, font, radius, space, themedStyles, type IconName } from '@/ui';
import { haptics } from '@/lib/haptics';
import { relativeTime } from '@/features/circle/time';
import { compact } from '@/features/explore/format';
import { ShareSheet } from '@/features/share/ShareSheet';
import { useLaugh, useSaveMeme } from '@/features/social/api';
import type { Meme } from '@/types/social';
import { MemeView } from './MemeView';
import { MemeComments } from './MemeComments';
import { demoNotice, isDemo } from '@/features/demo/demo';

const DOUBLE_TAP_MS = 280;
const SIDE = space.lg;
/** Author row + actions + caption around the meme */
const CHROME = 44 + 52 + 86;

function Action({
  icon,
  emoji,
  count,
  on,
  onPress,
  a11y,
  vertical,
}: {
  icon?: IconName;
  emoji?: string;
  count?: number;
  on?: boolean;
  onPress: () => void;
  a11y: string;
  /** Reels layout: icon above its count */
  vertical?: boolean;
}) {
  const reduce = useReducedMotion();
  const pop = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Pressable
      onPress={() => {
        if (!reduce) pop.value = withSequence(withSpring(1.35, { damping: 6, stiffness: 420 }), withSpring(1));
        onPress();
      }}
      hitSlop={space.sm}
      style={vertical ? styles.actionVertical : styles.action}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Animated.View style={style}>
        {emoji ? (
          <Text style={[vertical ? styles.emojiBig : styles.emoji, !on && styles.emojiOff]}>{emoji}</Text>
        ) : (
          <Icon name={icon as IconName} size={vertical ? 30 : 26} filled={on} color={on ? color.accent.sheen : color.media.text} />
        )}
      </Animated.View>
      {count != null ? <Text style={[styles.count, on && styles.countOn]}>{compact(count)}</Text> : null}
    </Pressable>
  );
}

/** A ready-made meme from the web: shown whole at its own shape (captions are part of the picture). */
export function WebMemeImage({ uri, width, maxHeight }: { uri: string; width: number; maxHeight?: number }) {
  const [ratio, setRatio] = useState(1);
  const height = Math.round(Math.min(width / ratio, maxHeight ?? Infinity));
  return (
    <View style={[styles.web, { width, height }]}>
      <Image
        source={{ uri }}
        style={styles.fill}
        contentFit="contain"
        transition={200}
        onLoad={(e) => {
          const { width: w, height: h } = e.source;
          if (w > 0 && h > 0) setRatio(w / h);
        }}
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

/**
 * A video meme, Reels style: full screen, plays while it's on screen (and loops), tap to mute,
 * hold to pause, double tap to laugh. Actions down the right edge, caption bottom left.
 */
function VideoMemePage({
  meme,
  width,
  height,
  bottomInset,
  active,
  muted,
  onToggleMute,
  onComments,
  onShare,
}: {
  meme: Meme;
  width: number;
  height: number;
  bottomInset: number;
  active: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onComments: () => void;
  onShare: () => void;
}) {
  const focused = useIsFocused();
  const reduce = useReducedMotion();
  const laugh = useLaugh();
  const save = useSaveMeme();
  const v = meme.video;
  // HLS has the sound but only Safari plays it on the web; the MP4 works everywhere
  const src = (Platform.OS === 'web' ? (v?.mp4 ?? v?.hls) : (v?.hls ?? v?.mp4)) ?? null;
  const player = useVideoPlayer(src, (p) => {
    p.loop = true;
    p.muted = muted;
    p.timeUpdateEventInterval = 0.25;
  });
  const [ready, setReady] = useState(false);
  const [held, setHeld] = useState(false);
  const [flash, setFlash] = useState<{ muted: boolean; n: number } | null>(null);
  const progress = useSharedValue(0);
  const burst = useSharedValue(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ext = meme.external;
  const portrait = v?.width && v?.height ? v.width / v.height < 0.75 : false;

  useEffect(() => {
    const status = player.addListener('statusChange', ({ status: s }) => setReady(s === 'readyToPlay'));
    const time = player.addListener('timeUpdate', ({ currentTime }) => {
      if (player.duration > 0) progress.value = currentTime / player.duration;
    });
    return () => {
      status.remove();
      time.remove();
    };
  }, [player, progress]);

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  useEffect(() => {
    if (active && focused && !held) player.play();
    else player.pause();
  }, [active, focused, held, player]);

  // Leaving a reel rewinds it, so coming back starts from the top
  useEffect(() => {
    if (!active) {
      player.currentTime = 0;
      progress.value = 0;
    }
  }, [active, player, progress]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 700);
    return () => clearTimeout(t);
  }, [flash]);

  useEffect(() => () => {
    if (tapTimer.current) clearTimeout(tapTimer.current);
  }, []);

  const doLaugh = () => {
    haptics.light();
    laugh.mutate(meme.id);
  };

  const onTap = () => {
    if (tapTimer.current) {
      // Second tap: laugh
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
      if (!reduce) burst.value = withSequence(withSpring(1, { damping: 8, stiffness: 300 }), withDelay(350, withTiming(0, { duration: 250 })));
      if (!meme.laughed) doLaugh();
      else haptics.light();
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      setFlash((f) => ({ muted: !muted, n: (f?.n ?? 0) + 1 }));
      onToggleMute();
    }, DOUBLE_TAP_MS);
  };

  const burstStyle = useAnimatedStyle(() => ({
    opacity: burst.value,
    transform: [{ scale: 0.5 + burst.value * 0.9 }, { rotate: `${(1 - burst.value) * -20}deg` }],
  }));
  const barStyle = useAnimatedStyle(() => ({ width: `${Math.min(1, progress.value) * 100}%` }));

  return (
    <View style={[styles.page, { width, height }]}>
      <Image source={{ uri: meme.image }} style={styles.fill} contentFit="cover" blurRadius={portrait ? 0 : 40} />
      {portrait ? null : <View style={[styles.fill, styles.dim]} />}
      <VideoView player={player} style={styles.video} contentFit={portrait ? 'cover' : 'contain'} nativeControls={false} />
      {!ready ? <Image source={{ uri: meme.image }} style={styles.fill} contentFit={portrait ? 'cover' : 'contain'} /> : null}

      <Pressable
        style={styles.fill}
        onPress={onTap}
        onLongPress={() => setHeld(true)}
        onPressOut={() => setHeld(false)}
        delayLongPress={220}
        accessibilityRole="button"
        accessibilityLabel={muted ? 'Turn sound on' : 'Mute'}
        accessibilityHint="Double tap to laugh, hold to pause"
      />

      <Animated.View pointerEvents="none" style={[styles.burst, burstStyle]}>
        <Text style={styles.burstText}>😂</Text>
      </Animated.View>
      {flash ? (
        <Animated.View key={flash.n} entering={FadeIn.duration(120)} exiting={FadeOut.duration(200)} pointerEvents="none" style={styles.burst}>
          <View style={styles.muteFlash}>
            <Icon name={flash.muted ? 'muted' : 'sound'} size={28} color={color.media.text} />
          </View>
        </Animated.View>
      ) : null}

      <LinearGradient colors={color.media.heavyFade} style={styles.reelFade} pointerEvents="none" />

      <View style={[styles.reelSide, { bottom: bottomInset + space.xl }]}>
        <Action emoji="😂" count={meme.laughs} on={meme.laughed} onPress={doLaugh} a11y={meme.laughed ? 'Un-laugh' : 'Laugh'} vertical />
        <Action icon="chat" count={meme.comment_count} onPress={onComments} a11y="Comments" vertical />
        <Action icon="share" onPress={onShare} a11y="Send to a friend" vertical />
        <Action
          icon="bookmark"
          on={meme.saved}
          onPress={() => {
            haptics.selection();
            save.mutate(meme.id);
          }}
          a11y={meme.saved ? 'Unsave' : 'Save'}
          vertical
        />
      </View>

      <View style={[styles.reelInfo, { bottom: bottomInset + space.lg }]} pointerEvents="box-none">
        <View style={styles.by}>
          <Avatar size={32} initial={(ext?.source ?? meme.author.name).replace(/^r\//, '')} uri={ext ? null : meme.author.photo} />
          <Text style={styles.author}>{ext ? ext.source : meme.author.is_me ? 'you' : meme.author.name}</Text>
          {meme.tag ? <Text style={styles.reelTag}>#{meme.tag}</Text> : null}
        </View>
        <Text style={styles.caption} numberOfLines={2}>
          {ext ? ext.title : meme.top}
        </Text>
      </View>

      <View style={[styles.reelTrack, { bottom: bottomInset }]} pointerEvents="none">
        <Animated.View style={[styles.reelBar, barStyle]} />
      </View>
    </View>
  );
}

/** One meme, one screen, laid out like an Instagram post over a blurred wash of the image. */
function MemePage({
  meme,
  width,
  height,
  bottomInset,
  first,
  onComments,
  onShare,
}: {
  meme: Meme;
  width: number;
  height: number;
  bottomInset: number;
  first: boolean;
  onComments: () => void;
  onShare: () => void;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const laugh = useLaugh();
  const save = useSaveMeme();
  const lastTap = useRef(0);
  const ext = meme.external;
  const burst = useSharedValue(0);
  const burstStyle = useAnimatedStyle(() => ({
    opacity: burst.value,
    transform: [{ scale: 0.5 + burst.value * 0.9 }, { rotate: `${(1 - burst.value) * -20}deg` }],
  }));

  const doLaugh = () => {
    haptics.light();
    laugh.mutate(meme.id);
  };

  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (!reduce) burst.value = withSequence(withSpring(1, { damping: 8, stiffness: 300 }), withDelay(350, withTiming(0, { duration: 250 })));
      if (!meme.laughed) doLaugh();
      else haptics.light();
    } else lastTap.current = now;
  };

  // The meme is as big as it can be while the post chrome still fits above the tab bar
  const usable = height - bottomInset - space.lg;
  const memeW = Math.max(200, Math.min(width - SIDE * 2, usable - CHROME, 560));

  return (
    <View style={[styles.page, { width, height }]}>
      <Image source={{ uri: meme.image }} style={styles.fill} contentFit="cover" blurRadius={40} />
      <View style={[styles.fill, styles.dim]} />

      <View style={[styles.post, { height: usable }]}>
        <View style={{ width: memeW }}>
          {ext ? (
            <View style={styles.by}>
              <Avatar size={32} initial={ext.source.replace(/^r\//, '')} />
              <Text style={styles.author}>{ext.source}</Text>
              <Text style={styles.time}>· trending</Text>
              {meme.tag ? <Text style={styles.tag}>#{meme.tag}</Text> : null}
            </View>
          ) : (
            <Pressable
              onPress={() => (isDemo(meme.author.id) ? demoNotice() : !meme.author.is_me && router.push({ pathname: '/user/[id]', params: { id: meme.author.id } }))}
              style={styles.by}
              accessibilityRole="button"
              accessibilityLabel={`By ${meme.author.name}`}
            >
              <Avatar size={32} initial={meme.author.name} uri={meme.author.photo} ring={!!meme.author.photo} />
              <Text style={styles.author}>{meme.author.is_me ? 'you' : meme.author.name}</Text>
              <Text style={styles.time}>· {relativeTime(meme.created_at)}</Text>
              {meme.tag ? <Text style={styles.tag}>#{meme.tag}</Text> : null}
            </Pressable>
          )}

          <Pressable onPress={onTap} accessibilityHint="Double tap to laugh">
            {ext ? (
              <WebMemeImage uri={meme.image} width={memeW} maxHeight={Math.max(memeW, usable - CHROME)} />
            ) : (
              <MemeView image={meme.image} top={meme.top} bottom={meme.bottom} width={memeW} />
            )}
            <Animated.View pointerEvents="none" style={[styles.burst, burstStyle]}>
              <Text style={styles.burstText}>😂</Text>
            </Animated.View>
          </Pressable>

          <View style={styles.actions}>
            <Action emoji="😂" count={meme.laughs} on={meme.laughed} onPress={doLaugh} a11y={meme.laughed ? 'Un-laugh' : 'Laugh'} />
            <Action icon="chat" count={meme.comment_count} onPress={onComments} a11y="Comments" />
            <Action icon="share" count={ext ? undefined : meme.shares} onPress={onShare} a11y="Send to a friend" />
            <View style={styles.flex} />
            <Action
              icon="bookmark"
              on={meme.saved}
              onPress={() => {
                haptics.selection();
                save.mutate(meme.id);
              }}
              a11y={meme.saved ? 'Unsave' : 'Save'}
            />
          </View>

          <Text style={styles.caption} numberOfLines={2}>
            {ext ? (
              ext.title
            ) : (
              <>
                <Text style={styles.author}>{meme.author.is_me ? 'you' : meme.author.name} </Text>
                {meme.top}
                {meme.bottom ? ` / ${meme.bottom}` : ''}
              </>
            )}
          </Text>
          <Pressable onPress={onComments} accessibilityRole="button" accessibilityLabel="View comments" style={styles.viewAll}>
            <Text style={styles.time}>{meme.comment_count ? meme.comment_count === 1 ? 'view 1 comment' : `view all ${meme.comment_count} comments` : 'add a comment…'}</Text>
          </Pressable>
        </View>
      </View>

      {first ? (
        <Animated.View entering={FadeIn.delay(600)} pointerEvents="none" style={[styles.hint, { bottom: bottomInset + space.xs }]}>
          <Icon name="send" size={13} color={color.media.text} />
          <Text style={styles.hintText}>swipe up for more</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Memes, scrolled like Instagram: one per screen, snap to the next, double tap to laugh,
 * comments in a sheet, send to friends.
 */
export function MemePager({
  memes,
  startId,
  bottomInset,
  refreshing,
  onRefresh,
  onSeen,
}: {
  memes: Meme[];
  startId?: string;
  bottomInset: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Called with each meme that comes into view */
  onSeen?: (id: string) => void;
}) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const start = Math.max(0, startId ? memes.findIndex((m) => m.id === startId) : 0);
  const [active, setActive] = useState(start);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  // Sound on like Reels; browsers only autoplay muted, so the web starts silent
  const [muted, setMuted] = useState(Platform.OS === 'web');
  const current = memes[active];

  const seen = useRef(onSeen);
  seen.current = onSeen;
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const v = viewableItems[0];
    if (v?.index != null) setActive(v.index);
    if (v?.key) seen.current?.(String(v.key));
  }).current;

  const onLayout = useCallback((e: LayoutChangeEvent) => setHeight(Math.round(e.nativeEvent.layout.height)), []);

  return (
    <>
      <OnMedia>
        <View style={styles.root} onLayout={onLayout}>
          {height ? (
            <FlatList
              data={memes}
              keyExtractor={(m) => m.id}
              pagingEnabled
              snapToInterval={height}
              snapToAlignment="start"
              decelerationRate="fast"
              disableIntervalMomentum
              showsVerticalScrollIndicator={false}
              initialScrollIndex={start}
              getItemLayout={(_d, i) => ({ length: height, offset: height * i, index: i })}
              onViewableItemsChanged={onViewable}
              viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
              windowSize={3}
              initialNumToRender={2}
              refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={color.media.text} /> : undefined}
              renderItem={({ item, index }) =>
                item.video ? (
                  <VideoMemePage
                    meme={item}
                    width={width}
                    height={height}
                    bottomInset={bottomInset}
                    active={index === active && !commentsOpen && !shareOpen}
                    muted={muted}
                    onToggleMute={() => setMuted((m) => !m)}
                    onComments={() => {
                      setActive(index);
                      if (isDemo(item.id)) return demoNotice();
                      setCommentsOpen(true);
                    }}
                    onShare={() => {
                      setActive(index);
                      if (isDemo(item.id)) return demoNotice();
                      setShareOpen(true);
                    }}
                  />
                ) : (
                <MemePage
                  meme={item}
                  width={width}
                  height={height}
                  bottomInset={bottomInset}
                  first={index === 0 && active === 0}
                  onComments={() => {
                    setActive(index);
                    if (isDemo(item.id)) return demoNotice();
                      setCommentsOpen(true);
                  }}
                  onShare={() => {
                    setActive(index);
                    if (isDemo(item.id)) return demoNotice();
                      setShareOpen(true);
                  }}
                />
                )
              }
            />
          ) : null}
        </View>
      </OnMedia>
      {current ? (
        <>
          <MemeComments memeId={current.id} count={current.comment_count} visible={commentsOpen} onClose={() => setCommentsOpen(false)} />
          <ShareSheet payload={`meme:${current.id}`} visible={shareOpen} onClose={() => setShareOpen(false)} title="Send this meme" />
        </>
      ) : null}
    </>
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
  page: {
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  dim: {
    backgroundColor: color.media.scrim,
  },
  // Explicit size: on web the video element otherwise keeps its intrinsic 300×150
  video: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  reelFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '40%',
  },
  reelSide: {
    position: 'absolute',
    right: space.md,
    alignItems: 'center',
    gap: space.xl,
  },
  reelInfo: {
    position: 'absolute',
    left: SIDE,
    right: 80,
    gap: space.xs,
  },
  reelTag: {
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 16,
    color: color.accent.sheen,
  },
  reelTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: color.media.track,
  },
  // Out of flow and childless, so animating its width lays nothing else out again
  reelBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: color.media.text,
  },
  muteFlash: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.media.scrim,
  },
  actionVertical: {
    alignItems: 'center',
    gap: 4,
  },
  emojiBig: {
    fontSize: 30,
    lineHeight: 36,
  },
  web: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  post: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  by: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 44,
  },
  author: {
    fontFamily: font.sansBold,
    fontSize: 14,
    lineHeight: 18,
    color: color.media.text,
  },
  time: {
    fontFamily: font.sansMedium,
    fontSize: 13,
    lineHeight: 17,
    color: color.media.muted,
  },
  tag: {
    marginLeft: 'auto',
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 16,
    color: color.accent.sheen,
  },
  burst: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  burstText: {
    fontSize: 110,
    lineHeight: 130,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    height: 52,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emoji: {
    fontSize: 24,
    lineHeight: 30,
  },
  emojiOff: {
    opacity: 0.9,
  },
  count: {
    fontFamily: font.sansBold,
    fontSize: 14,
    lineHeight: 18,
    color: color.media.text,
  },
  countOn: {
    color: color.accent.sheen,
  },
  caption: {
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 19,
    color: color.media.text,
  },
  viewAll: {
    marginTop: 4,
  },
  hint: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  hintText: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 14,
    color: color.media.text,
  },
}));
