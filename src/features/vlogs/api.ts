import { useCallback, useEffect, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { uploadFile } from '@/lib/media';
import { useOwnProfile, useUserId } from '@/features/auth/session';
import type { LiveChatMessage, LiveStream, Vlog, VlogCategory, VlogComment } from '@/types/vlogs';

export const VLOG_CATEGORIES: ('All' | VlogCategory)[] = ['All', 'Nightlife', 'Concerts', 'Food', 'Travel', 'House parties', 'Sports'];

export const vlogKeys = {
  all: ['vlogs'] as const,
  feed: (c: string) => ['vlogs', 'feed', c] as const,
  user: (id: string) => ['vlogs', 'user', id] as const,
  one: (id: string) => ['vlogs', 'one', id] as const,
  comments: (id: string) => ['vlogs', 'comments', id] as const,
  live: ['vlogs', 'live'] as const,
  liveOne: (id: string) => ['vlogs', 'live', id] as const,
};

/** Vlog files sit in the public `vlogs` bucket; the server returns paths. */
const publicUrl = (path: string) => (!path || path.startsWith('http') ? path : supabase.storage.from('vlogs').getPublicUrl(path).data.publicUrl);
const withUrls = (v: Vlog): Vlog => ({
  ...v,
  video: publicUrl(v.video),
  thumbnail: publicUrl(v.thumbnail),
  montage: v.montage?.map((c) => ({ ...c, uri: publicUrl(c.uri), poster: c.poster ? publicUrl(c.poster) : null })) ?? null,
});

export const useVlogFeed = (category: string = 'All') =>
  useQuery({
    queryKey: vlogKeys.feed(category),
    queryFn: async () => (await rpc<Vlog[]>('vlog_feed', { category })).map(withUrls),
    placeholderData: keepPreviousData,
  });

export const useUserVlogs = (userId: string) =>
  useQuery({ queryKey: vlogKeys.user(userId), queryFn: async () => (await rpc<Vlog[]>('user_vlogs', { user_id: userId })).map(withUrls) });

export const useVlog = (id: string) =>
  useQuery({ queryKey: vlogKeys.one(id), queryFn: async () => withUrls(await rpc<Vlog>('vlog_detail', { id })), retry: false });

export const useLiveStreams = () =>
  useQuery({ queryKey: vlogKeys.live, queryFn: () => rpc<LiveStream[]>('live_streams'), refetchInterval: 30_000 });

export const useLive = (id: string) =>
  useQuery({ queryKey: vlogKeys.liveOne(id), queryFn: () => rpc<LiveStream>('live_detail', { id }) });

export const useVlogComments = (id: string, enabled: boolean) =>
  useQuery({ queryKey: vlogKeys.comments(id), enabled, queryFn: () => rpc<VlogComment[]>('vlog_comments', { id }) });

/** Vlogs tagged with a venue or event (vlogs promote the places they're filmed at). */
export function useTaggedVlogs(kind: 'venue' | 'event', id: string) {
  const feed = useVlogFeed('All');
  return (feed.data ?? []).filter((v) => v.tagged?.kind === kind && v.tagged.id === id);
}

export function useToggleVlogLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vlog: Vlog) => rpc<boolean>('toggle_vlog_like', { id: vlog.id }),
    onMutate: (vlog) => {
      const flip = (v: Vlog) => (v.id === vlog.id ? { ...v, liked: !v.liked, likes: v.likes + (v.liked ? -1 : 1) } : v);
      qc.setQueriesData<Vlog[]>({ queryKey: ['vlogs', 'feed'] }, (list) => list?.map(flip));
      qc.setQueryData<Vlog>(vlogKeys.one(vlog.id), (v) => (v ? flip(v) : v));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: vlogKeys.all }),
  });
}

export function useAddVlogComment(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => rpc<VlogComment>('add_vlog_comment', { id, body }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: vlogKeys.comments(id) });
      qc.invalidateQueries({ queryKey: vlogKeys.one(id) });
    },
  });
}

export interface NewVlog {
  title: string;
  description: string;
  category: VlogCategory;
  videoUri: string;
  videoMime: string;
  thumbnailUri: string | null;
  durationS: number;
  tagged: Vlog['tagged'];
}

export function useCreateVlog() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (v: NewVlog) => {
      if (!userId) throw new Error('not_authenticated');
      const folder = userId;
      const video = await uploadFile({ bucket: 'vlogs', folder, uri: v.videoUri, contentType: v.videoMime });
      const thumb = v.thumbnailUri ? await uploadFile({ bucket: 'vlogs', folder, uri: v.thumbnailUri, contentType: 'image/jpeg' }) : null;
      return rpc<string>('create_vlog', {
        title: v.title,
        description: v.description,
        category: v.category,
        video_path: video,
        thumbnail_path: thumb,
        duration_s: v.durationS,
        tagged: v.tagged,
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: vlogKeys.all }),
  });
}

export const duration = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const LIVE_CHAT_KEEP = 60;

/** Live chat rides a Realtime broadcast channel per stream (`live:{id}`); nothing is persisted. */
export function useLiveChat(liveId: string | null) {
  const me = useOwnProfile();
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    setMessages([]);
    if (!liveId) return;
    const channel = supabase
      .channel(`live:${liveId}`)
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        const m = payload as LiveChatMessage;
        setMessages((prev) => [...prev, m].slice(-LIVE_CHAT_KEEP));
      })
      .subscribe();
    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [liveId]);

  const send = useCallback(
    (body: string) => {
      const text = body.trim();
      if (!text) return;
      const message: LiveChatMessage = {
        id: `mine-${Date.now()}`,
        name: me.data?.username ?? me.data?.first_name ?? 'you',
        body: text,
      };
      setMessages((prev) => [...prev, { ...message, mine: true }].slice(-LIVE_CHAT_KEEP));
      channelRef.current?.send({ type: 'broadcast', event: 'chat', payload: message });
    },
    [me.data?.username, me.data?.first_name],
  );

  return { messages, send };
}
