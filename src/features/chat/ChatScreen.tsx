import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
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
import { canEdit, markRead, useChatRealtime, useDeleteMessage, useEditMessage, useMessages, useReact, useSendImage, useSendMessage } from './api';
import { REACTIONS, type Message } from '@/types/models';

const GROUP_GAP_MS = 10 * 60_000;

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

export function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useUserId();
  const conversations = useConversations();
  const summary = conversations.data?.find((c) => c.conversation_id === id);
  const photo = useSignedUrl('profile-photos', summary?.photo_path);
  const messages = useMessages(id);
  const send = useSendMessage(id);
  const sendImage = useSendImage(id);
  const react = useReact(id);
  const edit = useEditMessage(id);
  const remove = useDeleteMessage(id);
  const { otherTyping, notifyTyping } = useChatRealtime(id);
  const [draft, setDraft] = useState('');
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<Message | null>(null);
  const [menuMode, setMenuMode] = useState<'actions' | 'info'>('actions');
  const [editing, setEditing] = useState<Message | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [iceOpen, setIceOpen] = useState<boolean | null>(null);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled) return;
    const asset = result.assets[0];
    sendImage.mutate(
      { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' },
      { onError: (e) => toast(friendlyError(e, "That photo didn't send."), 'danger') },
    );
  };

  useEffect(() => {
    markRead(id).then(() => qc.invalidateQueries({ queryKey: circleKeys.conversations }));
  }, [id, qc]);

  // Oldest → newest for display
  const list = useMemo(() => (messages.data?.pages.flat() ?? []).slice().reverse(), [messages.data]);
  const lastMineId = useMemo(() => [...list].reverse().find((m) => m.sender_id === me)?.id, [list, me]);

  const sendText = (body: string) => send.mutate(body, { onError: (e) => toast(friendlyError(e, "That message didn't send."), 'danger') });
  const sendShare = (payload: string) => {
    send.mutate({ body: payload, type: 'share' }, { onError: (e) => toast(friendlyError(e, "That didn't send."), 'danger') });
    setIceOpen(false);
  };
  // Icebreakers show by themselves while the chat is still quiet; the bulb toggles them any time
  const quiet = !messages.isPending && list.length < 2;
  const showIce = !!summary && (iceOpen ?? quiet);

  const submit = () => {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    if (editing) {
      const target = editing;
      setEditing(null);
      if (body === target.body) return;
      edit.mutate({ id: target.id, body }, { onError: (e) => toast(friendlyError(e, "Couldn't edit that message."), 'danger') });
      return;
    }
    send.mutate(body, { onError: (e) => toast(friendlyError(e, "That message didn't send."), 'danger') });
  };

  const closeMenu = () => {
    setMenuFor(null);
    setMenuMode('actions');
  };

  const startEdit = (m: Message) => {
    closeMenu();
    setEditing(m);
    setDraft(m.body ?? '');
  };

  const cancelEdit = () => {
    setEditing(null);
    setDraft('');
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

  const renderMessage = ({ item, index }: { item: Message; index: number }) => {
    const mine = item.sender_id === me;
    const next = list[index + 1];
    const endsGroup =
      !next || next.sender_id !== item.sender_id || Date.parse(next.created_at) - Date.parse(item.created_at) > GROUP_GAP_MS;
    const pending = item.id.startsWith('temp-');
    const reactions = item.message_reactions ?? [];

    const content =
      item.type === 'deleted' ? (
        <View style={[styles.bubble, styles.deleted]}>
          <Text variant="secondary" tone="tertiary" style={styles.italic}>
            {mine ? 'You deleted this message' : 'This message was deleted'}
          </Text>
        </View>
      ) : item.type === 'image' ? (
        <SignedImage bucket="chat-media" path={item.media_path} style={styles.photo} corner={radius.lg} accessibilityLabel="Photo, tap to open" />
      ) : item.type === 'share' && item.body ? (
        <SharedCard payload={item.body} mine={mine} onAnswer={sendText} />
      ) : (
        <View style={[styles.bubble, mine ? styles.mine : styles.theirs, pending && styles.pending]}>
          <Text variant="body" tone={mine ? 'onAccent' : 'primary'}>
            {item.body}
          </Text>
        </View>
      );

    return (
      <View style={[styles.messageRow, mine ? styles.mineRow : styles.theirsRow, endsGroup && styles.groupEnd]}>
        <Pressable
          onPress={item.type === 'image' && item.media_path ? () => setViewing(item.media_path) : undefined}
          onLongPress={() => {
            if (pending) return;
            haptics.light();
            setMenuMode('actions');
            setMenuFor(item);
          }}
          delayLongPress={300}
          accessibilityHint="Long press for reactions, edit, delete and info"
        >
          {content}
        </Pressable>

        {reactions.length > 0 ? (
          <View style={styles.reactions} accessibilityLabel={`Reactions: ${reactions.map((r) => r.emoji).join(' ')}`}>
            <Text variant="caption">
              {Array.from(new Set(reactions.map((r) => r.emoji))).join(' ')}
              {reactions.length > 1 ? `  ${reactions.length}` : ''}
            </Text>
          </View>
        ) : null}

        {endsGroup ? (
          <Text variant="caption" tone="tertiary" style={styles.meta}>
            {pending
              ? 'Sending'
              : `${item.edited_at && item.type !== 'deleted' ? 'edited · ' : ''}${
                  item.id === lastMineId && item.read_at ? `Seen ${clockTime(item.read_at)}` : clockTime(item.created_at)
                }`}
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style={color.statusBar} />
      <View style={styles.header}>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <Pressable
          style={styles.who}
          onPress={() => summary && router.push({ pathname: '/user/[id]', params: { id: summary.user_id } })}
          accessibilityRole="button"
          accessibilityLabel={summary ? `${summary.first_name}, view profile` : 'View profile'}
        >
          <Avatar size={36} uri={photo.data} initial={summary?.first_name ?? ''} />
          <View style={styles.whoText}>
            <Text numberOfLines={1} variant="bodyMedium">{summary?.first_name ?? ''}</Text>
            {otherTyping ? (
              <Text variant="caption" tone="secondary">
                typing…
              </Text>
            ) : null}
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
            data={list}
            keyExtractor={(m) => m.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.messages}
            maintainVisibleContentPosition={{ startRenderingFromBottom: true, autoscrollToBottomThreshold: 0.2 }}
            extraData={lastMineId}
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
            <IconButton name="close" onPress={cancelEdit} accessibilityLabel="Cancel editing" />
          </View>
        ) : null}

        <View style={styles.composer}>
          <IconButton
            name="sparkle"
            onPress={() => setIceOpen(!showIce)}
            accessibilityLabel={showIce ? 'Hide icebreakers' : 'Show icebreakers'}
            tint={showIce ? color.accent.text : color.text.secondary}
          />
          <IconButton
            name="image"
            onPress={pickImage}
            disabled={sendImage.isPending}
            accessibilityLabel="Send a photo"
            tint={color.text.secondary}
          />
          <TextInput
            value={draft}
            onChangeText={(v) => {
              setDraft(v);
              if (v) notifyTyping();
            }}
            placeholder="Message"
            placeholderTextColor={color.text.tertiary}
            selectionColor={color.accent.text}
            keyboardAppearance={color.blur}
            multiline
            maxLength={2000}
            style={styles.input}
            accessibilityLabel="Message"
          />
          <Pressable
            onPress={submit}
            disabled={!draft.trim()}
            accessibilityRole="button"
            accessibilityLabel={editing ? 'Save edit' : 'Send message'}
            style={[styles.send, !draft.trim() && styles.sendOff]}
          >
            <Icon name={editing ? 'check' : 'send'} size={20} color={draft.trim() ? color.accent.on : color.text.tertiary} />
          </Pressable>
        </View>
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
        <SafetySheet
          visible={safetyOpen}
          onClose={() => setSafetyOpen(false)}
          userId={summary.user_id}
          name={summary.first_name}
          connected
        />
      ) : null}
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
  emptyEmoji: {
    fontSize: 48,
    lineHeight: 58,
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
  messageRow: {
    marginBottom: space.xs,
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
    maxWidth: '80%',
    borderRadius: radius.xl,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  mine: {
    backgroundColor: color.accent.primary,
    borderBottomRightRadius: 6,
  },
  theirs: {
    backgroundColor: color.bg.raised,
    borderBottomLeftRadius: 6,
  },
  pending: {
    opacity: 0.6,
  },
  photo: {
    width: 220,
    height: 275,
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
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingHorizontal: screenPadding,
    paddingTop: space.sm,
    paddingBottom: space.sm,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    ...typeScale.body,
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
}));
