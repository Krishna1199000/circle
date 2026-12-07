import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View, useWindowDimensions, type LayoutChangeEvent, type ViewToken } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import Animated, {
  FadeIn,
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
import { isExternalMeme, useLaugh, useSaveMeme } from '@/features/social/api';
import type { Meme } from '@/types/social';
import { MemeView } from './MemeView';
import { MemeComments } from './MemeComments';

const DOUBLE_TAP_MS = 280;
const SIDE = space.lg;
/** Author row + actions + caption around the meme */
const CHROME = 44 + 52 + 86;

function Action({ icon, emoji, count, on, onPress, a11y }: { icon?: IconName; emoji?: string; count?: number; on?: boolean; onPress: () => void; a11y: string }) {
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
      style={styles.action}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Animated.View style={style}>
        {emoji ? (
          <Text style={[styles.emoji, !on && styles.emojiOff]}>{emoji}</Text>
        ) : (
          <Icon name={icon as IconName} size={26} filled={on} color={on ? color.accent.primary : color.media.text} />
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
              onPress={() => !meme.author.is_me && router.push({ pathname: '/user/[id]', params: { id: meme.author.id } })}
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
            {ext ? null : <Action icon="chat" count={meme.comment_count} onPress={onComments} a11y="Comments" />}
            <Action icon="share" count={ext ? undefined : meme.shares} onPress={onShare} a11y="Send to a friend" />
            <View style={styles.flex} />
            {ext ? null : (
              <Action
                icon="bookmark"
                on={meme.saved}
                onPress={() => {
                  haptics.selection();
                  save.mutate(meme.id);
                }}
                a11y={meme.saved ? 'Unsave' : 'Save'}
              />
            )}
          </View>

          {ext ? (
            <Text style={styles.caption} numberOfLines={2}>
              {ext.title}
            </Text>
          ) : (
            <>
              <Text style={styles.caption} numberOfLines={2}>
                <Text style={styles.author}>{meme.author.is_me ? 'you' : meme.author.name} </Text>
                {meme.top}
                {meme.bottom ? ` / ${meme.bottom}` : ''}
              </Text>
              <Pressable onPress={onComments} accessibilityRole="button" accessibilityLabel="View comments" style={styles.viewAll}>
                <Text style={styles.time}>{meme.comment_count ? `view all ${meme.comment_count} comments` : 'add a comment…'}</Text>
              </Pressable>
            </>
          )}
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
}: {
  memes: Meme[];
  startId?: string;
  bottomInset: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(0);
  const start = Math.max(0, startId ? memes.findIndex((m) => m.id === startId) : 0);
  const [active, setActive] = useState(start);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const current = memes[active];

  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const v = viewableItems[0];
    if (v?.index != null) setActive(v.index);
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
              renderItem={({ item, index }) => (
                <MemePage
                  meme={item}
                  width={width}
                  height={height}
                  bottomInset={bottomInset}
                  first={index === 0 && active === 0}
                  onComments={() => {
                    setActive(index);
                    setCommentsOpen(true);
                  }}
                  onShare={() => {
                    setActive(index);
                    setShareOpen(true);
                  }}
                />
              )}
            />
          ) : null}
        </View>
      </OnMedia>
      {current ? (
        <>
          {isExternalMeme(current.id) ? null : (
            <MemeComments memeId={current.id} count={current.comment_count} visible={commentsOpen} onClose={() => setCommentsOpen(false)} />
          )}
          <ShareSheet
            payload={isExternalMeme(current.id) ? `meme:ext:${current.image}` : `meme:${current.id}`}
            visible={shareOpen}
            onClose={() => setShareOpen(false)}
            title="Send this meme"
          />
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
    color: color.accent.primary,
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
    color: color.accent.primary,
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
