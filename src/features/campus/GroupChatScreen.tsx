import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { Avatar, Button, Icon, IconButton, LoadingView, StateView, Text, color, font, radius, screenPadding, space, typeScale, themedStyles, enter } from '@/ui';
import { haptics } from '@/lib/haptics';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { clockTime } from '@/features/circle/time';
import { useGroup, useJoinGroup, useSendGroupMessage } from '@/features/social/api';
import { count as counted } from '@/lib/plural';

/** A campus group chat. You see first names of people in your squad, first letters for everyone else. */
export function GroupChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const reduce = useReducedMotion();
  const q = useGroup(id);
  const send = useSendGroupMessage(id);
  const join = useJoinGroup();
  const [draft, setDraft] = useState('');
  const scroll = useRef<ScrollView>(null);
  const count = q.data?.messages.length ?? 0;

  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(t);
  }, [count]);

  if (q.isPending) return <LoadingView />;
  if (!q.data) return <StateView title="This group is gone." actionLabel="Back" onAction={() => router.back()} />;
  const { group, messages } = q.data;

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    haptics.light();
    setDraft('');
    send.mutate(body);
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style={color.statusBar} />
      <View style={styles.header}>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <View style={styles.flex}>
          <Text variant="title" numberOfLines={1}>
            {group.name}
          </Text>
          <Text variant="caption" tone="tertiary">
            {counted(group.members, 'member')}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView ref={scroll} contentContainerStyle={styles.messages} showsVerticalScrollIndicator={false}>
          <View style={styles.intro}>
            <Text numberOfLines={1} variant="h2" align="center">
              {group.name}
            </Text>
            <Text variant="secondary" tone="secondary" align="center">
              {group.about}
            </Text>
          </View>
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const first = !prev || prev.sender.id !== m.sender.id;
            return (
              <Animated.View key={m.id} entering={reduce || i < count - 1 ? undefined : enter.rise} style={[styles.msgRow, m.sender.is_me && styles.mine, first && styles.firstOfGroup]}>
                {!m.sender.is_me ? <View style={styles.avatarSlot}>{first ? <PersonAvatar size={30} initial={m.sender.initial} photo={m.sender.photo} /> : null}</View> : null}
                <View style={styles.msgCol}>
                  {first && !m.sender.is_me ? (
                    <Text numberOfLines={1} variant="caption" tone="tertiary" style={styles.sender}>
                      {m.sender.name}
                    </Text>
                  ) : null}
                  <View style={[styles.bubble, m.sender.is_me ? styles.bubbleMine : styles.bubbleTheirs]}>
                    <Text variant="body" tone={m.sender.is_me ? 'onAccent' : 'primary'}>
                      {m.body}
                    </Text>
                  </View>
                  <Text variant="caption" tone="tertiary" style={[styles.time, m.sender.is_me && styles.timeMine]}>
                    {clockTime(m.created_at)}
                  </Text>
                </View>
              </Animated.View>
            );
          })}
        </ScrollView>

        {group.joined ? (
          <View style={styles.composer}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={`message ${group.name}`}
              placeholderTextColor={color.text.tertiary}
              selectionColor={color.accent.text}
              keyboardAppearance={color.blur}
              multiline
              maxLength={1000}
              style={styles.input}
              accessibilityLabel="Message"
            />
            <Pressable onPress={submit} disabled={!draft.trim()} style={[styles.send, !draft.trim() && styles.sendOff]} accessibilityRole="button" accessibilityLabel="Send">
              <Icon name="send" size={20} color={draft.trim() ? color.accent.on : color.text.tertiary} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.joinBar}>
            <Button title="Join to chat" variant="brand" loading={join.isPending} onPress={() => join.mutate({ id, join: true }, { onSuccess: () => { haptics.success(); q.refetch(); } })} />
          </View>
        )}
      </KeyboardAvoidingView>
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
    gap: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
  },
  messages: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.lg,
  },
  intro: {
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xl,
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    marginTop: 4,
  },
  firstOfGroup: {
    marginTop: space.md,
  },
  mine: {
    justifyContent: 'flex-end',
  },
  avatarSlot: {
    width: 30,
  },
  msgCol: {
    maxWidth: '78%',
  },
  sender: {
    marginLeft: space.sm,
    marginBottom: 2,
  },
  bubble: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm + 2,
    borderRadius: radius.xl,
  },
  bubbleMine: {
    backgroundColor: color.accent.primary,
    borderBottomRightRadius: 6,
  },
  bubbleTheirs: {
    backgroundColor: color.bg.raised,
    borderBottomLeftRadius: 6,
  },
  time: {
    marginTop: 2,
    marginHorizontal: space.sm,
    fontSize: 11,
  },
  timeMine: {
    textAlign: 'right',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingHorizontal: screenPadding,
    paddingVertical: space.sm,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    ...typeScale.body,
    fontFamily: font.sans,
    color: color.text.primary,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingTop: space.sm + space.xs,
    paddingBottom: space.sm + space.xs,
    outlineWidth: 0,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  sendOff: {
    backgroundColor: color.fill.secondary,
  },
  joinBar: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.sm,
  },
}));
