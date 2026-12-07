import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  Avatar,
  Button,
  Icon,
  IconButton,
  Segmented,
  SkeletonPersonRow,
  StateView,
  Tap,
  Text,
  color,
  font,
  radius,
  screenPadding,
  space,
  themedStyles,
} from '@/ui';
import { useTabBarInset } from '@/features/navigation/TabBar';
import { useSignedUrl } from '@/lib/media';
import { useUserId } from '@/features/auth/session';
import { useConversations } from '@/features/circle/api';
import { relativeTime } from '@/features/circle/time';
import { sharePreview } from '@/features/chat/SharedCard';
import { useCampus, useInvites } from '@/features/social/api';
import type { ConversationSummary } from '@/types/models';
import { InvitesView } from './InvitesView';

type Seg = 'dms' | 'invites' | 'groups';

/** New links you haven't spoken to yet: the "your move" queue */
function YourMove({ items }: { items: ConversationSummary[] }) {
  const router = useRouter();
  if (!items.length) return null;
  return (
    <View style={styles.move}>
      <View style={styles.moveHead}>
        <Text variant="title">your move</Text>
        <Text variant="caption" tone="tertiary">
          new links, nobody's said hi yet
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.moveRow}>
        {items.map((c) => (
          <MoveBubble key={c.conversation_id} c={c} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: c.conversation_id } })} />
        ))}
      </ScrollView>
    </View>
  );
}

function MoveBubble({ c, onPress }: { c: ConversationSummary; onPress: () => void }) {
  const photo = useSignedUrl('profile-photos', c.photo_path);
  return (
    <Pressable onPress={onPress} style={styles.bubble} accessibilityRole="button" accessibilityLabel={`Say hi to ${c.first_name}`}>
      <Avatar size={64} uri={photo.data} initial={c.first_name} ring />
      <View style={styles.hi}>
        <Text style={styles.hiText}>👋</Text>
      </View>
      <Text variant="caption" numberOfLines={1}>
        {c.first_name}
      </Text>
    </Pressable>
  );
}

function ChatRow({ item, index }: { item: ConversationSummary; index: number }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const me = useUserId();
  const photo = useSignedUrl('profile-photos', item.photo_path);
  const mine = item.last_sender === me;
  const preview =
    item.last_type === 'deleted'
      ? 'message deleted'
      : item.last_type === 'image'
      ? `${mine ? 'you: ' : ''}sent a photo`
      : item.last_type === 'share'
        ? `${mine ? 'you: ' : ''}${sharePreview(item.last_body)}`
        : `${mine ? 'you: ' : ''}${item.last_body ?? ''}`;
  // Their turn and it's been a while: nudge with an icebreaker
  const stale = mine && Date.now() - Date.parse(item.last_at) > 6 * 3600_000;

  return (
    <Animated.View entering={reduce ? undefined : FadeInDown.delay(Math.min(index, 8) * 40).springify().damping(18)}>
      <Pressable
        onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.conversation_id } })}
        accessibilityRole="button"
        accessibilityLabel={`${item.first_name}. ${preview}${item.unread ? `. ${item.unread} unread` : ''}`}
        style={styles.row}
      >
        <Avatar size={56} uri={photo.data} initial={item.first_name} />
        <View style={styles.rowText}>
          <View style={styles.rowTop}>
            <Text variant="title" numberOfLines={1} style={styles.flex}>
              {item.first_name}
            </Text>
            <Text variant="caption" tone="tertiary">
              {relativeTime(item.last_at)}
            </Text>
          </View>
          <View style={styles.rowTop}>
            <Text variant="secondary" tone={item.unread ? 'primary' : 'tertiary'} numberOfLines={1} style={[styles.flex, item.unread ? styles.bold : null]}>
              {preview}
            </Text>
            {item.unread ? (
              <View style={styles.unread}>
                <Text style={styles.unreadText} tone="onAccent">
                  {item.unread}
                </Text>
              </View>
            ) : null}
          </View>
          {stale ? (
            <View style={styles.nudge}>
              <Icon name="sparkle" size={12} color={color.accent.text} filled />
              <Text style={styles.nudgeText} tone="accent">
                gone quiet? try an icebreaker
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

function Dms() {
  const conversations = useConversations();
  if (conversations.isPending)
    return (
      <View>
        {[0, 1, 2, 3].map((i) => (
          <SkeletonPersonRow key={i} />
        ))}
      </View>
    );
  if (conversations.isError) return <StateView title="Chats aren't loading." actionLabel="Retry" onAction={() => conversations.refetch()} />;
  const fresh = conversations.data.filter((c) => !c.last_type);
  const talking = conversations.data.filter((c) => c.last_type);
  if (!conversations.data.length) {
    return <StateView icon="chat" title="No chats yet." body="Link up with someone on the Scene. When they accept, the chat opens here." />;
  }
  return (
    <View>
      <YourMove items={fresh} />
      {talking.map((c, i) => (
        <ChatRow key={c.conversation_id} item={c} index={i} />
      ))}
    </View>
  );
}

function Groups() {
  const router = useRouter();
  const campus = useCampus();
  const joined = (campus.data?.groups ?? []).filter((g) => g.joined);
  if (campus.isPending) return <SkeletonPersonRow />;
  if (!campus.data?.me.verified) {
    return (
      <View style={styles.campusCta}>
        <Icon name="campus" size={32} color={color.accent.text} />
        <Text variant="h2">Your campus is on Circle.</Text>
        <Text variant="secondary" tone="secondary">
          Verify your college email to join class groups, clubs and fest squads.
        </Text>
        <Button title="Find my campus" variant="brand" size="md" onPress={() => router.push('/campus')} style={styles.ctaBtn} />
      </View>
    );
  }
  return (
    <View>
      {joined.map((g) => (
        <Pressable key={g.id} onPress={() => router.push({ pathname: '/campus/group/[id]', params: { id: g.id } })} style={styles.row} accessibilityRole="button" accessibilityLabel={g.name}>
          <View style={styles.groupIcon}>
            <Icon name={g.kind === 'fest_squad' ? 'confetti' : g.kind === 'official' ? 'campus' : g.kind === 'class' ? 'users' : 'music'} size={24} color={color.sticker.sky} />
          </View>
          <View style={styles.rowText}>
            <View style={styles.rowTop}>
              <Text variant="title" numberOfLines={1} style={styles.flex}>
                {g.name}
              </Text>
              {g.last_at ? (
                <Text variant="caption" tone="tertiary">
                  {relativeTime(g.last_at)}
                </Text>
              ) : null}
            </View>
            <Text variant="secondary" tone="tertiary" numberOfLines={1}>
              {g.last_message ?? `${g.members} members`}
            </Text>
          </View>
        </Pressable>
      ))}
      <Button title="Browse campus groups" variant="secondary" size="md" onPress={() => router.push('/campus')} style={styles.browse} />
    </View>
  );
}

/** Chats: DMs with icebreakers, invites you host (and who's coming), and campus groups. */
export function ChatsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const bottom = useTabBarInset();
  const [seg, setSeg] = useState<Seg>('dms');
  const invites = useInvites();
  const requests = (invites.data?.hosting ?? []).reduce((n, h) => n + h.counts.requested, 0);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([qc.invalidateQueries({ queryKey: ['circle'] }), qc.invalidateQueries({ queryKey: ['invites'] }), qc.invalidateQueries({ queryKey: ['campus'] })]);
    setRefreshing(false);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style={color.statusBar} />
      <View style={styles.header}>
        <Text variant="display" style={styles.flex}>
          Chats
        </Text>
        <IconButton name="at" onPress={() => router.push('/find')} accessibilityLabel="Find someone by username" />
        <Tap onPress={() => router.push('/host/party')} style={styles.newBtn} accessibilityRole="button" accessibilityLabel="Create an invite">
          <View style={styles.newInner}>
            <Icon name="plus" size={16} color={color.accent.on} />
            <Text style={styles.newText} tone="onAccent">
              Invite
            </Text>
          </View>
        </Tap>
      </View>
      <View style={styles.seg}>
        <Segmented
          value={seg}
          onChange={setSeg}
          items={[
            { value: 'dms', label: 'DMs' },
            { value: 'invites', label: 'Invites', count: requests },
            { value: 'groups', label: 'Groups' },
          ]}
        />
      </View>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: bottom }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={color.accent.text} colors={[color.accent.text]} />}
      >
        {seg === 'dms' ? <Dms /> : seg === 'invites' ? <InvitesView /> : <Groups />}
      </ScrollView>
    </SafeAreaView>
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
    alignItems: 'center',
    gap: space.xs,
    paddingLeft: screenPadding,
    paddingRight: screenPadding,
    paddingTop: space.md,
  },
  newBtn: {
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  newInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: space.md + 2,
  },
  newText: {
    fontFamily: font.sansBold,
    fontSize: 14,
    lineHeight: 18,
  },
  seg: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.md,
  },
  body: {
    paddingHorizontal: screenPadding,
  },
  move: {
    marginBottom: space.md,
    paddingVertical: space.lg,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
    gap: space.md,
  },
  moveHead: {
    paddingHorizontal: space.lg,
    gap: 2,
  },
  moveRow: {
    gap: space.lg,
    paddingHorizontal: space.lg,
  },
  bubble: {
    width: 68,
    alignItems: 'center',
    gap: space.xs,
  },
  hi: {
    position: 'absolute',
    top: 44,
    right: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
  },
  hiText: {
    fontSize: 13,
    lineHeight: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  bold: {
    fontFamily: font.sansSemiBold,
  },
  unread: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  unreadText: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 13,
  },
  nudge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  nudgeText: {
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 15,
  },
  campusCta: {
    padding: space.xl,
    gap: space.sm,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  ctaBtn: {
    alignSelf: 'flex-start',
    marginTop: space.sm,
  },
  groupIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.sticker.skySoft,
  },
  browse: {
    marginTop: space.lg,
  },
}));
