import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { toast } from '@/ui';
import { useUserId } from '@/features/auth/session';
import type { CirclePerson, ConversationSummary, IncomingRequest } from '@/types/models';

export const circleKeys = {
  requests: ['circle', 'requests'] as const,
  conversations: ['circle', 'conversations'] as const,
  people: ['circle', 'people'] as const,
};

export function useIncomingRequests() {
  return useQuery({
    queryKey: circleKeys.requests,
    queryFn: async (): Promise<IncomingRequest[]> => {
      const { data, error } = await supabase.rpc('incoming_requests');
      if (error) throw error;
      return (data ?? []) as IncomingRequest[];
    },
  });
}

export function useConversations() {
  return useQuery({
    queryKey: circleKeys.conversations,
    queryFn: async (): Promise<ConversationSummary[]> => {
      const { data, error } = await supabase.rpc('my_conversations');
      if (error) throw error;
      return (data ?? []) as ConversationSummary[];
    },
  });
}

export function useCirclePeople() {
  return useQuery({
    queryKey: circleKeys.people,
    queryFn: async (): Promise<CirclePerson[]> => {
      const { data, error } = await supabase.rpc('circle_people');
      if (error) throw error;
      return (data ?? []) as CirclePerson[];
    },
  });
}

/**
 * App-wide realtime: new requests and new messages (claude.md §13 socket events, via Supabase Realtime).
 * RLS applies, so each user only receives rows they're allowed to read.
 */
export function useRealtimeInbox() {
  const qc = useQueryClient();
  const userId = useUserId();

  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`inbox:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'requests', filter: `to_user=eq.${userId}` },
        () => {
          qc.invalidateQueries({ queryKey: circleKeys.requests });
          qc.invalidateQueries({ queryKey: ['scene'] });
          // The banner comes from the matching notification row (useLiveNotifications)
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'snap_recipients', filter: `recipient_id=eq.${userId}` },
        () => {
          qc.invalidateQueries({ queryKey: ['snaps', 'inbox'] });
          toast('New snap');
        },
      )
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'connections' }, () => {
        qc.invalidateQueries({ queryKey: ['scene'] });
        qc.invalidateQueries({ queryKey: ['circle'] });
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
        qc.invalidateQueries({ queryKey: circleKeys.conversations });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);
}
