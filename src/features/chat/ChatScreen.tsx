import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import {
  Avatar,
  Icon,
  IconButton,
  LoadingDots,
  Sheet,
  Spinner,
  Skeleton,
  StateView,
  Text,
  color,
  hairline,
  radius,
  screenPadding,
  space,
  typeScale,
  toast,
  themedStyles,
} from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { friendlyError } from '@/lib/errors';
import { useUserId } from '@/features/auth/session';
import { circleKeys, useConversations } from '@/features/circle/api';
import { clockTime } from '@/features/circle/time';
import { SafetySheet } from '@/features/profile/SafetySheet';
import * as ImagePicker from 'expo-image-picker';
import { haptics } from '@/lib/haptics';
import { SignedImage } from '@/features/media/SignedImage';
import { ImageViewer } from '@/features/media/ImageViewer';
import * as Clipboard from 'expo-clipboard';
import { confirm } from '@/lib/confirm';
import { SharedCard } from './SharedCard';
import { IcebreakerPanel } from './IcebreakerPanel';
import { canEdit, markRead, useChatRealtime, useDeleteMessage, useEditMessage, useMessages, useReact, useSend, useSendImage } from './api';
import { REACTIONS, type Message } from '@/types/models';

const GROUP_GAP_MS = 10 * 60_000;
const DOUBLE_TAP_MS = 260;

const fullTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function MenuRow({ icon, label, onPress, danger }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.menuRow} accessibilityRole="button" accessibilityLabel={label}>
      <Icon name={icon} size={20} color={danger ? color.state.danger : color.text.primary} />
      <Text variant="body" style={danger ? styles.danger : undefined}>
        {label}
      </Text>
    </Pressable>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text variant="secondary" tone="secondary">
        {label}
      </Text>
      <Text variant="bodyMedium">{value}</Text>
    </View>
  );
}

interface RowHandlers {
  onMenu: (m: Message) => void;
  onOpenImage: (path: string) => void;
  onHeart: (m: Message) => void;
  onRetry: (m: Message) => void;
  onAnswer: (text: string) => void;
}

/**
 * One message. Memoised: typing, a new message or a reaction elsewhere doesn't re-draw it, which
 * is what keeps the list smooth.
 */
const MessageRow = memo(function MessageRow({
  item,
  mine,
  endsGroup,
  isLastMine,
  handlers,
}: {
  item: Message;
  mine: boolean;
  endsGroup: boolean;
  isLastMine: boolean;
  handlers: RowHandlers;
}) {
  const reduce = useReducedMotion();
  const lastTap = useRef(0);
  const heart = useSharedValue(0);
  const heartStyle = useAnimatedStyle(() => ({ opacity: heart.value, transform: [{ scale: 0.4 + heart.value * 0.8 }] }));
  const sending = item.status === 'sending';
  const failed = item.status === 'failed';
  const reactions = item.message_reactions ?? [];

  const onPress = () => {
    if (failed) {
      handlers.onRetry(item);
      return;
    }
    if (item.type === 'image' && item.media_path) {
      handlers.onOpenImage(item.media_path);
      return;
    }
    // Double tap a message to heart it, like Instagram
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS && item.type !== 'deleted' && !sending) {
      lastTap.current = 0;
      if (!reduce) heart.value = withSequence(withSpring(1, { damping: 9, stiffness: 320 }), withTiming(0, { duration: 350 }));
      handlers.onHeart(item);
    } else lastTap.current = now;
  };

  const content =
    item.type === 'deleted' ? (
      <View style={[styles.bubble, styles.deleted]}>
        <Text variant="secondary" tone="tertiary" style={styles.italic}>
          {mine ? 'You deleted this message' : 'This message was deleted'}
        </Text>
      </View>
    ) : item.type === 'image' ? (
      item.local_uri ? (
        <View style={[styles.photo, styles.photoFrame]}>
          <Image source={{ uri: item.local_uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          {sending ? (
            <View style={styles.photoSending}>
              <Spinner size={22} />
            </View>
          ) : null}
        </View>
      ) : (
        <SignedImage bucket="chat-media" path={item.media_path} style={styles.photo} corner={radius.lg} accessibilityLabel="Photo, tap to open" />
      )
    ) : item.type === 'share' && item.body ? (
      <SharedCard payload={item.body} mine={mine} onAnswer={handlers.onAnswer} />
    ) : (
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs, failed && styles.failedBubble]}>
        <Text variant="body" tone={mine ? 'onAccent' : 'primary'}>
          {item.body}
        </Text>
      </View>
    );

  const meta = failed
    ? 'Not delivered · Tap to retry'
    : sending
      ? 'Sending…'
      : `${item.edited_at && item.type !== 'deleted' ? 'edited · ' : ''}${isLastMine && item.read_at ? `Seen ${clockTime(item.read_at)}` : clockTime(item.created_at)}`;

  return (
    <View style={[styles.messageRow, mine ? styles.mineRow : styles.theirsRow, endsGroup && styles.groupEnd]}>
      <Pressable
        onPress={onPress}
        onLongPress={() => {
          if (sending || failed) return;
          haptics.light();
          handlers.onMenu(item);
        }}
        delayLongPress={300}
        accessibilityHint={failed ? 'Tap to send again' : 'Double tap to heart, long press for more'}
      >
        {content}
        <Animated.View pointerEvents="none" style={[styles.heart, heartStyle]}>
          <Icon name="heart" size={34} filled color={color.state.danger} />
        </Animated.View>
      </Pressable>

      {reactions.length > 0 ? (
        <View style={styles.reactions} accessibilityLabel={`Reactions: ${reactions.map((r) => r.emoji).join(' ')}`}>
          <Text variant="caption">
            {Array.from(new Set(reactions.map((r) => r.emoji))).join(' ')}
            {reactions.length > 1 ? `  ${reactions.length}` : ''}
          </Text>
        </View>
      ) : null}

      {endsGroup || failed || (mine && isLastMine) ? (
        <Text variant="caption" tone={failed ? 'danger' : 'tertiary'} style={styles.meta}>
          {meta}
        </Text>
      ) : null}
    </View>
  );
});

/**
 * The message box owns what you're typing, so a keystroke re-draws only the box, never the
 * conversation above it.
 */
const Composer = memo(function Composer({
  editing,
  iceShown,
  imageBusy,
  onSend,
  onEdit,
  onCancelEdit,
  onTyping,
  onPickImage,
  onToggleIce,
}: {
  editing: Message | null;
  iceShown: boolean;
  imageBusy: boolean;
  onSend: (body: string) => void;
  onEdit: (target: Message, body: string) => void;
  onCancelEdit: () => void;
  onTyping: () => void;
  onPickImage: () => void;
  onToggleIce: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState('');
  const input = useRef<TextInput>(null);
  const { progress } = useReanimatedKeyboardAnimation();
  const rest = Math.max(insets.bottom, space.sm);
  // Home-indicator space while the keyboard is down; none above the keyboard (no gap)
  const pad = useAnimatedStyle(() => ({ paddingBottom: interpolate(progress.value, [0, 1], [rest, space.sm]) }));

  useEffect(() => {
    if (!editing) return;
    setDraft(editing.body ?? '');
    input.current?.focus();
  }, [editing]);

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    haptics.light();
    if (editing) onEdit(editing, body);
    else onSend(body);
  };

  const ready = !!draft.trim();

  return (
    <Animated.View style={pad}>
      {editing ? (
        <View style={styles.editBar}>
          <Icon name="edit" size={16} color={color.text.secondary} />
          <View style={styles.flex}>
            <Text variant="caption" tone="secondary">
              Editing message
            </Text>
            <Text variant="secondary" numberOfLines={1}>
              {editing.body}
            </Text>
          </View>
          <IconButton
            name="close"
            onPress={() => {
              setDraft('');
              onCancelEdit();
            }}
            accessibilityLabel="Cancel editing"
          />
        </View>
      ) : null}
      <View style={styles.composer}>
        <View style={styles.inputWrap}>
          {!ready && !editing ? (
            <IconButton
              name="sparkle"
              onPress={onToggleIce}
              accessibilityLabel={iceShown ? 'Hide icebreakers' : 'Show icebreakers'}
              tint={iceShown ? color.accent.text : color.text.secondary}
            />
          ) : null}
          <TextInput
            ref={input}
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              if (v) onTyping();
            }}
            placeholder="Message…"
            placeholderTextColor={color.text.tertiary}
            selectionColor={color.accent.text}
            keyboardAppearance={color.blur}
            multiline
            maxLength={2000}
            style={[styles.input, (ready || editing) && styles.inputTyping]}
            accessibilityLabel="Message"
          />
          {ready || editing ? (
            <Pressable onPress={submit} disabled={!ready} hitSlop={space.sm} style={styles.sendText} accessibilityRole="button" accessibilityLabel={editing ? 'Save edit' : 'Send message'}>
              <Text variant="bodyMedium" tone="accent">
                {editing ? 'Save' : 'Send'}
              </Text>
            </Pressable>
          ) : (
            <IconButton name="image" onPress={onPickImage} disabled={imageBusy} accessibilityLabel="Send a photo" tint={color.text.secondary} />
          )}
        </View>
      </View>
    </Animated.View>
  );
});

export function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useUserId();
  const conversations = useConversations();
  const summary = conversations.data?.find((c) => c.conversation_id === id);
  const photo = useSignedUrl('profile-photos', summary?.photo_path);
  const messages = useMessages(id);
  const send = useSend(id);
  const sendImage = useSendImage(id);
  const react = useReact(id);
  const edit = useEditMessage(id);
  const remove = useDeleteMessage(id);
  const { otherTyping, notifyTyping } = useChatRealtime(id);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<Message | null>(null);
  const [menuMode, setMenuMode] = useState<'actions' | 'info'>('actions');
  const [editing, setEditing] = useState<Message | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [iceOpen, setIceOpen] = useState<boolean | null>(null);
  const listRef = useRef<FlashListRef<Message>>(null);

  useEffect(() => {
    markRead(id).then(() => qc.invalidateQueries({ queryKey: circleKeys.conversations }));
  }, [id, qc]);

  // Oldest → newest for display
  const list = useMemo(() => (messages.data?.pages.flat() ?? []).slice().reverse(), [messages.data]);
  const lastMineId = useMemo(() => {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].sender_id === me) return list[i].id;
    return undefined;
  }, [list, me]);

  const toBottom = () => requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));

  // Handlers read the latest state through a ref, so the object (and every row) stays the same
  const latest = useRef({ send, sendImage, react, list });
  latest.current = { send, sendImage, react, list };
  const sendText = useCallback((body: string) => {
    latest.current.send.send(body, { onError: (e) => toast(friendlyError(e, "That message didn't send."), 'danger') });
    toBottom();
  }, []);
  const handlers = useMemo<RowHandlers>(
    () => ({
      onMenu: (m) => {
        setMenuMode('actions');
        setMenuFor(m);
      },
      onOpenImage: (path) => setViewing(path),
      onHeart: (m) => {
        haptics.light();
        const mine = m.message_reactions?.find((r) => r.user_id === me);
        // Double tap adds a heart; it never takes one away
        if (mine?.emoji !== '❤️') latest.current.react.mutate({ message: m, emoji: '❤️' });
      },
      onRetry: (m) => {
        haptics.light();
        if (m.type === 'image' && m.local_uri) latest.current.sendImage.send({ uri: m.local_uri, mimeType: 'image/jpeg', retryId: m.id });
        else if (m.body) latest.current.send.send({ body: m.body, type: m.type === 'share' ? 'share' : 'text', retryId: m.id });
      },
      onAnswer: sendText,
    }),
    [me, sendText],
  );

  const pickImage = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled) return;
    const asset = result.assets[0];
    latest.current.sendImage.send({ uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' }, { onError: (e) => toast(friendlyError(e, "That photo didn't send."), 'danger') });
    toBottom();
  }, []);

  const sendShare = (payload: string) => {
    send.send({ body: payload, type: 'share' }, { onError: (e) => toast(friendlyError(e, "That didn't send."), 'danger') });
    setIceOpen(false);
    toBottom();
  };
  // Icebreakers show by themselves while the chat is still quiet; the sparkle toggles them any time
  const quiet = !messages.isPending && list.length < 2;
  // They deleted their account: the history stays, nothing new can be sent
  const gone = !!summary?.deleted;
  const showIce = !!summary && !gone && (iceOpen ?? quiet);

  const onEdit = useCallback(
    (target: Message, body: string) => {
      setEditing(null);
      if (body === target.body) return;
      edit.mutate({ id: target.id, body }, { onError: (e) => toast(friendlyError(e, "Couldn't edit that message."), 'danger') });
    },
    [edit],
  );
  const onCancelEdit = useCallback(() => setEditing(null), []);
  const onToggleIce = useCallback(() => setIceOpen((v) => !(v ?? quiet)), [quiet]);

  const closeMenu = () => {
    setMenuFor(null);
    setMenuMode('actions');
  };

  const startEdit = (m: Message) => {
    closeMenu();
    setEditing(m);
  };

  const deleteMessage = async (m: Message) => {
    closeMenu();
    const ok = await confirm('Delete this message?', 'It will be removed for both of you.');
    if (!ok) return;
    haptics.light();
    remove.mutate(m.id, { onError: (e) => toast(friendlyError(e, "Couldn't delete that message."), 'danger') });
  };

  const copy = async (m: Message) => {
    closeMenu();
    if (!m.body) return;
    await Clipboard.setStringAsync(m.body);
    toast('Copied');
  };

  const renderMessage = useCallback(
    ({ item, index }: { item: Message; index: number }) => {
      const next = list[index + 1];
      const endsGroup = !next || next.sender_id !== item.sender_id || Date.parse(next.created_at) - Date.parse(item.created_at) > GROUP_GAP_MS;
      return <MessageRow item={item} mine={item.sender_id === me} endsGroup={endsGroup} isLastMine={item.id === lastMineId} handlers={handlers} />;
    },
    [list, me, lastMineId, handlers],
  );

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <StatusBar style={color.statusBar} />
      <View style={styles.header}>
        <IconButton name="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))} accessibilityLabel="Back" />
        <Pressable
          style={styles.who}
          onPress={() => summary && router.push({ pathname: '/user/[id]', params: { id: summary.user_id } })}
          accessibilityRole="button"
          accessibilityLabel={summary ? `${summary.first_name}, view profile` : 'View profile'}
        >
          <Avatar size={36} uri={photo.data} initial={summary?.first_name ?? ''} />
          <View style={styles.whoText}>
            <Text numberOfLines={1} variant="bodyMedium">
              {summary?.first_name ?? ''}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {gone ? 'account deleted' : otherTyping ? 'typing…' : 'in your Circle'}
            </Text>
          </View>
        </Pressable>
        <IconButton name="more" onPress={() => setSafetyOpen(true)} accessibilityLabel="More options" />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {messages.isPending ? (
          <View style={styles.loading}>
            <Skeleton width="55%" height={44} corner={radius.lg} />
            <View style={styles.mineRow}>
              <Skeleton width="40%" height={44} corner={radius.lg} />
            </View>
            <Skeleton width="65%" height={44} corner={radius.lg} />
          </View>
        ) : messages.isError ? (
          <View style={styles.loading}>
            <StateView title="Couldn't load this chat." actionLabel="Try again" onAction={() => messages.refetch()} />
          </View>
        ) : (
          <FlashList
            ref={listRef}
            data={list}
            keyExtractor={(m) => m.id}
            renderItem={renderMessage}
            getItemType={(m) => m.type}
            contentContainerStyle={styles.messages}
            maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            onStartReached={() => {
              if (messages.hasNextPage && !messages.isFetchingNextPage) messages.fetchNextPage();
            }}
            ListHeaderComponent={
              messages.isFetchingNextPage ? (
                <View style={styles.older}>
                  <Spinner size={22} />
                </View>
              ) : null
            }
            ListEmptyComponent={
              <View style={styles.empty}>
                <Icon name="confetti" size={48} color={color.text.secondary} />
                <Text variant="h1" align="center">
                  you're linked{summary ? ` with ${summary.first_name}` : ''}
                </Text>
                <Text variant="secondary" tone="secondary" align="center">
                  no pressure. pick an opener below, or just wave.
                </Text>
              </View>
            }
            ListFooterComponent={
              otherTyping ? (
                <View style={[styles.messageRow, styles.theirsRow]}>
                  <View style={[styles.bubble, styles.theirs]}>
                    <LoadingDots />
                  </View>
                </View>
              ) : null
            }
          />
        )}

        {showIce && summary ? (
          <IcebreakerPanel
            otherId={summary.user_id}
            name={summary.first_name}
            onSend={(t) => {
              sendText(t);
              setIceOpen(false);
            }}
            onShare={sendShare}
            onClose={() => setIceOpen(false)}
          />
        ) : null}

        {gone ? (
          <View style={styles.goneBar}>
            <Text variant="secondary" tone="secondary" align="center">
              This account isn&apos;t on Circle anymore. You can still read your messages.
            </Text>
          </View>
        ) : (
        <Composer
          editing={editing}
          iceShown={showIce}
          imageBusy={false}
          onSend={sendText}
          onEdit={onEdit}
          onCancelEdit={onCancelEdit}
          onTyping={notifyTyping}
          onPickImage={pickImage}
          onToggleIce={onToggleIce}
        />
        )}
      </KeyboardAvoidingView>

      <Sheet visible={!!menuFor} onClose={closeMenu} title={menuMode === 'info' ? 'Message info' : undefined}>
        {menuFor && menuMode === 'info' ? (
          <View style={styles.info}>
            <InfoRow label="Sent" value={fullTime(menuFor.created_at)} />
            {menuFor.sender_id === me ? (
              <InfoRow label={menuFor.read_at ? 'Seen' : 'Delivered'} value={menuFor.read_at ? fullTime(menuFor.read_at) : 'Not seen yet'} />
            ) : (
              <InfoRow label="From" value={summary?.first_name ?? ''} />
            )}
            {menuFor.edited_at && menuFor.type !== 'deleted' ? <InfoRow label="Edited" value={fullTime(menuFor.edited_at)} /> : null}
            {menuFor.deleted_at ? <InfoRow label="Deleted" value={fullTime(menuFor.deleted_at)} /> : null}
          </View>
        ) : menuFor ? (
          <View>
            {menuFor.type !== 'deleted' ? (
              <View style={styles.reactionBar} accessibilityRole="menu">
                {REACTIONS.map((emoji) => {
                  const chosen = menuFor.message_reactions?.find((r) => r.user_id === me)?.emoji === emoji;
                  return (
                    <Pressable
                      key={emoji}
                      onPress={() => {
                        haptics.selection();
                        react.mutate({ message: menuFor, emoji });
                        closeMenu();
                      }}
                      accessibilityRole="menuitem"
                      accessibilityLabel={`React ${emoji}`}
                      style={[styles.reactionOption, chosen && styles.reactionChosen]}
                    >
                      <Text variant="h2">{emoji}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {menuFor.type === 'text' && menuFor.body ? <MenuRow icon="copy" label="Copy" onPress={() => copy(menuFor)} /> : null}
            {canEdit(menuFor, me) ? <MenuRow icon="edit" label="Edit" onPress={() => startEdit(menuFor)} /> : null}
            {menuFor.type === 'image' && menuFor.media_path ? (
              <MenuRow
                icon="image"
                label="Open photo"
                onPress={() => {
                  setViewing(menuFor.media_path);
                  closeMenu();
                }}
              />
            ) : null}
            <MenuRow icon="info" label="Info" onPress={() => setMenuMode('info')} />
            {menuFor.sender_id === me && menuFor.type !== 'deleted' ? (
              <MenuRow icon="trash" label="Delete for everyone" danger onPress={() => deleteMessage(menuFor)} />
            ) : null}
          </View>
        ) : null}
      </Sheet>

      <ImageViewer bucket="chat-media" path={viewing} onClose={() => setViewing(null)} caption={summary?.first_name} />

      {summary ? (
        <SafetySheet visible={safetyOpen} onClose={() => setSafetyOpen(false)} userId={summary.user_id} name={summary.first_name} connected />
      ) : null}
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  goneBar: {
    paddingHorizontal: space.xl,
    paddingTop: space.lg,
    paddingBottom: space.xl,
    borderTopWidth: hairline,
    borderTopColor: color.line.subtle,
  },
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
    paddingHorizontal: screenPadding - space.md,
    paddingVertical: space.sm,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
  },
  who: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  // Lets a long name truncate instead of pushing the header's buttons off screen
  whoText: {
    flexShrink: 1,
  },
  loading: {
    padding: screenPadding,
    gap: space.md,
  },
  messages: {
    paddingHorizontal: screenPadding,
    paddingVertical: space.lg,
  },
  older: {
    alignItems: 'center',
    paddingVertical: space.lg,
  },
  empty: {
    paddingTop: space.xxxl,
    gap: space.sm,
    alignItems: 'center',
  },
  messageRow: {
    marginBottom: 3,
  },
  groupEnd: {
    marginBottom: space.lg,
  },
  mineRow: {
    alignItems: 'flex-end',
  },
  theirsRow: {
    alignItems: 'flex-start',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: radius.xl,
    paddingVertical: space.sm + 2,
    paddingHorizontal: space.lg,
  },
  mine: {
    backgroundColor: color.accent.primary,
  },
  theirs: {
    backgroundColor: color.bg.raised,
  },
  failedBubble: {
    opacity: 0.55,
  },
  photo: {
    width: 220,
    height: 275,
  },
  photoFrame: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  photoSending: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.media.dim,
  },
  heart: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleted: {
    borderWidth: hairline,
    borderColor: color.line.strong,
    backgroundColor: 'transparent',
  },
  italic: {
    fontStyle: 'italic',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 52,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
  },
  danger: {
    color: color.state.danger,
  },
  info: {
    gap: space.md,
    paddingBottom: space.sm,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 40,
    borderBottomWidth: hairline,
    borderBottomColor: color.line.subtle,
  },
  editBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingLeft: screenPadding,
    paddingRight: space.sm,
    paddingVertical: space.xs,
    borderTopWidth: hairline,
    borderTopColor: color.line.subtle,
  },
  reactionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.xs,
    padding: space.xs,
    marginBottom: space.md,
    borderRadius: radius.full,
    backgroundColor: color.bg.elevated,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  reactionOption: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionChosen: {
    backgroundColor: color.line.strong,
  },
  reactions: {
    marginTop: -space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: color.bg.elevated,
    borderWidth: hairline,
    borderColor: color.bg.base,
  },
  meta: {
    marginTop: space.xs,
    marginHorizontal: space.xs,
  },
  composer: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  // One rounded field holding the buttons, like Instagram's message box
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: 48,
    borderRadius: radius.full,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    paddingHorizontal: space.xs,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 46,
    ...typeScale.body,
    color: color.text.primary,
    paddingHorizontal: space.sm,
    paddingTop: space.md,
    paddingBottom: space.md,
    outlineWidth: 0,
  },
  inputTyping: {
    paddingLeft: space.md,
  },
  sendText: {
    height: 46,
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
}));
