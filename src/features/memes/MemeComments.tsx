import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { Avatar, Icon, Sheet, Skeleton, Text, color, font, radius, space, typeScale, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { relativeTime } from '@/features/circle/time';
import { compact } from '@/features/explore/format';
import { useAddMemeComment, useLikeMemeComment, useMemeComments } from '@/features/social/api';
import type { MemeComment } from '@/types/social';

const QUICK = ['😂', '💀', '😭', '🔥', '🫶', '👀'];

function CommentRow({ c, memeId, index }: { c: MemeComment; memeId: string; index: number }) {
  const reduce = useReducedMotion();
  const like = useLikeMemeComment(memeId);
  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.delay(Math.min(index, 6) * 30).springify().damping(18)} style={styles.row}>
      <Avatar size={34} initial={c.author.name} uri={c.author.photo} />
      <View style={styles.flex}>
        <Text variant="caption" tone="secondary">
          <Text style={styles.name}>{c.author.is_me ? 'you' : c.author.name}</Text>
          {`  ${relativeTime(c.created_at)}`}
        </Text>
        <Text variant="secondary">{c.body}</Text>
      </View>
      <Pressable
        onPress={() => {
          haptics.selection();
          like.mutate(c.id);
        }}
        hitSlop={space.sm}
        style={styles.like}
        accessibilityRole="button"
        accessibilityLabel={c.liked ? 'Unlike comment' : 'Like comment'}
      >
        <Icon name="heart" size={16} filled={c.liked} color={c.liked ? color.sticker.pink : color.text.tertiary} />
        {c.likes ? (
          <Text style={styles.likeCount} tone="tertiary">
            {compact(c.likes)}
          </Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/** Comments on a meme, Instagram-style: a sheet with the thread, quick emoji, and a composer. */
export function MemeComments({ memeId, count, visible, onClose }: { memeId: string; count: number; visible: boolean; onClose: () => void }) {
  const { height } = useWindowDimensions();
  const comments = useMemeComments(memeId, visible);
  const add = useAddMemeComment(memeId);
  const [draft, setDraft] = useState('');
  const scroll = useRef<ScrollView>(null);
  const n = comments.data?.length ?? 0;

  useEffect(() => {
    if (!visible) return;
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [n, visible]);

  const send = (text = draft) => {
    const body = text.trim();
    if (!body) return;
    haptics.light();
    setDraft('');
    add.mutate(body);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={`${compact(Math.max(count, n))} comments`}>
      <ScrollView ref={scroll} style={{ maxHeight: height * 0.5 }} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {comments.isPending ? (
          [0, 1, 2].map((i) => <Skeleton key={i} height={40} corner={radius.sm} />)
        ) : n ? (
          comments.data?.map((c, i) => <CommentRow key={c.id} c={c} memeId={memeId} index={i} />)
        ) : (
          <View style={styles.empty}>
            <Text variant="title">no comments yet</Text>
            <Text variant="secondary" tone="tertiary">
              be the first to say something unhinged
            </Text>
          </View>
        )}
      </ScrollView>
      <View style={styles.quick}>
        {QUICK.map((e) => (
          <Pressable key={e} onPress={() => send(e)} style={styles.quickBtn} accessibilityRole="button" accessibilityLabel={`Comment ${e}`}>
            <Text style={styles.quickText}>{e}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.composer}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => send()}
          placeholder="add a comment…"
          placeholderTextColor={color.text.tertiary}
          selectionColor={color.accent.text}
          keyboardAppearance={color.blur}
          returnKeyType="send"
          maxLength={300}
          style={styles.input}
          accessibilityLabel="Add a comment"
        />
        <Pressable onPress={() => send()} disabled={!draft.trim()} style={[styles.send, !draft.trim() && styles.sendOff]} accessibilityRole="button" accessibilityLabel="Post comment">
          <Icon name="send" size={18} color={draft.trim() ? color.accent.on : color.text.tertiary} />
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
    gap: 2,
  },
  list: {
    gap: space.lg,
    paddingBottom: space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  name: {
    fontFamily: font.sansBold,
    color: color.text.primary,
  },
  like: {
    alignItems: 'center',
    paddingTop: 4,
    minWidth: 28,
  },
  likeCount: {
    fontFamily: font.sansSemiBold,
    fontSize: 10,
    lineHeight: 13,
  },
  empty: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xxl,
  },
  quick: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
  },
  quickBtn: {
    width: 44,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickText: {
    fontSize: 24,
    lineHeight: 30,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  input: {
    flex: 1,
    height: 46,
    ...typeScale.body,
    color: color.text.primary,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
    borderRadius: radius.full,
    paddingHorizontal: space.lg,
    outlineWidth: 0,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  sendOff: {
    backgroundColor: color.fill.secondary,
  },
}));
