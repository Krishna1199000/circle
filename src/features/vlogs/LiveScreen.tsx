import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Icon, IconButton, StateView, Text, color, radius, screenPadding, space, themedStyles, EasedGradient } from '@/ui';
import { compact } from '@/features/explore/format';
import { useSignedUrl } from '@/lib/media';
import { useLive, useLiveChat } from './api';
import { LiveChatOverlay } from './LiveChat';
import type { LiveStream } from '@/types/vlogs';

/**
 * The host's camera as frames over Realtime (no video ingest yet). Until the first frame lands,
 * their photo with a quiet "connecting" line.
 */
function FrameStream({ live, frame, photo }: { live: LiveStream; frame: string | null; photo: string | null | undefined }) {
  if (frame) return <Image source={{ uri: frame }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="none" transition={0} />;
  return (
    <View style={[StyleSheet.absoluteFill, styles.waiting]}>
      {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} /> : null}
      <View style={[StyleSheet.absoluteFill, styles.waitingDim]} />
      <Avatar size={88} uri={photo} initial={live.creator.name} />
      <Text variant="secondary" tone="secondary">
        Connecting to {live.creator.name}'s camera…
      </Text>
    </View>
  );
}

function Stream({ live }: { live: LiveStream }) {
  const focused = useIsFocused();
  const [muted, setMuted] = useState(false);
  const player = useVideoPlayer(live.video, (p) => {
    p.loop = true;
    p.play();
  });

  useEffect(() => {
    player.muted = muted;
  }, [muted, player]);

  useEffect(() => {
    if (focused) player.play();
    else player.pause();
  }, [focused, player]);

  return (
    <Pressable style={StyleSheet.absoluteFill} onPress={() => setMuted((m) => !m)} accessibilityRole="button" accessibilityLabel={muted ? 'Unmute' : 'Mute'}>
      <Image source={{ uri: live.thumbnail }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <VideoView player={player} style={styles.fill} contentFit="cover" nativeControls={false} />
    </Pressable>
  );
}

export function LiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const live = useLive(id);
  const chat = useLiveChat(id);
  const rawPhoto = live.data?.creator.photo;
  const signed = useSignedUrl('profile-photos', rawPhoto && !rawPhoto.startsWith('http') ? rawPhoto : null);
  const photo = rawPhoto?.startsWith('http') ? rawPhoto : signed.data;
  // People in the room right now (Realtime presence), or the server's count for provider streams
  const viewers = live.data?.video ? live.data.viewers : Math.max(chat.viewers, 1);

  if (live.isError || chat.ended) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.padded}>
          <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close" />
          <StateView icon="live" title="This stream has ended." body="Catch the next one from the Vlogs tab." />
        </View>
      </View>
    );
  }

  const l = live.data;
  const tag = l?.tagged;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      {l ? l.video ? <Stream live={l} /> : <FrameStream live={l} frame={chat.frame} photo={photo} /> : null}

      <LinearGradient colors={[color.media.scrim, 'transparent']} style={styles.topFade} pointerEvents="none" />
      <EasedGradient colors={color.photoFade} style={styles.bottomFade} pointerEvents="none" />

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]} pointerEvents="box-none">
        <Avatar size={36} uri={photo} initial={l?.creator.name ?? ''} />
        <View style={styles.flex}>
          <Text variant="secondaryMedium" numberOfLines={1}>
            {l?.creator.name ?? ' '}
          </Text>
          <View style={styles.meta}>
            <View style={styles.liveTag}>
              <View style={styles.liveDot} />
              <Text variant="overline">Live</Text>
            </View>
            <Icon name="eye" size={12} color={color.text.secondary} />
            <Text variant="caption" tone="secondary">
              {compact(viewers)}
            </Text>
          </View>
        </View>
        <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Leave stream" />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.md }]} pointerEvents="box-none">
        {l ? (
          <Text variant="h2" numberOfLines={2}>
            {l.title}
          </Text>
        ) : null}
        {tag ? (
          <Pressable
            onPress={() =>
              router.push(
                tag.kind === 'event'
                  ? { pathname: '/explore/event/[id]', params: { id: tag.id } }
                  : { pathname: '/explore/venue/[id]', params: { id: tag.id } },
              )
            }
            style={styles.tag}
            accessibilityRole="button"
            accessibilityLabel={`Open ${tag.title}`}
          >
            <Icon name={tag.kind === 'event' ? 'ticket' : 'pin'} size={16} />
            <Text variant="caption" numberOfLines={1} style={styles.flexShrink}>
              {tag.title}
            </Text>
            <Icon name="chevron" size={14} color={color.text.secondary} />
          </Pressable>
        ) : null}
        <LiveChatOverlay messages={chat.messages} onSend={chat.send} />
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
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
    backgroundColor: color.media.bg,
  },
  waiting: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
  },
  waitingDim: {
    backgroundColor: color.media.scrim,
  },
  padded: {
    paddingHorizontal: screenPadding,
  },
  flex: {
    flex: 1,
  },
  flexShrink: {
    flexShrink: 1,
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
    gap: space.md,
    paddingLeft: space.lg,
    paddingRight: space.sm,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginRight: space.sm,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.state.danger,
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    gap: space.md,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.sm,
    maxWidth: '100%',
    paddingHorizontal: space.md,
    minHeight: 36,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
  },
}));
