import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View, useWindowDimensions, type FlatList } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Image } from 'expo-image';
import { BlurView } from 'expo-blur';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useQueryClient } from '@tanstack/react-query';
import Animated, {
  Easing,
  FadeIn,
  cancelAnimation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { Avatar, Icon, IconButton, Skeleton, Text, color, font, radius, space, toast, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { rpc } from '@/lib/rpc';
import { haptics } from '@/lib/haptics';
import { useUserId } from '@/features/auth/session';
import { relativeTime } from '@/features/circle/time';
import { markStoryViewed, snapKeys, useDeleteStory, useStories } from './api';
import { confirm } from '@/lib/confirm';
import type { StoryGroup, StoryItem } from '@/types/models';

const PHOTO_MS = 5000;
const GAP = 12;
const QUICK = ['🔥', '😂', '😍', '👏'];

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

function StoryMedia({ story, active, onEnd, onReady }: { story: StoryItem; active: boolean; onEnd: () => void; onReady: (ms: number) => void }) {
  const url = useSignedUrl('stories', story.media_key);
  const player = useVideoPlayer(story.media_type === 'video' && active ? url.data ?? null : null);

  useEffect(() => {
    if (!url.data || !active) return;
    if (story.media_type === 'photo') {
      onReady(PHOTO_MS);
      const t = setTimeout(onEnd, PHOTO_MS);
      return () => clearTimeout(t);
    }
    player.play();
    const status = player.addListener('statusChange', ({ status: s }) => {
      if (s === 'readyToPlay') onReady(player.duration * 1000);
    });
    const end = player.addListener('playToEnd', onEnd);
    return () => {
      status.remove();
      end.remove();
    };
    // onEnd/onReady are recreated per story; the story key remounts this component
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url.data, story.media_type, player, active]);

  if (!url.data) return <Skeleton fill corner={0} />;
  return story.media_type === 'photo' || !active ? (
    <Image source={{ uri: url.data }} style={styles.fill} contentFit="cover" transition={200} />
  ) : (
    <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />
  );
}

/** One person's stories as a card. Neighbours peek at the sides, smaller and dimmed. */
function StoryCard({
  group,
  i,
  active,
  scrollX,
  cardW,
  cardH,
  onDone,
  onBack,
}: {
  group: StoryGroup;
  i: number;
  active: boolean;
  scrollX: SharedValue<number>;
  cardW: number;
  cardH: number;
  onDone: () => void;
  onBack: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const progress = useSharedValue(0);
  const del = useDeleteStory();
  const avatar = useSignedUrl('profile-photos', group.photo_path);
  const story = group.stories[Math.min(index, group.stories.length - 1)];

  useEffect(() => {
    if (active && story && !group.is_self) markStoryViewed(story.id).catch(() => undefined);
  }, [active, story, group.is_self]);

  useEffect(() => {
    if (!active) {
      cancelAnimation(progress);
      progress.value = 0;
    }
  }, [active, progress]);

  const go = (delta: number) => {
    const next = index + delta;
    cancelAnimation(progress);
    progress.value = 0;
    if (next >= group.stories.length) onDone();
    else if (next < 0) onBack();
    else setIndex(next);
  };

  const remove = async () => {
    if (!story) return;
    setPaused(true);
    cancelAnimation(progress);
    const ok = await confirm('Delete this story?', 'It disappears for everyone in your circle.');
    if (!ok) {
      setPaused(false);
      return;
    }
    try {
      await del.mutateAsync({ id: story.id, media_key: story.media_key });
      haptics.success();
      toast('Story deleted');
      if (group.stories.length <= 1) onDone();
      else setIndex((k) => Math.min(k, group.stories.length - 2));
    } catch {
      toast("Couldn't delete that story. Check your connection and try again.", 'danger');
    } finally {
      setPaused(false);
    }
  };

  const look = useAnimatedStyle(() => {
    const d = Math.abs(scrollX.value / (cardW + GAP) - i);
    return {
      opacity: interpolate(d, [0, 1], [1, 0.45], 'clamp'),
      transform: [{ scale: interpolate(d, [0, 1], [1, 0.86], 'clamp') }],
    };
  });

  return (
    <Animated.View style={[{ width: cardW, height: cardH, marginRight: GAP }, look]}>
      <View style={styles.card}>
        {story ? (
          <StoryMedia
            key={story.id}
            story={story}
            active={active && !paused}
            onEnd={() => go(1)}
            onReady={(ms) => {
              progress.value = 0;
              progress.value = withTiming(1, { duration: ms, easing: Easing.linear });
            }}
          />
        ) : null}
        <View style={styles.cardTop} pointerEvents="none">
          <View style={styles.segments}>
            {group.stories.map((s, k) => (
              <Segment key={s.id} state={k < index ? 'done' : k === index && active ? 'active' : 'todo'} progress={progress} />
            ))}
          </View>
        </View>
        {active ? (
          <View style={styles.taps}>
            <Pressable style={styles.tapLeft} onPress={() => go(-1)} accessibilityLabel="Previous" />
            <Pressable style={styles.tapRight} onPress={() => go(1)} accessibilityLabel="Next" />
          </View>
        ) : null}
      </View>
      <View style={styles.caption}>
        <Avatar size={34} uri={avatar.data} initial={group.first_name} />
        <View style={styles.flex}>
          <Text style={styles.name}>{group.is_self ? 'Your story' : group.first_name}</Text>
          {story ? <Text style={styles.time}>{relativeTime(story.created_at)} ago</Text> : null}
        </View>
        {group.is_self && active && story ? (
          <IconButton name="trash" onPress={remove} accessibilityLabel="Delete this story" tint={color.media.text} />
        ) : null}
      </View>
    </Animated.View>
  );
}

/**
 * Stories, Apple TV style: the story you're watching is a big rounded card over a blurred wash of
 * itself; swipe sideways to the next person. Tap the card's right side to skip ahead.
 */
export function StoryViewerScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useUserId();
  const { width, height } = useWindowDimensions();
  const stories = useStories();
  const groups = useMemo(() => stories.data ?? [], [stories.data]);
  const start = Math.max(0, groups.findIndex((g) => g.user_id === userId));
  const [active, setActive] = useState(start);
  const [reply, setReply] = useState('');
  const list = useRef<FlatList<StoryGroup>>(null);

  const cardW = Math.min(width * 0.78, 440);
  const cardH = Math.min(height * 0.68, cardW * 1.62);
  const side = (width - cardW) / 2;
  const scrollX = useSharedValue(start * (cardW + GAP));
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollX.value = e.contentOffset.x;
  });

  useEffect(() => () => void qc.invalidateQueries({ queryKey: snapKeys.stories }), [qc]);

  const current = groups[active];
  const backdrop = useSignedUrl('stories', current?.stories[0]?.media_key);

  const goTo = (k: number) => {
    if (k < 0) return;
    if (k >= groups.length) {
      router.back();
      return;
    }
    list.current?.scrollToOffset({ offset: k * (cardW + GAP), animated: true });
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

  if (!groups.length) {
    return (
      <SafeAreaView style={styles.root}>
        <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close" tint={color.media.text} />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {backdrop.data ? (
        <Animated.View key={backdrop.data} entering={FadeIn.duration(500)} style={styles.fill}>
          <Image source={{ uri: backdrop.data }} style={styles.fill} contentFit="cover" blurRadius={Platform.OS === 'web' ? 40 : 0} />
          {Platform.OS !== 'web' ? <BlurView intensity={80} tint="dark" style={styles.fill} /> : null}
        </Animated.View>
      ) : null}
      <View style={[styles.fill, styles.dim]} />

      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Text style={styles.topTitle}>Stories</Text>
          <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close" tint={color.media.text} />
        </View>

        <Animated.FlatList
          ref={list}
          data={groups}
          horizontal
          keyExtractor={(g) => g.user_id}
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardW + GAP}
          decelerationRate="fast"
          disableIntervalMomentum
          initialScrollIndex={start}
          getItemLayout={(_d, k) => ({ length: cardW + GAP, offset: (cardW + GAP) * k, index: k })}
          contentContainerStyle={{ paddingLeft: side, paddingRight: side - GAP, alignItems: 'center' }}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onMomentumScrollEnd={(e) => setActive(Math.round(e.nativeEvent.contentOffset.x / (cardW + GAP)))}
          style={styles.flex}
          renderItem={({ item, index: k }) => (
            <StoryCard
              group={item}
              i={k}
              active={k === active}
              scrollX={scrollX}
              cardW={cardW}
              cardH={cardH}
              onDone={() => goTo(k + 1)}
              onBack={() => goTo(k - 1)}
            />
          )}
        />

        {current && !current.is_self ? (
          <KeyboardAvoidingView behavior="padding">
            <View style={styles.replyRow}>
              <TextInput
                value={reply}
                onChangeText={setReply}
                onSubmitEditing={() => sendReply(reply)}
                placeholder={`Reply to ${current.first_name}…`}
                placeholderTextColor={color.media.muted}
                keyboardAppearance="dark"
                returnKeyType="send"
                style={styles.reply}
                accessibilityLabel={`Reply to ${current.first_name}`}
              />
              {QUICK.map((e) => (
                <Pressable key={e} onPress={() => sendReply(e)} style={styles.quick} accessibilityRole="button" accessibilityLabel={`React ${e}`}>
                  <Text style={styles.quickText}>{e}</Text>
                </Pressable>
              ))}
            </View>
          </KeyboardAvoidingView>
        ) : (
          <View style={styles.replyRow}>
            <Icon name="eye" size={16} color={color.media.muted} />
            <Text style={styles.time}>only your circle can see your story</Text>
          </View>
        )}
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
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: space.xl,
    paddingRight: space.sm,
  },
  topTitle: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 28,
    color: color.media.text,
  },
  card: {
    flex: 1,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: color.media.bg,
    shadowColor: color.media.bg,
    shadowOpacity: 0.5,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 20,
  },
  cardTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  segments: {
    flexDirection: 'row',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingTop: space.md,
  },
  segment: {
    flex: 1,
    height: 3,
    borderRadius: radius.full,
    backgroundColor: color.media.track,
    overflow: 'hidden',
  },
  segmentFill: {
    height: 3,
    borderRadius: radius.full,
    backgroundColor: color.media.text,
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
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: space.md,
    paddingHorizontal: space.xs,
  },
  name: {
    fontFamily: font.displayBold,
    fontSize: 17,
    lineHeight: 22,
    color: color.media.text,
  },
  time: {
    fontFamily: font.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    color: color.media.muted,
  },
  replyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    justifyContent: 'center',
  },
  reply: {
    flex: 1,
    height: 46,
    paddingHorizontal: space.lg,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: color.media.track,
    color: color.media.text,
    fontFamily: font.sans,
    fontSize: 15,
    outlineWidth: 0,
  },
  quick: {
    width: 40,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickText: {
    fontSize: 24,
    lineHeight: 30,
  },
}));
