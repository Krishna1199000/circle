import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { scheduleOnRN } from 'react-native-worklets';
import { Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type FlatList } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useQueryClient } from '@tanstack/react-query';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { ActionSheet, Avatar, Icon, IconButton, Sheet, Skeleton, Text, color, font, radius, space, spring, toast, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { rpc } from '@/lib/rpc';
import { haptics } from '@/lib/haptics';
import { useUserId } from '@/features/auth/session';
import { relativeTime } from '@/features/circle/time';
import { markStoryViewed, snapKeys, useDeleteStory, useStories, useStoryViewers } from './api';
import { FilterLayer } from './filters';
import { confirm } from '@/lib/confirm';
import type { StoryGroup, StoryItem } from '@/types/models';

const PHOTO_MS = 5000;
const BAR = 64;
const QUICK = ['🔥', '😂', '😍', '👏', '😮', '😢'];
/** Sound on or off for every video story, like Instagram: remembered while the app is open */
let soundOn = true;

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

/**
 * Reports how long the story runs once it can be shown; the page owns the clock. `playing` only
 * pauses and resumes: the video keeps its source while paused, so it carries on from the same frame.
 */
function StoryMedia({
  story,
  active,
  playing,
  muted,
  onEnd,
  onReady,
}: {
  story: StoryItem;
  active: boolean;
  playing: boolean;
  muted: boolean;
  onEnd: () => void;
  onReady: (ms: number) => void;
}) {
  const url = useSignedUrl('stories', story.media_key);
  const video = story.media_type === 'video';
  const player = useVideoPlayer(video && active ? (url.data ?? null) : null);
  // A landscape photo from the gallery sits whole on a blurred copy of itself instead of being cropped
  const [wide, setWide] = useState(false);

  useEffect(() => {
    if (!url.data || !active) return;
    if (!video) {
      onReady(PHOTO_MS);
      return;
    }
    const status = player.addListener('statusChange', ({ status: s }) => {
      if (s === 'readyToPlay') onReady(Math.max(1000, player.duration * 1000));
    });
    const end = player.addListener('playToEnd', onEnd);
    return () => {
      status.remove();
      end.remove();
    };
    // onEnd/onReady are recreated per story; the story key remounts this component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url.data, video, player, active]);

  useEffect(() => {
    if (!video || !url.data || !active) return;
    player.muted = muted;
    if (playing) player.play();
    else player.pause();
  }, [video, url.data, active, playing, muted, player]);

  if (!url.data) return <Skeleton fill corner={0} />;
  if (video && active) {
    return (
      <>
        <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />
        <FilterLayer filter={story.filter} />
      </>
    );
  }
  return (
    <>
      {wide ? <Image source={{ uri: url.data }} style={styles.fill} contentFit="cover" blurRadius={30} /> : null}
      <Image
        source={{ uri: url.data }}
        style={styles.fill}
        contentFit={wide ? 'contain' : 'cover'}
        transition={150}
        onLoad={(e) => setWide(e.source.width > e.source.height * 1.05)}
      />
      <FilterLayer filter={story.filter} />
    </>
  );
}

/** Warms the next photo so tapping forward shows it straight away. */
function Prefetch({ story }: { story: StoryItem | undefined }) {
  const url = useSignedUrl('stories', story?.media_type === 'photo' ? story.media_key : null);
  useEffect(() => {
    if (url.data) Image.prefetch(url.data).catch(() => undefined);
  }, [url.data]);
  return null;
}

/** Who watched one of your stories. */
function ViewersSheet({ story, visible, onClose }: { story: StoryItem | undefined; visible: boolean; onClose: () => void }) {
  const viewers = useStoryViewers(visible ? (story?.id ?? null) : null);
  return (
    <Sheet visible={visible} onClose={onClose} title={viewers.data ? `Seen by ${viewers.data.length}` : 'Viewers'}>
      <ScrollView style={styles.viewers}>
        {viewers.isPending ? (
          <View style={styles.viewerSkeletons}>
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </View>
        ) : viewers.data?.length ? (
          viewers.data.map((v) => <ViewerRow key={v.user_id} name={v.first_name} photo={v.photo_path} at={v.viewed_at} />)
        ) : (
          <Text variant="secondary" tone="tertiary" style={styles.viewersEmpty}>
            No one yet. Your circle will show up here as they watch.
          </Text>
        )}
      </ScrollView>
    </Sheet>
  );
}

function ViewerRow({ name, photo, at }: { name: string; photo: string | null; at: string }) {
  const url = useSignedUrl('profile-photos', photo);
  return (
    <View style={styles.viewerRow}>
      <Avatar size={40} uri={url.data} initial={name} />
      <Text variant="body" numberOfLines={1} style={styles.flex}>
        {name}
      </Text>
      <Text variant="caption" tone="tertiary">
        {relativeTime(at)}
      </Text>
    </View>
  );
}

/** One person's stories, full screen. Pages turn like the faces of a cube. */
function StoryPage({
  group,
  i,
  active,
  scrollX,
  width,
  mediaH,
  top,
  frozen,
  muted,
  onToggleSound,
  onDone,
  onBack,
  onClose,
  onIndex,
  onPause,
}: {
  group: StoryGroup;
  i: number;
  active: boolean;
  scrollX: SharedValue<number>;
  width: number;
  mediaH: number;
  top: number;
  /** Paused from outside, e.g. while a reply is being typed or a sheet is open */
  frozen: boolean;
  muted: boolean;
  onToggleSound: () => void;
  onDone: () => void;
  onBack: () => void;
  onClose: () => void;
  onIndex: (story: StoryItem | undefined) => void;
  onPause: (paused: boolean) => void;
}) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [clock, setClock] = useState<{ id: string; ms: number } | null>(null);
  const progress = useSharedValue(0);
  const chrome = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  const avatar = useSignedUrl('profile-photos', group.photo_path);
  const story = group.stories[Math.min(index, group.stories.length - 1)];
  const ms = clock && story && clock.id === story.id ? clock.ms : 0;
  const playing = active && !held && !frozen;
  const isPhoto = story?.media_type === 'photo';

  useEffect(() => {
    if (active && story && !group.is_self) markStoryViewed(story.id).catch(() => undefined);
    if (active) onIndex(story);
    // onIndex is a fresh closure each render; the story is what matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, story, group.is_self]);

  // Holding hides everything but the picture, like Instagram
  useEffect(() => {
    chrome.value = withTiming(held ? 0 : 1, { duration: 180 });
  }, [held, chrome]);

  const go = (delta: number) => {
    const next = index + delta;
    cancelAnimation(progress);
    progress.value = 0;
    if (next >= group.stories.length) onDone();
    else if (next < 0) onBack();
    else setIndex(next);
  };
  const goRef = useRef(go);
  goRef.current = go;
  const advance = useCallback(() => goRef.current(1), []);

  // A new story, or leaving this page, starts the bar from empty
  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;
  }, [story?.id, active, progress]);

  // One clock drives both the bar and a photo's advance. A pause stops it where it is and the
  // resume runs only the time that was left, so the bar never jumps back.
  useEffect(() => {
    if (!playing || !ms) {
      cancelAnimation(progress);
      return;
    }
    const left = Math.max(0, (1 - progress.value) * ms);
    progress.value = withTiming(1, { duration: left, easing: Easing.linear }, (finished) => {
      if (finished && isPhoto) scheduleOnRN(advance);
    });
  }, [playing, ms, isPhoto, progress, advance]);

  const cube = useAnimatedStyle(() => {
    // -1 … 1: where this page sits relative to the screen
    const p = i - scrollX.value / width;
    if (reduceMotion) return { opacity: interpolate(Math.abs(p), [0, 1], [1, 0.4], 'clamp') };
    const pivot = p > 0 ? -width / 2 : width / 2;
    return {
      transform: [
        { perspective: width * 2.5 },
        { translateX: pivot },
        { rotateY: `${interpolate(p, [-1, 0, 1], [-75, 0, 75], 'clamp')}deg` },
        { translateX: -pivot },
      ],
    };
  });
  const chromeStyle = useAnimatedStyle(() => ({ opacity: chrome.value }));

  return (
    <Animated.View style={[{ width, paddingTop: top }, cube]}>
      <View style={[styles.media, { height: mediaH }]}>
        {story ? (
          <StoryMedia
            key={story.id}
            story={story}
            active={active}
            playing={playing}
            muted={muted}
            onEnd={() => go(1)}
            onReady={(d) => setClock({ id: story.id, ms: d })}
          />
        ) : null}
        {active ? <Prefetch story={group.stories[index + 1]} /> : null}

        {active ? (
          <View style={styles.taps}>
            {/* Tap the left third to go back, anywhere else to go on; press and hold to pause */}
            <Pressable
              style={styles.tapLeft}
              onPress={() => go(-1)}
              onLongPress={() => {
                setHeld(true);
                onPause(true);
              }}
              onPressOut={() => {
                setHeld(false);
                onPause(false);
              }}
              delayLongPress={180}
              accessibilityLabel="Previous"
            />
            <Pressable
              style={styles.tapRight}
              onPress={() => go(1)}
              onLongPress={() => {
                setHeld(true);
                onPause(true);
              }}
              onPressOut={() => {
                setHeld(false);
                onPause(false);
              }}
              delayLongPress={180}
              accessibilityLabel="Next"
            />
          </View>
        ) : null}

        <Animated.View style={[styles.head, chromeStyle]} pointerEvents="box-none">
          <LinearGradient colors={color.media.topFade} style={styles.headFade} pointerEvents="none" />
          <View style={styles.segments} pointerEvents="none">
            {group.stories.map((s, k) => (
              <Segment key={s.id} state={k < index ? 'done' : k === index && active ? 'active' : 'todo'} progress={progress} />
            ))}
          </View>
          <View style={styles.headRow} pointerEvents="box-none">
            <Avatar size={32} uri={avatar.data} initial={group.first_name} />
            <Text style={styles.name} numberOfLines={1}>
              {group.is_self ? 'Your story' : group.first_name}
            </Text>
            {story ? <Text style={styles.time}>{relativeTime(story.created_at)}</Text> : null}
            <View style={styles.flex} />
            {story?.media_type === 'video' ? (
              <IconButton name={muted ? 'muted' : 'sound'} onPress={onToggleSound} accessibilityLabel={muted ? 'Turn sound on' : 'Mute'} tint={color.media.text} />
            ) : null}
            <IconButton name="close" onPress={onClose} accessibilityLabel="Close" tint={color.media.text} />
          </View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

/**
 * Stories, Instagram style: full screen, tap to step, hold to pause, swipe sideways to the next
 * person (the pages turn like a cube) and swipe down to close.
 */
export function StoryViewerScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useUserId();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const stories = useStories();
  const del = useDeleteStory();
  const groups = useMemo(() => stories.data ?? [], [stories.data]);
  const start = Math.max(0, groups.findIndex((g) => g.user_id === userId));
  const [active, setActive] = useState(start);
  const [reply, setReply] = useState('');
  const [composing, setComposing] = useState(false);
  const [sheet, setSheet] = useState<'viewers' | 'more' | null>(null);
  const [held, setHeld] = useState(false);
  const [muted, setMuted] = useState(!soundOn);
  const [showing, setShowing] = useState<StoryItem | undefined>();
  const list = useRef<FlatList<StoryGroup>>(null);

  // The picture is 9:16 where the screen is tall enough, with the reply bar under it
  const top = insets.top;
  const mediaH = Math.min(height - top - insets.bottom - BAR, Math.round((width * 16) / 9));
  const scrollX = useSharedValue(start * width);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  useEffect(() => () => void qc.invalidateQueries({ queryKey: snapKeys.stories }), [qc]);

  const current = groups[active];
  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/home')), [router]);

  // Swipe down to close: the story follows the finger, shrinking a little
  const dragY = useSharedValue(0);
  const dismiss = Gesture.Pan()
    .activeOffsetY(16)
    .failOffsetX([-16, 16])
    .onUpdate((e) => {
      dragY.value = Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      if (e.translationY > 120 || e.velocityY > 900) scheduleOnRN(close);
      else dragY.value = withSpring(0, spring);
    });
  const dragStyle = useAnimatedStyle(() => ({
    borderRadius: interpolate(dragY.value, [0, 200], [0, radius.xl], 'clamp'),
    transform: [{ translateY: dragY.value }, { scale: interpolate(dragY.value, [0, 400], [1, 0.85], 'clamp') }],
  }));

  const goTo = (k: number) => {
    if (k < 0) return;
    if (k >= groups.length) {
      close();
      return;
    }
    list.current?.scrollToOffset({ offset: k * width, animated: true });
    setActive(k);
  };

  const sendReply = async (text: string) => {
    if (!current || current.is_self || !text.trim()) return;
    haptics.light();
    setReply('');
    try {
      const conv = await rpc<string | null>('conversation_with', { other: current.user_id });
      if (!conv) throw new Error('not_connected');
      const { error } = await supabase.from('messages').insert({ conversation_id: conv, sender_id: me, type: 'text', body: `replied to your story: ${text.trim()}` });
      if (error) throw error;
      toast(`Sent to ${current.first_name}.`);
    } catch {
      toast("Couldn't send that reply. Check your connection and try again.", 'danger');
    }
  };

  const remove = async () => {
    const story = showing;
    setSheet(null);
    if (!story || !current?.is_self) return;
    const ok = await confirm('Delete this story?', 'It disappears for everyone in your circle.');
    if (!ok) return;
    try {
      await del.mutateAsync({ id: story.id, media_key: story.media_key });
      haptics.success();
      toast('Story deleted');
      if (current.stories.length <= 1) goTo(active + 1);
    } catch {
      toast("Couldn't delete that story. Check your connection and try again.", 'danger');
    }
  };

  if (!groups.length) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <StatusBar style="light" />
        <IconButton name="close" onPress={close} accessibilityLabel="Close" tint={color.media.text} />
      </View>
    );
  }

  return (
    <View style={styles.backdrop}>
      <StatusBar style="light" hidden={held} />
      <GestureDetector gesture={dismiss}>
        <Animated.View style={[styles.root, dragStyle]}>
          <Animated.FlatList
            ref={list}
            data={groups}
            horizontal
            pagingEnabled
            keyExtractor={(g) => g.user_id}
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={start}
            getItemLayout={(_d, k) => ({ length: width, offset: width * k, index: k })}
            windowSize={3}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            onScroll={onScroll}
            scrollEventThrottle={16}
            scrollEnabled={!composing}
            onMomentumScrollEnd={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / width))}
            style={styles.flex}
            renderItem={({ item, index: k }) => (
              <StoryPage
                group={item}
                i={k}
                active={k === active}
                scrollX={scrollX}
                width={width}
                mediaH={mediaH}
                top={top}
                frozen={composing || sheet !== null}
                muted={muted}
                onToggleSound={() => {
                  soundOn = muted;
                  setMuted(!muted);
                }}
                onDone={() => goTo(k + 1)}
                onBack={() => goTo(k - 1)}
                onClose={close}
                onIndex={setShowing}
                onPause={setHeld}
              />
            )}
          />

          <View style={[styles.bottom, { top: top + mediaH, paddingBottom: insets.bottom }, held && styles.hidden]} pointerEvents="box-none">
            {current && !current.is_self ? (
              <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={0}>
                {composing ? (
                  <View style={styles.quickRow}>
                    {QUICK.map((e) => (
                      <Pressable key={e} onPress={() => sendReply(e)} style={styles.quick} accessibilityRole="button" accessibilityLabel={`React ${e}`}>
                        <Text style={styles.quickText}>{e}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <View style={[styles.replyRow, composing && styles.replyRowComposing]}>
                  <TextInput
                    value={reply}
                    onChangeText={setReply}
                    onSubmitEditing={() => sendReply(reply)}
                    onFocus={() => setComposing(true)}
                    onBlur={() => setComposing(false)}
                    placeholder="Send message"
                    placeholderTextColor={color.media.muted}
                    keyboardAppearance="dark"
                    returnKeyType="send"
                    style={styles.reply}
                    accessibilityLabel={`Reply to ${current.first_name}`}
                  />
                  {reply.trim() ? (
                    <Pressable onPress={() => sendReply(reply)} hitSlop={space.sm} accessibilityRole="button" accessibilityLabel="Send">
                      <Text style={styles.sendText}>Send</Text>
                    </Pressable>
                  ) : (
                    <>
                      <IconButton name="heart" onPress={() => sendReply('❤️')} accessibilityLabel="Like this story" tint={color.media.text} />
                      <IconButton name="share" onPress={() => router.push('/chats')} accessibilityLabel="Share" tint={color.media.text} />
                    </>
                  )}
                </View>
              </KeyboardAvoidingView>
            ) : (
              <View style={styles.replyRow}>
                <Pressable onPress={() => setSheet('viewers')} style={styles.activity} accessibilityRole="button" accessibilityLabel="See who viewed">
                  <Icon name="eye" size={20} color={color.media.text} />
                  <Text style={styles.activityText}>{showing?.views != null ? `${showing.views} ${showing.views === 1 ? 'view' : 'views'}` : 'Activity'}</Text>
                </Pressable>
                <View style={styles.flex} />
                <IconButton name="plus" onPress={() => router.push('/camera')} accessibilityLabel="Add to your story" tint={color.media.text} />
                <IconButton name="more" onPress={() => setSheet('more')} accessibilityLabel="More" tint={color.media.text} />
              </View>
            )}
          </View>
        </Animated.View>
      </GestureDetector>

      <ViewersSheet story={showing} visible={sheet === 'viewers'} onClose={() => setSheet(null)} />
      <ActionSheet
        visible={sheet === 'more'}
        onClose={() => setSheet(null)}
        actions={[{ label: 'Delete story', icon: 'trash', destructive: true, onPress: remove }]}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  backdrop: {
    flex: 1,
    backgroundColor: color.media.bg,
  },
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
  },
  flex: {
    flex: 1,
  },
  hidden: {
    opacity: 0,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  media: {
    borderRadius: Platform.OS === 'web' ? 0 : radius.sm,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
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
  head: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  headFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
  },
  segments: {
    flexDirection: 'row',
    gap: space.xs,
    paddingHorizontal: space.sm,
    paddingTop: space.sm,
  },
  segment: {
    flex: 1,
    height: 2.5,
    borderRadius: radius.full,
    backgroundColor: color.media.track,
    overflow: 'hidden',
  },
  // Out of flow and childless, so animating its width lays nothing else out again
  segmentFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: radius.full,
    backgroundColor: color.media.text,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.md,
    paddingRight: space.xs,
    paddingTop: space.sm,
  },
  name: {
    fontFamily: font.sansBold,
    fontSize: 14,
    lineHeight: 18,
    color: color.media.text,
    flexShrink: 1,
  },
  time: {
    fontFamily: font.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: color.media.muted,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-start',
  },
  replyRow: {
    height: BAR,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
  },
  replyRowComposing: {
    backgroundColor: color.media.bg,
  },
  reply: {
    flex: 1,
    height: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.media.track,
    color: color.media.text,
    fontFamily: font.sans,
    fontSize: 15,
    outlineWidth: 0,
  },
  sendText: {
    fontFamily: font.sansBold,
    fontSize: 15,
    lineHeight: 20,
    color: color.media.text,
    paddingHorizontal: space.sm,
  },
  quickRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: color.media.bg,
  },
  quick: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickText: {
    fontSize: 30,
    lineHeight: 38,
  },
  activity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.sm,
  },
  activityText: {
    fontFamily: font.sansMedium,
    fontSize: 14,
    lineHeight: 18,
    color: color.media.text,
  },
  viewers: {
    maxHeight: 360,
  },
  viewerSkeletons: {
    gap: space.md,
    paddingVertical: space.sm,
  },
  viewerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
  },
  viewersEmpty: {
    paddingVertical: space.lg,
  },
}));
