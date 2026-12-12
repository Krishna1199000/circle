import { useCallback, useEffect, useRef, useState } from 'react';
import { InfiniteData, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { supabase } from '@/lib/supabase';
import { rpc } from '@/lib/rpc';
import { uploadFile } from '@/lib/media';
import { useUserId } from '@/features/auth/session';
import { circleKeys } from '@/features/circle/api';
import type { Message, Reaction } from '@/types/models';

const PAGE = 40;
const COLUMNS = 'id, conversation_id, sender_id, type, body, media_path, created_at, read_at, edited_at, deleted_at, message_reactions(user_id, emoji)';
export const messagesKey = (conversationId: string) => ['chat', conversationId, 'messages'] as const;

type Pages = InfiniteData<Message[], string | null>;

/** Pages are newest-first; the screen reverses them for display. */
export function useMessages(conversationId: string) {
  return useInfiniteQuery({
    queryKey: messagesKey(conversationId),
    initialPageParam: null as string | null,
    getNextPageParam: (last: Message[]) => (last.length === PAGE ? last[last.length - 1].created_at : null),
    queryFn: async ({ pageParam }): Promise<Message[]> => {
      let q = supabase
        .from('messages')
        .select(COLUMNS)
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(PAGE);
      if (pageParam) q = q.lt('created_at', pageParam);
      const { data, error } = await q;
      if (error) throw error;
      return data as Message[];
    },
  });
}

/**
 * Adds or updates one message. Only the message that changed gets a new object, so the list
 * re-draws just that bubble.
 */
function upsertMessage(pages: Pages | undefined, message: Message): Pages | undefined {
  if (!pages) return pages;
  let found = false;
  const next = pages.pages.map((page) => {
    const i = page.findIndex((m) => m.id === message.id);
    if (i < 0) return page;
    found = true;
    const prev = page[i];
    const copy = page.slice();
    // Realtime rows arrive without the joined reactions, and without our local status: keep what we had
    copy[i] = {
      ...prev,
      ...message,
      message_reactions: message.message_reactions ?? prev.message_reactions,
      status: 'status' in message ? message.status : undefined,
    };
    return copy;
  });
  if (!found) next[0] = [message, ...(next[0] ?? [])];
  return { ...pages, pages: next };
}

/** Plain text, or a share payload ("meme:<id>", "tot:<id>", "wave") rendered as a card */
export type OutgoingMessage = string | { body: string; type: 'text' | 'share'; retryId?: string };

/**
 * Sends straight away on screen. The message's id is made here, so the copy that comes back
 * over Realtime and the server's reply both land on the same bubble (never a duplicate). If it
 * fails, the bubble stays with "Not delivered" and a tap sends it again.
 */
export function useSendMessage(conversationId: string) {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: OutgoingMessage }) => {
      const { body, type } = typeof input === 'string' ? { body: input, type: 'text' as const } : input;
      const { data, error } = await supabase
        .from('messages')
        .insert({ id, conversation_id: conversationId, sender_id: userId, type, body })
        .select(COLUMNS)
        .single();
      // Already there (a retry after the first try actually landed): that's a success
      if (error?.code === '23505') return null;
      if (error) throw error;
      return data as Message;
    },
    onMutate: ({ id, input }) => {
      const { body, type } = typeof input === 'string' ? { body: input, type: 'text' as const } : input;
      const temp: Message = {
        id,
        conversation_id: conversationId,
        sender_id: userId ?? '',
        type,
        body,
        media_path: null,
        created_at: new Date().toISOString(),
        read_at: null,
        status: 'sending',
      };
      qc.setQueryData<Pages>(messagesKey(conversationId), (pages) => upsertMessage(pages, temp));
    },
    onSuccess: (message, { id }) => {
      qc.setQueryData<Pages>(messagesKey(conversationId), (pages) =>
        message ? upsertMessage(pages, { ...message, status: undefined }) : patchPages(pages, id, { status: undefined }),
      );
      qc.invalidateQueries({ queryKey: circleKeys.conversations });
    },
    onError: (_e, { id }) => {
      qc.setQueryData<Pages>(messagesKey(conversationId), (pages) => patchPages(pages, id, { status: 'failed' }));
    },
  });
}

/** Wraps useSendMessage so callers just pass the text (or share payload). */
export function useSend(conversationId: string) {
  const send = useSendMessage(conversationId);
  return {
    ...send,
    send: (input: OutgoingMessage, opts?: { onError?: (e: unknown) => void }) => {
      const id = (typeof input !== 'string' && input.retryId) || Crypto.randomUUID();
      send.mutate({ id, input }, { onError: opts?.onError });
    },
  };
}

function patchPages(pages: Pages | undefined, id: string, patch: Partial<Message>): Pages | undefined {
  if (!pages) return pages;
  return {
    ...pages,
    pages: pages.pages.map((p) => {
      const i = p.findIndex((m) => m.id === id);
      if (i < 0) return p;
      const copy = p.slice();
      copy[i] = { ...p[i], ...patch };
      return copy;
    }),
  };
}

export async function markRead(conversationId: string) {
  await supabase.rpc('mark_read', { conversation: conversationId });
}

/**
 * Live messages, read receipts and typing for one conversation.
 * Typing uses a Realtime broadcast (ephemeral, never stored).
 */
export function useChatRealtime(conversationId: string) {
  const qc = useQueryClient();
  const userId = useUserId();
  const [otherTyping, setOtherTyping] = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSent = useRef(0);

  useEffect(() => {
    const channel = supabase
      .channel(`chat:${conversationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (payload) => {
          const message = payload.new as Message;
          if (!message?.id) return;
          qc.setQueryData<Pages>(messagesKey(conversationId), (pages) => upsertMessage(pages, { ...message, status: undefined }));
          if (payload.eventType === 'INSERT' && message.sender_id !== userId) {
            setOtherTyping(false);
            markRead(conversationId).then(() => qc.invalidateQueries({ queryKey: circleKeys.conversations }));
          }
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
        // Re-read just that message's reactions instead of reloading the whole chat
        const messageId =
          (payload.new as { message_id?: string } | null)?.message_id ?? (payload.old as { message_id?: string } | null)?.message_id;
        if (!messageId) {
          qc.invalidateQueries({ queryKey: messagesKey(conversationId) });
          return;
        }
        const pages = qc.getQueryData<Pages>(messagesKey(conversationId));
        if (!pages?.pages.some((p) => p.some((m) => m.id === messageId))) return;
        supabase
          .from('message_reactions')
          .select('user_id, emoji')
          .eq('message_id', messageId)
          .then(({ data }) => {
            if (data) qc.setQueryData<Pages>(messagesKey(conversationId), (pg) => patchPages(pg, messageId, { message_reactions: data as Message['message_reactions'] }));
          });
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if ((payload as { userId?: string }).userId === userId) return;
        setOtherTyping(true);
        if (typingTimer.current) clearTimeout(typingTimer.current);
        typingTimer.current = setTimeout(() => setOtherTyping(false), 3500);
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [conversationId, userId, qc]);

  const notifyTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTypingSent.current < 2000) return;
    lastTypingSent.current = now;
    channelRef.current?.send({ type: 'broadcast', event: 'typing', payload: { userId } });
  }, [userId]);

  return { otherTyping, notifyTyping };
}

/** Photo messages: stored at chat-media/<sender>/<conversation>/<file>, readable by both members only. */
export function useSendImage(conversationId: string) {
  const qc = useQueryClient();
  const userId = useUserId();
  const mutation = useMutation({
    mutationFn: async ({ id, uri, mimeType }: { id: string; uri: string; mimeType: string }) => {
      if (!userId) throw new Error('not_authenticated');
      const path = await uploadFile({
        bucket: 'chat-media',
        folder: `${userId}/${conversationId}`,
        uri,
        contentType: mimeType,
      });
      const { data, error } = await supabase
        .from('messages')
        .insert({ id, conversation_id: conversationId, sender_id: userId, type: 'image', media_path: path })
        .select(COLUMNS)
        .single();
      if (error) {
        await supabase.storage.from('chat-media').remove([path]);
        throw error;
      }
      return data as Message;
    },
    // The photo shows in the chat at once, from the phone, while it uploads
    onMutate: ({ id, uri }) => {
      const temp: Message = {
        id,
        conversation_id: conversationId,
        sender_id: userId ?? '',
        type: 'image',
        body: null,
        media_path: null,
        local_uri: uri,
        created_at: new Date().toISOString(),
        read_at: null,
        status: 'sending',
      };
      qc.setQueryData<Pages>(messagesKey(conversationId), (pages) => upsertMessage(pages, temp));
    },
    onSuccess: (message) => {
      qc.setQueryData<Pages>(messagesKey(conversationId), (pages) => upsertMessage(pages, { ...message, status: undefined }));
      qc.invalidateQueries({ queryKey: circleKeys.conversations });
    },
    onError: (_e, { id }) => {
      qc.setQueryData<Pages>(messagesKey(conversationId), (pages) => patchPages(pages, id, { status: 'failed' }));
    },
  });
  return {
    ...mutation,
    send: (file: { uri: string; mimeType: string; retryId?: string }, opts?: { onError?: (e: unknown) => void }) =>
      mutation.mutate({ id: file.retryId ?? Crypto.randomUUID(), uri: file.uri, mimeType: file.mimeType }, { onError: opts?.onError }),
  };
}

/** One reaction per person per message; choosing the same one again removes it. */
export function useReact(conversationId: string) {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async ({ message, emoji }: { message: Message; emoji: Reaction }) => {
      const mine = message.message_reactions?.find((r) => r.user_id === userId);
      if (mine?.emoji === emoji) {
        const { error } = await supabase
          .from('message_reactions')
          .delete()
          .eq('message_id', message.id)
          .eq('user_id', userId as string);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('message_reactions')
          .upsert({ message_id: message.id, user_id: userId, emoji }, { onConflict: 'message_id,user_id' });
        if (error) throw error;
      }
    },
    onMutate: ({ message, emoji }) => {
      const others = (message.message_reactions ?? []).filter((r) => r.user_id !== userId);
      const mine = message.message_reactions?.find((r) => r.user_id === userId);
      const reactions = mine?.emoji === emoji ? others : [...others, { user_id: userId ?? '', emoji }];
      qc.setQueryData<Pages>(messagesKey(conversationId), (pages) =>
        upsertMessage(pages, { ...message, message_reactions: reactions }),
      );
    },
    onError: () => qc.invalidateQueries({ queryKey: messagesKey(conversationId) }),
  });
}

/** Your own text messages can be edited for this long after sending */
export const EDIT_WINDOW_MS = 15 * 60_000;
export const canEdit = (m: Message, me: string | null | undefined) =>
  m.sender_id === me && m.type === 'text' && Date.now() - Date.parse(m.created_at) < EDIT_WINDOW_MS;

function patchMessage(qc: ReturnType<typeof useQueryClient>, conversationId: string, id: string, patch: Partial<Message>) {
  qc.setQueryData<Pages>(messagesKey(conversationId), (pages) => patchPages(pages, id, patch));
}

export function useEditMessage(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => rpc<null>('edit_message', { message: id, new_body: body }),
    onMutate: ({ id, body }) => patchMessage(qc, conversationId, id, { body: body.trim(), edited_at: new Date().toISOString() }),
    onError: () => qc.invalidateQueries({ queryKey: messagesKey(conversationId) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: circleKeys.conversations }),
  });
}

/** Deletes for everyone: the bubble becomes "message deleted" on both phones, and a photo's file is removed. */
export function useDeleteMessage(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const path = await rpc<string | null>('delete_message', { message: id });
      if (path) await supabase.storage.from('chat-media').remove([path]);
    },
    onMutate: (id) =>
      patchMessage(qc, conversationId, id, { type: 'deleted', body: null, media_path: null, deleted_at: new Date().toISOString(), message_reactions: [] }),
    onError: () => qc.invalidateQueries({ queryKey: messagesKey(conversationId) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: circleKeys.conversations }),
  });
}
