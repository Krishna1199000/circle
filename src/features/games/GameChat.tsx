import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Icon, IconButton, Sheet, Text, color, font, hairline, radius, space, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { isEmojiOnly, type GameChatMessage } from './api';

const QUICK = ['😂', '🔥', '👏', '😮', '😅', '🤝', '😎', '💀'];
const MORE = [
  '😀', '😁', '🤣', '😊', '😍', '😘', '😜', '🤪', '🤔', '🙄', '😬', '😴', '🥳', '😤', '😭', '🥺',
  '👍', '👎', '🙌', '🙏', '💪', '✌️', '🤞', '👀', '❤️', '💔', '💯', '⚡', '🎉', '🍻', '🎮', '🏆',
];

/** An emoji that floats up and fades, like reactions on a live stream. */
function Floater({ emoji, x, onDone }: { emoji: string; x: number; onDone: () => void }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 1700, easing: Easing.out(Easing.cubic) }, (f) => {
      if (f) scheduleOnRN(onDone);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.7 ? 1 : 1 - (t.value - 0.7) / 0.3,
    transform: [{ translateY: -170 * t.value }, { translateX: Math.sin(t.value * 6) * 10 }, { scale: 0.8 + t.value * 0.6 }],
  }));
  return <Animated.Text style={[styles.floater, { left: x }, style]}>{emoji}</Animated.Text>;
}

/** Chat dock under the board: last few messages, quick emoji, more emoji, text. */
export function GameChat({ name, messages, onSend }: { name: string; messages: GameChatMessage[]; onSend: (body: string) => void }) {
  const [draft, setDraft] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [floaters, setFloaters] = useState<{ id: string; emoji: string; x: number }[]>([]);
  const seen = useRef(new Set<string>());

  // Every emoji-only message (yours or theirs) floats up
  useEffect(() => {
    const fresh = messages.filter((m) => !seen.current.has(m.id));
    fresh.forEach((m) => seen.current.add(m.id));
    const emoji = fresh.filter((m) => isEmojiOnly(m.body));
    if (!emoji.length) return;
    setFloaters((f) => [...f, ...emoji.map((m) => ({ id: m.id, emoji: m.body.trim(), x: m.from === 'me' ? 40 + Math.random() * 80 : 200 + Math.random() * 80 }))]);
  }, [messages]);

  const send = (body: string) => {
    if (!body.trim()) return;
    haptics.light();
    onSend(body);
    setDraft('');
  };

  const recent = messages.slice(-3);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.floaters} pointerEvents="none">
        {floaters.map((f) => (
          <Floater key={f.id} emoji={f.emoji} x={f.x} onDone={() => setFloaters((list) => list.filter((x) => x.id !== f.id))} />
        ))}
      </View>

      <View style={styles.dock}>
        <View style={styles.messages}>
          {recent.length === 0 ? (
            <Text variant="caption" tone="tertiary" align="center">
              Say hi to {name}. Emoji welcome.
            </Text>
          ) : (
            recent.map((m) => (
              <Animated.View key={m.id} entering={FadeInDown.duration(220)} style={[styles.bubble, m.from === 'me' ? styles.mine : styles.theirs]}>
                <Text variant={isEmojiOnly(m.body) ? 'h2' : 'secondary'} tone={m.from === 'me' ? 'onAccent' : 'primary'}>
                  {m.body}
                </Text>
              </Animated.View>
            ))
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quick} keyboardShouldPersistTaps="handled">
          {QUICK.map((e) => (
            <Pressable key={e} onPress={() => send(e)} style={styles.emoji} accessibilityRole="button" accessibilityLabel={`Send ${e}`}>
              <Text style={styles.emojiText}>{e}</Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.composer}>
          <IconButton name="smiley" size={20} onPress={() => setMoreOpen(true)} accessibilityLabel="More emoji" />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={`Message ${name}`}
            placeholderTextColor={color.text.tertiary}
            style={styles.input}
            maxLength={200}
            returnKeyType="send"
            onSubmitEditing={() => send(draft)}
            accessibilityLabel="Message"
          />
          <Pressable onPress={() => send(draft)} disabled={!draft.trim()} style={[styles.send, !draft.trim() && styles.sendOff]} accessibilityRole="button" accessibilityLabel="Send">
            <Icon name="send" size={16} color={draft.trim() ? color.accent.on : color.text.tertiary} />
          </Pressable>
        </View>
      </View>

      <Sheet visible={moreOpen} onClose={() => setMoreOpen(false)} title="Emoji">
        <View style={styles.grid}>
          {MORE.map((e) => (
            <Pressable
              key={e}
              onPress={() => {
                send(e);
                setMoreOpen(false);
              }}
              style={styles.gridItem}
              accessibilityRole="button"
              accessibilityLabel={`Send ${e}`}
            >
              <Text style={styles.gridEmoji}>{e}</Text>
            </Pressable>
          ))}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = themedStyles(() => ({
  floaters: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 1,
    zIndex: 5,
  },
  floater: {
    position: 'absolute',
    top: -10,
    fontSize: 34,
  },
  dock: {
    gap: space.sm,
    paddingTop: space.md,
    borderTopWidth: hairline,
    borderTopColor: color.line.subtle,
  },
  messages: {
    gap: space.xs,
    minHeight: 40,
    justifyContent: 'flex-end',
  },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 2,
    borderRadius: radius.lg,
  },
  mine: {
    alignSelf: 'flex-end',
    backgroundColor: color.accent.primary,
    borderBottomRightRadius: radius.xs,
  },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: color.bg.elevated,
    borderBottomLeftRadius: radius.xs,
  },
  quick: {
    gap: space.xs,
  },
  emoji: {
    width: 44,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  emojiText: {
    fontSize: 20,
    lineHeight: 26,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingLeft: space.xs,
    paddingRight: space.xs,
    minHeight: 48,
    borderRadius: radius.full,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  input: {
    flex: 1,
    fontFamily: font.sans,
    fontSize: 15,
    color: color.text.primary,
    paddingVertical: space.sm,
    outlineWidth: 0,
  },
  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  sendOff: {
    backgroundColor: color.bg.elevated,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
    paddingBottom: space.lg,
  },
  gridItem: {
    width: '11.5%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridEmoji: {
    fontSize: 26,
    lineHeight: 32,
  },
}));
