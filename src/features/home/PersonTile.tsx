import React from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar, Badge, Icon, Text, color, font, radius, space, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { haptics } from '@/lib/haptics';
import type { ScenePerson } from '@/types/scene';
import { useLinkUp } from './useLinkUp';
import { demoNotice, isDemo } from '@/features/demo/demo';

/** One person at a place: first letter, age, vibe, badges, and the one move you can make. */
export function PersonTile({ person, width }: { person: ScenePerson; width: number }) {
  const router = useRouter();
  const link = useLinkUp();
  const photo = useSignedUrl('profile-photos', person.photo);

  const action = person.connected
    ? { label: 'Chat', icon: 'chat' as const, on: true, run: () => link.openChat(person.user_id) }
    : person.request_state === 'received' && person.incoming_request_id
      ? { label: 'Accept', icon: 'check' as const, on: true, run: () => link.accept(person.incoming_request_id as string, person.user_id) }
      : person.request_state === 'sent'
        ? { label: 'Sent', icon: 'hourglass' as const, on: false, run: () => undefined }
        : { label: 'Link up', icon: 'addUser' as const, on: true, run: () => link.request(person.user_id) };

  const name = person.connected && person.first_name ? person.first_name : person.initial;

  return (
    <Pressable
      onPress={() => {
        haptics.light();
        if (isDemo(person.user_id)) return demoNotice();
        router.push({ pathname: '/user/[id]', params: { id: person.user_id } });
      }}
      style={[styles.tile, { width }, person.connected && styles.squad]}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${person.age ?? ''}, ${person.compatibility}% vibe`}
    >
      {person.compatibility >= 88 && !person.connected ? (
        <View style={styles.hot}>
          <Icon name="fire" size={11} filled color={color.text.inverse} />
        </View>
      ) : null}
      <Avatar size={52} initial={person.initial} uri={photo.data} ring={person.connected} />
      <Text variant="title" numberOfLines={1} style={styles.name}>
        {name}
        {person.age ? <Text variant="title" tone="secondary">{`, ${person.age}`}</Text> : null}
      </Text>
      <Text style={styles.vibe} tone="secondary">
        {person.connected ? 'your squad' : `${person.compatibility}% vibe`}
      </Text>
      <View style={styles.badges}>
        {person.badges.slice(0, 2).map((b) => (
          <Badge key={b.id} badge={b} size="mini" />
        ))}
      </View>
      <Pressable
        onPress={() => {
          if (!action.on) return;
          haptics.light();
          action.run();
        }}
        disabled={!action.on || link.pending}
        style={[styles.action, action.on ? (person.connected ? styles.actionInk : styles.actionLime) : styles.actionOff]}
        accessibilityRole="button"
        accessibilityLabel={action.label}
      >
        <Icon name={action.icon} size={13} color={action.on ? (person.connected ? color.text.inverse : color.accent.on) : color.text.tertiary} />
        <Text style={styles.actionText} tone={action.on ? (person.connected ? 'inverse' : 'onAccent') : 'tertiary'}>
          {action.label}
        </Text>
      </Pressable>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  tile: {
    alignItems: 'center',
    gap: 6,
    paddingTop: space.md + 2,
    paddingBottom: space.sm,
    paddingHorizontal: space.sm,
    borderRadius: radius.lg,
    backgroundColor: color.bg.elevated,
  },
  squad: {
    borderWidth: 1.5,
    borderColor: color.line.strong,
  },
  hot: {
    position: 'absolute',
    top: space.sm,
    right: space.sm,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.text.primary,
  },
  name: {
    marginTop: 2,
  },
  vibe: {
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 15,
    marginTop: -4,
  },
  badges: {
    flexDirection: 'row',
    gap: 4,
    minHeight: 28,
  },
  action: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 32,
    borderRadius: radius.full,
    marginTop: 2,
  },
  actionLime: {
    backgroundColor: color.accent.primary,
  },
  actionInk: {
    backgroundColor: color.text.primary,
  },
  actionOff: {
    backgroundColor: color.fill.secondary,
  },
  actionText: {
    fontFamily: font.sansBold,
    fontSize: 12,
    lineHeight: 15,
  },
}));
