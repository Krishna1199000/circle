import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Icon, IconButton, Text, color, font, radius, space, themedStyles, MediaView } from '@/ui';
import { haptics } from '@/lib/haptics';
import type { LiveChatMessage } from '@/types/vlogs';

/** A heart that floats up the right edge, like reactions on a live stream. */
function Heart({ onDone }: { onDone: () => void }) {
  const t = useSharedValue(0);
  const drift = useRef((Math.random() - 0.5) * 40).current;
  useEffect(() => {
    t.value = withTiming(1, { duration: 1900, easing: Easing.out(Easing.quad) }, (f) => {
      if (f) scheduleOnRN(onDone);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - t.value,
    transform: [{ translateY: -220 * t.value }, { translateX: drift * Math.sin(t.value * 3) }, { scale: 0.7 + t.value * 0.6 }],
  }));
  return (
    <Animated.View style={[styles.heart, style]} pointerEvents="none">
      <Icon name="heart" size={26} filled color={color.accent.text} />
    </Animated.View>
  );
}

/** Overlay chat for live streams: newest at the bottom; the host's replies are tagged. */
export function LiveChatOverlay({ messages, onSend }: { messages: LiveChatMessage[]; onSend: (body: string) => void }) {
  const [hearts, setHearts] = useState<number[]>([]);
  const heartSeq = useRef(0);
  const love = () => {
    haptics.light();
    setHearts((h) => [...h, ++heartSeq.current]);
  };
  const list = useRef<FlatList<LiveChatMessage>>(null);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const t = setTimeout(() => list.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [messages.length]);

  const send = () => {
    if (!draft.trim()) return;
    onSend(draft);
    setDraft('');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.wrap}>
      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(m) => m.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <Animated.View entering={FadeInDown.duration(240)} style={styles.line}>
            <Text variant="secondary">
              {item.host ? <Text style={styles.hostTag}>{' HOST '}</Text> : null}
              <Text variant="secondaryMedium" tone={item.mine ? 'primary' : item.host ? 'accent' : 'secondary'}>
                {item.host ? ' ' : ''}
                {item.mine ? 'You' : item.name}
              </Text>
              {`  ${item.body}`}
            </Text>
          </Animated.View>
        )}
      />
      <MediaView style={styles.inputRow}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="Say something"
          placeholderTextColor={color.text.tertiary}
          style={styles.input}
          maxLength={200}
          returnKeyType="send"
          onSubmitEditing={send}
          accessibilityLabel="Chat message"
        />
        <IconButton name="send" size={20} onPress={send} disabled={!draft.trim()} accessibilityLabel="Send" />
        <IconButton name="heart" size={20} tint={color.accent.text} onPress={love} accessibilityLabel="Send a heart" />
      </MediaView>
      <View style={styles.hearts} pointerEvents="none">
        {hearts.map((h) => (
          <Heart key={h} onDone={() => setHearts((list) => list.filter((x) => x !== h))} />
        ))}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = themedStyles(() => ({
  hostTag: {
    fontFamily: font.sansBold,
    fontSize: 10,
    color: color.accent.on,
    backgroundColor: color.accent.primary,
  },
  hearts: {
    position: 'absolute',
    right: space.sm,
    bottom: 56,
    width: 40,
    height: 1,
  },
  heart: {
    position: 'absolute',
    bottom: 0,
    right: 0,
  },
  wrap: {
    gap: space.md,
  },
  list: {
    maxHeight: 240,
  },
  listContent: {
    gap: space.sm,
    justifyContent: 'flex-end',
    flexGrow: 1,
  },
  line: {
    alignSelf: 'flex-start',
    maxWidth: '88%',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.sm,
    backgroundColor: color.media.scrim,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingLeft: space.lg,
    paddingRight: space.xs,
    minHeight: 48,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line.onPhoto,
  },
  input: {
    flex: 1,
    fontFamily: font.sans,
    fontSize: 15,
    color: color.text.primary,
    paddingVertical: space.sm,
    outlineWidth: 0,
  },
}));
