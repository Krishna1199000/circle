import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import type { UserView } from '@/types/models';

export const userViewKey = (id: string) => ['user', id] as const;

/** Every other-user read goes through get_user_view — the one serializer (claude.md §13). */
export function useUserView(id: string) {
  return useQuery({
    queryKey: userViewKey(id),
    queryFn: async (): Promise<UserView> => {
      const { data, error } = await supabase.rpc('get_user_view', { target: id });
      if (error) throw error;
      return data as UserView;
    },
  });
}

function useInvalidateSocial() {
  const qc = useQueryClient();
  return (userId?: string) => {
    if (userId) qc.invalidateQueries({ queryKey: userViewKey(userId) });
    qc.invalidateQueries({ queryKey: ['nearby'] });
    qc.invalidateQueries({ queryKey: ['venue'] });
    qc.invalidateQueries({ queryKey: ['circle'] });
    qc.invalidateQueries({ queryKey: ['scene'] });
  };
}

export function useSendRequest() {
  const invalidate = useInvalidateSocial();
  return useMutation({
    mutationFn: async ({ userId, note }: { userId: string; note?: string }) => {
      const { data, error } = await supabase.rpc('send_request', {
        target_user: userId,
        request_note: note ?? null,
      });
      if (error) throw error;
      return data as 'sent' | 'connected';
    },
    onSuccess: (_d, v) => invalidate(v.userId),
  });
}

export function useRespondRequest() {
  const invalidate = useInvalidateSocial();
  return useMutation({
    mutationFn: async ({ requestId, accept }: { requestId: string; accept: boolean; userId?: string }) => {
      const { data, error } = await supabase.rpc('respond_request', { request_id: requestId, accept });
      if (error) throw error;
      return data as string | null; // conversation id when accepted
    },
    onSuccess: (_d, v) => invalidate(v.userId),
  });
}

export function useBlockUser() {
  const invalidate = useInvalidateSocial();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('block_user', { other: userId });
      if (error) throw error;
    },
    onSuccess: (_d, userId) => invalidate(userId),
  });
}

export function useRemoveFromCircle() {
  const invalidate = useInvalidateSocial();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('remove_from_circle', { other: userId });
      if (error) throw error;
    },
    onSuccess: (_d, userId) => invalidate(userId),
  });
}

export function useReportUser() {
  return useMutation({
    mutationFn: async ({ userId, reason }: { userId: string; reason: string }) => {
      const { error } = await supabase.rpc('report_user', { target: userId, reason });
      if (error) throw error;
    },
  });
}

export async function conversationWith(userId: string): Promise<string | null> {
  const { data, error } = await supabase.rpc('conversation_with', { other: userId });
  if (error) throw error;
  return (data as string | null) ?? null;
}
