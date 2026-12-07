import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { Avatar, Badge, Button, Chip, Icon, Skeleton, StateView, Text, color, font, radius, space, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { relativeTime } from '@/features/circle/time';
import type { IncomingCard, SentCard } from '@/types/scene';
import { useCancelRequest, useRequestsOverview } from './api';
import { useLinkUp } from './useLinkUp';

function Who({ card, size = 52 }: { card: { initial: string; first_name: string | null; photo: string | null }; size?: number }) {
  const photo = useSignedUrl('profile-photos', card.photo);
  return <Avatar size={size} initial={card.first_name ?? card.initial} uri={photo.data} ring={!!card.first_name} />;
}

function IncomingRow({ r, index }: { r: IncomingCard; index: number }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const link = useLinkUp();
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.delay(index * 60).springify().damping(18)}
      exiting={FadeOut.duration(160)}
      layout={reduce ? undefined : LinearTransition.springify().damping(20)}
      style={styles.card}
    >
      <Pressable onPress={() => router.push({ pathname: '/user/[id]', params: { id: r.user_id } })} style={styles.row} accessibilityRole="button">
        <Who card={r} />
        <View style={styles.flex}>
          <Text variant="title">
            {r.first_name ?? r.initial}
            {r.age ? <Text variant="title" tone="secondary">{`, ${r.age}`}</Text> : null}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {[r.place_name ? `at ${r.place_name}` : null, relativeTime(r.created_at)].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <View style={styles.vibe}>
          <Text style={styles.vibeNum} tone="accent">
            {r.compatibility}%
          </Text>
          <Text style={styles.vibeLabel} tone="tertiary">
            vibe
          </Text>
        </View>
      </Pressable>
      {r.note ? (
        <View style={styles.note}>
          <Text variant="secondary">“{r.note}”</Text>
        </View>
      ) : null}
      {r.badges.length ? (
        <View style={styles.badges}>
          {r.badges.map((b) => (
            <Badge key={b.id} badge={b} size="mini" />
          ))}
          <Text variant="caption" tone="tertiary">
            {r.badges.map((b) => b.name).join(', ')}
          </Text>
        </View>
      ) : null}
      <View style={styles.buttons}>
        <Button title="Pass" variant="secondary" size="md" onPress={() => link.pass(r.id, r.user_id)} style={styles.flexBtn} />
        <Button
          title="Accept & chat"
          variant="brand"
          size="md"
          icon={<Icon name="check" size={16} color={color.accent.on} />}
          onPress={() => link.accept(r.id, r.user_id)}
          style={styles.flexBtn2}
        />
      </View>
    </Animated.View>
  );
}

function SentRow({ r, index }: { r: SentCard; index: number }) {
  const reduce = useReducedMotion();
  const link = useLinkUp();
  const cancel = useCancelRequest();
  const accepted = r.status === 'accepted';
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.delay(index * 60).springify().damping(18)}
      exiting={FadeOut.duration(160)}
      layout={reduce ? undefined : LinearTransition.springify().damping(20)}
      style={[styles.card, accepted && styles.cardWin]}
    >
      <View style={styles.row}>
        <Who card={r} />
        <View style={styles.flex}>
          <Text variant="title">
            {r.first_name ?? r.initial}
            {r.age ? <Text variant="title" tone="secondary">{`, ${r.age}`}</Text> : null}
          </Text>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            {[r.place_name ? `at ${r.place_name}` : null, `sent ${relativeTime(r.at)}`].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {accepted ? (
          <View style={styles.yes}>
            <Text style={styles.yesText} tone="onAccent">
              they said yes
            </Text>
          </View>
        ) : (
          <View style={styles.wait}>
            <Icon name="hourglass" size={13} color={color.text.secondary} />
            <Text style={styles.waitText} tone="secondary">
              waiting
            </Text>
          </View>
        )}
      </View>
      {accepted ? (
        <Button
          title={`Chat with ${r.first_name ?? 'them'}`}
          variant="primary"
          size="md"
          icon={<Icon name="chat" size={16} color={color.accent.on} />}
          onPress={() => link.openChat(r.user_id, r.conversation_id)}
        />
      ) : (
        <Pressable onPress={() => cancel.mutate(r.user_id)} style={styles.unsend} accessibilityRole="button">
          <Text variant="caption" tone="tertiary">
            unsend
          </Text>
        </Pressable>
      )}
    </Animated.View>
  );
}

/** Requests in and out. Accepting opens the chat straight away. */
export function RequestsView() {
  const [tab, setTab] = useState<'in' | 'out'>('in');
  const data = useRequestsOverview();

  if (data.isPending) {
    return (
      <View style={styles.list}>
        {[0, 1].map((i) => (
          <Skeleton key={i} height={160} corner={radius.xl} />
        ))}
      </View>
    );
  }
  if (data.isError) return <StateView title="Couldn't load requests." actionLabel="Retry" onAction={() => data.refetch()} />;

  const incoming = data.data.incoming;
  const sent = data.data.sent;

  return (
    <View style={styles.list}>
      <View style={styles.tabs}>
        <Chip label={`Received${incoming.length ? ` · ${incoming.length}` : ''}`} selected={tab === 'in'} onPress={() => setTab('in')} size="sm" />
        <Chip label={`Sent${sent.length ? ` · ${sent.length}` : ''}`} selected={tab === 'out'} onPress={() => setTab('out')} size="sm" />
      </View>
      {tab === 'in' ? (
        incoming.length ? (
          incoming.map((r, i) => <IncomingRow key={r.id} r={r} index={i} />)
        ) : (
          <StateView icon="hand" title="No requests rn." body="Check in somewhere fun. Badges are how people find you." />
        )
      ) : sent.length ? (
        sent.map((r, i) => <SentRow key={r.user_id} r={r} index={i} />)
      ) : (
        <StateView icon="addUser" title="You haven't shot your shot yet." body="Open a spot on the Scene and link up with someone." />
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  list: {
    gap: space.md,
  },
  tabs: {
    flexDirection: 'row',
    gap: space.sm,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
  card: {
    padding: space.lg,
    gap: space.md,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  cardWin: {
    borderWidth: 1.5,
    borderColor: color.accent.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  vibe: {
    alignItems: 'flex-end',
  },
  vibeNum: {
    fontFamily: font.black,
    fontSize: 20,
    lineHeight: 22,
  },
  vibeLabel: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 13,
  },
  note: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.lg,
    borderTopLeftRadius: 6,
    backgroundColor: color.fill.secondary,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  buttons: {
    flexDirection: 'row',
    gap: space.sm,
  },
  flexBtn: {
    flex: 1,
  },
  flexBtn2: {
    flex: 2,
  },
  yes: {
    paddingHorizontal: space.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  yesText: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 13,
  },
  wait: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  waitText: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 13,
  },
  unsend: {
    alignSelf: 'flex-start',
    paddingVertical: space.xs,
  },
}));
