import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Icon, Text, color, screenPadding, space, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { useUserId } from '@/features/auth/session';
import { useSnapInbox, useStories } from './api';
import type { SnapInboxItem, StoryGroup } from '@/types/models';

const SIZE = 60;
const RING = SIZE + 8;

function Ring({ seen, children }: { seen: boolean; children: React.ReactNode }) {
  return <View style={[styles.ring, { borderColor: seen ? color.line.strong : color.accent.text, borderWidth: seen ? 1.5 : 2.5 }]}>{children}</View>;
}

function StoryBubble({ group }: { group: StoryGroup }) {
  const router = useRouter();
  const photo = useSignedUrl('profile-photos', group.photo_path);
  return (
    <Pressable
      style={styles.item}
      onPress={() => router.push({ pathname: '/story/[userId]', params: { userId: group.user_id } })}
      accessibilityRole="button"
      accessibilityLabel={`${group.is_self ? 'Your story' : `${group.first_name}'s story`}${group.all_viewed ? ', seen' : ''}`}
    >
      <Ring seen={group.all_viewed}>
        <Avatar size={SIZE} uri={photo.data} initial={group.first_name} />
      </Ring>
      <Text variant="caption" tone={group.all_viewed ? 'tertiary' : 'primary'} numberOfLines={1}>
        {group.is_self ? 'You' : group.first_name}
      </Text>
    </Pressable>
  );
}

function SnapBubble({ snap }: { snap: SnapInboxItem }) {
  const router = useRouter();
  const photo = useSignedUrl('profile-photos', snap.photo_path);
  return (
    <Pressable
      style={styles.item}
      onPress={() => router.push({ pathname: '/view-snap/[id]', params: { id: snap.snap_id, name: snap.first_name } })}
      accessibilityRole="button"
      accessibilityLabel={`Unopened snap from ${snap.first_name}`}
    >
      <View style={[styles.ring, styles.snapRing]}>
        <Avatar size={SIZE} uri={photo.data} initial={snap.first_name} />
      </View>
      <Text variant="caption" numberOfLines={1}>
        Snap
      </Text>
    </Pressable>
  );
}

/** Unopened snaps first, then Stories from your Circle (24 h). */
export function StoriesRow() {
  const router = useRouter();
  const me = useUserId();
  const stories = useStories();
  const inbox = useSnapInbox();
  const groups = stories.data ?? [];
  const hasOwn = groups.some((g) => g.user_id === me);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.row}>
      {!hasOwn ? (
        <Pressable style={styles.item} onPress={() => router.push('/camera')} accessibilityRole="button" accessibilityLabel="Add to your story">
          <View style={[styles.ring, styles.addRing]}>
            <Icon name="plus" size={22} color={color.text.secondary} />
          </View>
          <Text variant="caption" tone="tertiary">
            Your story
          </Text>
        </Pressable>
      ) : null}
      {(inbox.data ?? []).map((s) => (
        <SnapBubble key={s.snap_id} snap={s} />
      ))}
      {groups.map((g) => (
        <StoryBubble key={g.user_id} group={g} />
      ))}
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  // A horizontal ScrollView otherwise stretches to fill the column
  scroller: {
    flexGrow: 0,
  },
  row: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.lg,
    gap: space.md + 2,
  },
  item: {
    width: RING,
    alignItems: 'center',
    gap: space.xs,
  },
  ring: {
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  snapRing: {
    borderWidth: 2.5,
    borderColor: color.sticker.pink,
  },
  addRing: {
    borderColor: color.line.strong,
    borderStyle: 'dashed',
    borderWidth: 1.5,
    backgroundColor: color.fill.secondary,
  },
}));
