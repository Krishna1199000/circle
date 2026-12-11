import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import {
  Avatar,
  Button,
  Divider,
  Icon,
  IconButton,
  Input,
  Sheet,
  Skeleton,
  StateView,
  Text,
  color,
  hairline,
  radius,
  screenPadding,
  space,
  toast,
  themedStyles, MediaView,
  enter,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { relativeTime } from '@/features/circle/time';
import { compact } from '@/features/explore/format';
import { ShareSheet } from '@/features/share/ShareSheet';
import { useAddVlogComment, useToggleVlogLike, useVlog, useVlogComments, useVlogFeed } from './api';
import { VlogCard } from './VlogCard';
import { MontagePlayer } from '@/features/memories/MontagePlayer';
import type { Vlog } from '@/types/vlogs';
import { noun } from '@/lib/plural';

function Player({ vlog }: { vlog: Vlog }) {
  const focused = useIsFocused();
  const player = useVideoPlayer(vlog.video, (p) => {
    p.loop = false;
    p.play();
  });

  useEffect(() => {
    if (!focused) player.pause();
  }, [focused, player]);

  return (
    <View style={styles.video}>
      <Image source={{ uri: vlog.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <VideoView player={player} style={styles.fill} contentFit="contain" nativeControls />
    </View>
  );
}

function CommentsSheet({ vlogId, visible, onClose }: { vlogId: string; visible: boolean; onClose: () => void }) {
  const comments = useVlogComments(vlogId, visible);
  const add = useAddVlogComment(vlogId);
  const [draft, setDraft] = useState('');

  const send = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    haptics.light();
    add.mutate(body, { onError: (e) => toast(friendlyError(e), 'danger') });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Comments">
      <ScrollView style={styles.comments} contentContainerStyle={styles.commentsContent} keyboardShouldPersistTaps="handled">
        {comments.isPending ? (
          <View style={styles.commentsContent}>
            <Skeleton width="60%" />
            <Skeleton width="80%" />
          </View>
        ) : comments.data?.length ? (
          comments.data.map((c) => (
            <View key={c.id} style={styles.comment}>
              <Avatar size={32} uri={c.photo} initial={c.name} />
              <View style={styles.flex}>
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {c.name}
                  {`  ·  ${relativeTime(c.created_at)}`}
                </Text>
                <Text variant="secondary">{c.body}</Text>
              </View>
            </View>
          ))
        ) : (
          <Text variant="secondary" tone="tertiary">
            No comments yet. Say something nice.
          </Text>
        )}
      </ScrollView>
      <Input
        value={draft}
        onChangeText={setDraft}
        placeholder="Add a comment"
        maxLength={500}
        returnKeyType="send"
        onSubmitEditing={send}
        trailing={<IconButton name="send" size={20} onPress={send} disabled={!draft.trim()} accessibilityLabel="Post comment" />}
      />
    </Sheet>
  );
}

function Action({ icon, label, onPress, active }: { icon: 'heart' | 'chat' | 'shareOut'; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={label} hitSlop={space.xs}>
      <Icon name={icon} size={20} filled={active} color={active ? color.text.primary : color.text.secondary} />
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
    </Pressable>
  );
}

/** Watch a vlog. Vlogs promote the places they're filmed at, so the tagged event/venue sits right under the video. */
export function VlogPlayerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const vlog = useVlog(id);
  const feed = useVlogFeed('All');
  const like = useToggleVlogLike();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (vlog.isPending) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.video} />
        <View style={styles.body}>
          <Skeleton width="80%" height={22} />
          <Skeleton width="40%" />
        </View>
      </SafeAreaView>
    );
  }

  if (vlog.isError || !vlog.data) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.topBar}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        </View>
        <View style={styles.body}>
          <StateView icon="film" title="This vlog isn't available." body="It may have been removed by the creator." />
        </View>
      </SafeAreaView>
    );
  }

  const v = vlog.data;
  const more = (feed.data ?? []).filter((x) => x.id !== v.id).slice(0, 4);
  const tag = v.tagged;
  const openTag = () => {
    if (!tag) return;
    if (tag.kind === 'event') router.push({ pathname: '/explore/event/[id]', params: { id: tag.id } });
    else router.push({ pathname: '/explore/venue/[id]', params: { id: tag.id } });
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style="light" />
      <View>
        {v.montage && v.montage.length > 0 ? (
          <MontagePlayer key={v.id} clips={v.montage} title={v.title} style={[styles.montage, { height: Math.min(width * 1.1, 560) }]} />
        ) : (
          <Player key={v.id} vlog={v} />
        )}
        <MediaView style={styles.back}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        </MediaView>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <Animated.View entering={enter.fade} style={styles.body}>
          {v.sponsored ? (
            <Text variant="overline" tone="tertiary">
              Partner content
            </Text>
          ) : null}
          <Text variant="h2">{v.title}</Text>
          <Text variant="caption" tone="tertiary">
            {compact(v.views)} {noun(v.views, 'view')}  ·  {relativeTime(v.created_at)}  ·  {v.category}
          </Text>

          <View style={styles.actions}>
            <Action
              icon="heart"
              label={compact(v.likes)}
              active={v.liked}
              onPress={() => {
                haptics.light();
                like.mutate(v);
              }}
            />
            <Action icon="chat" label={compact(v.comment_count)} onPress={() => setCommentsOpen(true)} />
            <Action icon="shareOut" label="Send" onPress={() => setShareOpen(true)} />
          </View>

          <Divider />

          <Pressable
            onPress={() => (v.is_mine ? router.push('/profile') : router.push({ pathname: '/user/[id]', params: { id: v.creator.id } }))}
            style={styles.creator}
            accessibilityRole="button"
            accessibilityLabel={v.creator.connected ? `${v.creator.name}'s profile` : 'Creator profile'}
          >
            <Avatar size={44} uri={v.creator.photo} initial={v.creator.name} />
            <View style={styles.flex}>
              <View style={styles.nameRow}>
                <Text variant="bodyMedium" numberOfLines={1} style={styles.shrink}>
                  {v.creator.name}
                </Text>
                {v.creator.verified ? <Icon name="verified" size={14} color={color.text.secondary} /> : null}
              </View>
              <Text numberOfLines={1} variant="caption" tone="tertiary">
                {v.creator.connected
                  ? `${v.creator.username ? `@${v.creator.username}` : ''}${v.creator.followers ? `  ·  ${compact(v.creator.followers)} followers` : ''}`
                  : 'Connect to see who made this'}
              </Text>
            </View>
            {!v.creator.connected && !v.is_mine ? (
              <View style={styles.connect}>
                <Text variant="caption" tone="onAccent">Send request</Text>
              </View>
            ) : (
              <Icon name="chevron" size={15} color={color.text.tertiary} />
            )}
          </Pressable>

          {v.description ? (
            <Pressable onPress={() => setExpanded((e) => !e)} accessibilityRole="button" accessibilityLabel="Description">
              <Text variant="secondary" tone="secondary" numberOfLines={expanded ? undefined : 3}>
                {v.description}
              </Text>
            </Pressable>
          ) : null}

          {tag ? (
            <View style={styles.tag}>
              <View style={styles.tagIcon}>
                <Icon name={tag.kind === 'event' ? 'ticket' : 'pin'} size={20} />
              </View>
              <View style={styles.flex}>
                <Text variant="overline" tone="tertiary">
                  Filmed at
                </Text>
                <Text variant="bodyMedium" numberOfLines={1}>
                  {tag.title}
                </Text>
              </View>
              <Button title={tag.kind === 'event' ? 'Tickets' : 'Book'} size="md" onPress={openTag} />
            </View>
          ) : null}
        </Animated.View>

        {more.length ? (
          <View style={styles.more}>
            <Text variant="overline" tone="tertiary" style={styles.moreTitle}>
              Up next
            </Text>
            {more.map((m) => (
              <View key={m.id} style={styles.moreItem}>
                <VlogCard vlog={m} onPress={() => router.replace({ pathname: '/vlogs/watch/[id]', params: { id: m.id } })} />
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <CommentsSheet vlogId={v.id} visible={commentsOpen} onClose={() => setCommentsOpen(false)} />
      <ShareSheet payload={`vlog:${v.id}`} visible={shareOpen} onClose={() => setShareOpen(false)} />
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  montage: {
    width: '100%',
    borderRadius: 0,
  },
  connect: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  // Explicit size: on web the video element otherwise keeps its intrinsic 300×150
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  root: {
    flex: 1,
    backgroundColor: color.bg.base,
  },
  flex: {
    flex: 1,
  },
  video: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: color.bg.raised,
  },
  back: {
    position: 'absolute',
    top: space.sm,
    left: space.sm,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
  topBar: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  scroll: {
    paddingBottom: space.huge,
  },
  body: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xl,
    gap: space.md,
  },
  actions: {
    flexDirection: 'row',
    gap: space.xl,
    paddingVertical: space.sm,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 44,
  },
  creator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  // A long name truncates; the verified mark after it stays visible
  shrink: {
    flexShrink: 1,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.sm,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
  },
  tagIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: hairline,
    borderColor: color.line.strong,
  },
  more: {
    marginTop: space.xxl,
  },
  moreTitle: {
    paddingHorizontal: screenPadding,
    marginBottom: space.lg,
  },
  moreItem: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.xl,
  },
  comments: {
    maxHeight: 360,
  },
  commentsContent: {
    gap: space.lg,
    paddingBottom: space.lg,
  },
  comment: {
    flexDirection: 'row',
    gap: space.md,
  },
}));
