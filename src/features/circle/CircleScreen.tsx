import React, { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import {
  Avatar,
  Badge,
  Button,
  Divider,
  IconButton,
  Segmented,
  Skeleton,
  SkeletonPersonRow,
  StateView,
  Text,
  color,
  radius,
  screenPadding,
  space,
  toast,
  themedStyles,
} from '@/ui';
import { useTabBarInset } from '@/features/navigation/TabBar';
import { useSignedUrl } from '@/lib/media';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useUserId } from '@/features/auth/session';
import { useRespondRequest } from '@/features/profile/api';
import { StoriesRow } from '@/features/snaps/StoriesRow';
import { sharePreview } from '@/features/chat/SharedCard';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { useCirclePeople, useConversations, useIncomingRequests } from './api';
import { relativeTime } from './time';
import { firstGrapheme } from '@/lib/initial';
import type { CirclePerson, ConversationSummary, IncomingRequest } from '@/types/models';

type Segment = 'chats' | 'requests' | 'people';

export function CircleScreen() {
  const router = useRouter();
  const [segment, setSegment] = useState<Segment>('chats');
  const requests = useIncomingRequests();
  const conversations = useConversations();
  const people = useCirclePeople();

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style={color.statusBar} />
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="overline" tone="tertiary">
            Circle
          </Text>
          <Text variant="h1" style={styles.title} accessibilityRole="header">
            Your people
          </Text>
        </View>
        <IconButton name="at" onPress={() => router.push('/find')} accessibilityLabel="Find by username" />
        <IconButton name="camera" onPress={() => router.push('/camera')} accessibilityLabel="Snap camera" />
      </View>
      <StoriesRow />
      <View style={styles.segments}>
        <Segmented<Segment>
          value={segment}
          onChange={setSegment}
          items={[
            { value: 'chats', label: 'Chats' },
            { value: 'requests', label: 'Requests', count: requests.data?.length },
            { value: 'people', label: 'People' },
          ]}
        />
      </View>

      {segment === 'chats' ? <Chats query={conversations} /> : null}
      {segment === 'requests' ? <Requests query={requests} /> : null}
      {segment === 'people' ? <People query={people} /> : null}
    </SafeAreaView>
  );
}

// ── Chats ──

function ChatRow({ item }: { item: ConversationSummary }) {
  const router = useRouter();
  const me = useUserId();
  const photo = useSignedUrl('profile-photos', item.photo_path);
  const preview = !item.last_type
    ? 'Say hello.'
    : item.last_type === 'deleted'
      ? 'Message deleted'
      : item.last_type === 'image'
      ? `${item.last_sender === me ? 'You: ' : ''}Photo`
      : item.last_type === 'share'
        ? `${item.last_sender === me ? 'You: ' : ''}${sharePreview(item.last_body)}`
        : `${item.last_sender === me ? 'You: ' : ''}${item.last_body ?? ''}`;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.conversation_id } })}
      accessibilityRole="button"
      accessibilityLabel={`${item.first_name}. ${preview}${item.unread ? `. ${item.unread} unread` : ''}`}
      style={styles.row}
    >
      <Avatar size={52} uri={photo.data} initial={item.first_name} />
      <View style={styles.rowText}>
        <View style={styles.rowTop}>
          <Text variant="bodyMedium" numberOfLines={1} style={styles.flex}>
            {item.first_name}
          </Text>
          <Text variant="caption" tone="tertiary">
            {relativeTime(item.last_at)}
          </Text>
        </View>
        <View style={styles.rowTop}>
          <Text variant="secondary" tone={item.unread ? 'primary' : 'tertiary'} numberOfLines={1} style={styles.flex}>
            {preview}
          </Text>
          {item.unread ? <View style={styles.unread} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

function Chats({ query }: { query: ReturnType<typeof useConversations> }) {
  const tabInset = useTabBarInset();
  if (query.isPending) return <LoadingRows />;
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  return (
    <FlashList
      data={query.data}
      keyExtractor={(c) => c.conversation_id}
      contentContainerStyle={{ ...styles.list, paddingBottom: tabInset }}
      ItemSeparatorComponent={() => <Divider inset={68} />}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} tintColor={color.text.secondary} />}
      ListEmptyComponent={
        <StateView
          icon="chat"
          title="No conversations yet."
          body="Chats open when someone accepts your request, or you accept theirs."
        />
      }
      renderItem={({ item }) => <ChatRow item={item} />}
    />
  );
}

// ── Requests ──

function RequestRow({ item }: { item: IncomingRequest }) {
  const router = useRouter();
  const respond = useRespondRequest();
  const name = item.is_initial ? firstGrapheme(item.display_name) : item.display_name;

  const act = (accept: boolean) =>
    respond.mutate(
      { requestId: item.id, accept, userId: item.from_user },
      {
        onSuccess: () => {
          if (accept) {
            haptics.success();
            toast("You're now in each other's Circle.", 'success');
            router.push({ pathname: '/user/[id]', params: { id: item.from_user } });
          }
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );

  return (
    <View style={styles.request}>
      <Pressable
        onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.from_user } })}
        accessibilityRole="button"
        style={styles.requestTop}
      >
        <PersonAvatar size={52} initial={item.display_name} photo={item.photo_path} />
        <View style={styles.rowText}>
          {/* A long name gives way; the age never does */}
          <View style={styles.nameLine}>
            <Text variant="h2" numberOfLines={1} style={styles.shrink}>
              {name}
            </Text>
            {item.age ? (
              <Text variant="h2" tone="secondary" style={styles.keep}>{`, ${item.age}`}</Text>
            ) : null}
          </View>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {`${item.compatibility}% vibe  ·  ${relativeTime(item.created_at)}`}
          </Text>
        </View>
        <View style={styles.badges}>
          {item.badges.slice(0, 3).map((b) => (
            <Badge key={b.id} badge={b} size="mini" />
          ))}
        </View>
      </Pressable>
      {item.note ? (
        <Text variant="secondary" style={styles.note}>
          “{item.note}”
        </Text>
      ) : null}
      <View style={styles.requestActions}>
        <Button
          title="Accept"
          variant="secondary"
          size="md"
          style={styles.flex}
          loading={respond.isPending && respond.variables?.accept === true}
          disabled={respond.isPending}
          onPress={() => act(true)}
        />
        <Button
          title="Decline"
          variant="ghost"
          size="md"
          style={styles.flex}
          disabled={respond.isPending}
          onPress={() => act(false)}
        />
      </View>
    </View>
  );
}

function Requests({ query }: { query: ReturnType<typeof useIncomingRequests> }) {
  const tabInset = useTabBarInset();
  if (query.isPending) return <LoadingRows />;
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  return (
    <FlashList
      data={query.data}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ ...styles.list, paddingBottom: tabInset }}
      ItemSeparatorComponent={() => <Divider />}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={query.refetch} tintColor={color.text.secondary} />}
      ListEmptyComponent={
        <StateView
          icon="circle"
          title="No requests right now."
          body="When someone nearby wants to connect, they'll appear here. Declining is always silent."
        />
      }
      renderItem={({ item }) => <RequestRow item={item} />}
    />
  );
}

// ── People ──

function PersonTile({ item, size }: { item: CirclePerson; size: number }) {
  const router = useRouter();
  const photo = useSignedUrl('profile-photos', item.photo_path);
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })}
      accessibilityRole="button"
      accessibilityLabel={item.first_name}
      style={[styles.tile, { width: size }]}
    >
      <View style={[styles.tileImage, { width: size, height: size * 1.25 }]}>
        {photo.data ? (
          <Image source={{ uri: photo.data }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        ) : (
          <Skeleton fill />
        )}
      </View>
      <Text variant="secondaryMedium" numberOfLines={1}>
        {item.first_name}
      </Text>
    </Pressable>
  );
}

function People({ query }: { query: ReturnType<typeof useCirclePeople> }) {
  const tabInset = useTabBarInset();
  const { width } = useWindowDimensions();
  const size = (width - screenPadding * 2 - space.md) / 2;
  if (query.isPending) {
    return (
      <View style={[styles.list, styles.grid]}>
        {Array.from({ length: 4 }, (_, i) => (
          <View key={i} style={{ width: size, height: size * 1.25 }}>
            <Skeleton fill corner={radius.lg} />
          </View>
        ))}
      </View>
    );
  }
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  return (
    <FlashList
      data={query.data}
      numColumns={2}
      keyExtractor={(p) => p.user_id}
      contentContainerStyle={{ ...styles.list, paddingBottom: tabInset }}
      ListEmptyComponent={
        <StateView
          icon="circle"
          title="Your Circle starts with one yes."
          body="Everyone you connect with lives here — photos, names, the lot."
        />
      }
      renderItem={({ item, index }) => (
        <View style={index % 2 === 0 ? styles.tileLeft : styles.tileRight}>
          <PersonTile item={item} size={size} />
        </View>
      )}
    />
  );
}

// ── Shared ──

function LoadingRows() {
  return (
    <View style={styles.list}>
      {Array.from({ length: 5 }, (_, i) => (
        <SkeletonPersonRow key={i} />
      ))}
    </View>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.list}>
      <StateView icon="circle" title="Couldn't load your Circle." body="Check your connection." actionLabel="Try again" onAction={onRetry} />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingLeft: screenPadding,
    paddingRight: space.md,
    paddingTop: space.lg,
  },
  title: {
    marginTop: space.sm,
  },
  segments: {
    paddingHorizontal: screenPadding,
  },
  list: {
    paddingHorizontal: screenPadding,
    paddingTop: space.sm,
    paddingBottom: space.xxxl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.lg,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: space.xs,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  shrink: {
    flexShrink: 1,
  },
  keep: {
    flexShrink: 0,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  unread: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.accent.primary,
  },
  request: {
    paddingVertical: space.xl,
    gap: space.lg,
  },
  requestTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
  },
  badges: {
    flexDirection: 'row',
    gap: space.xs,
  },
  note: {
    fontStyle: 'italic',
  },
  requestActions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  tile: {
    gap: space.sm,
    marginBottom: space.xl,
  },
  tileImage: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  tileLeft: {
    paddingRight: space.md / 2,
  },
  tileRight: {
    paddingLeft: space.md / 2,
  },
}));
