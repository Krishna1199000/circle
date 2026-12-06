import { useEffect, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { create } from 'zustand';
import { rpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { haptics } from '@/lib/haptics';
import { useUserId } from '@/features/auth/session';
import type { ConversationSummary, Message } from '@/types/models';

export interface BadgeCounts {
  alerts: number;
  messages: number;
  requests: number;
}

export const badgeKey = ['badge-counts'] as const;

/** Unread alerts (bell), unread messages and pending requests (tab badges). Kept fresh by Realtime. */
export const useBadgeCounts = () =>
  useQuery({
    queryKey: badgeKey,
    queryFn: () => rpc<BadgeCounts>('badge_counts'),
    refetchInterval: 60_000,
    staleTime: 10_000,
  });

// ── In-app banner (the foreground version of a push notification) ──

export interface Banner {
  id: string;
  title: string;
  body: string;
  image: string | null;
  href: string | null;
}

interface BannerState {
  current: Banner | null;
  queue: Banner[];
  show: (b: Banner) => void;
  next: () => void;
}

export const useBanner = create<BannerState>((set) => ({
  current: null,
  queue: [],
  show: (b) =>
    set((s) => {
      if (s.current?.id === b.id || s.queue.some((q) => q.id === b.id)) return s;
      return s.current ? { queue: [...s.queue, b].slice(-3) } : { current: b };
    }),
  next: () => set((s) => ({ current: s.queue[0] ?? null, queue: s.queue.slice(1) })),
}));

export const showBanner = (b: Banner) => useBanner.getState().show(b);

/**
 * App-wide live notifications: every new row in your notifications (requests, accepts, invites,
 * game challenges, comments…) becomes a banner, and the counts and lists refresh. Messages get a
 * banner too, unless you're already in that chat. Runs for the whole signed-in session.
 */
export function useLiveNotifications() {
  const qc = useQueryClient();
  const userId = useUserId();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'app_notifications', filter: `user_id=eq.${userId}` }, (payload) => {
        const n = payload.new as { id: string; title: string; body: string; image: string | null; href: string; kind: string };
        qc.invalidateQueries({ queryKey: badgeKey });
        qc.invalidateQueries({ queryKey: ['explore', 'alerts'] });
        if (n.kind === 'request' || n.kind === 'accept') {
          qc.invalidateQueries({ queryKey: ['scene'] });
          qc.invalidateQueries({ queryKey: ['circle'] });
        }
        if (n.kind === 'party') qc.invalidateQueries({ queryKey: ['invites'] });
        if (n.kind === 'accept') haptics.success();
        else haptics.light();
        showBanner({ id: n.id, title: n.title, body: n.body, image: n.image, href: n.href });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const m = payload.new as Message;
        qc.invalidateQueries({ queryKey: badgeKey });
        if (m.sender_id === userId || pathRef.current.startsWith(`/chat/${m.conversation_id}`)) return;
        const convo = qc.getQueryData<ConversationSummary[]>(['circle', 'conversations'])?.find((c) => c.conversation_id === m.conversation_id);
        haptics.light();
        showBanner({
          id: m.id,
          title: convo?.first_name ?? 'New message',
          body: m.type === 'image' ? 'Sent a photo' : m.type === 'share' ? 'Shared something' : (m.body ?? ''),
          image: null,
          href: `/chat/${m.conversation_id}`,
        });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, () => {
        // Read receipts change the unread count
        qc.invalidateQueries({ queryKey: badgeKey });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);
}
