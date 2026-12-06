import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';
import type { LookingFor, PlusOneBoard, PlusOneRequest } from '@/types/plusone';

export const plusOneKeys = {
  all: ['plusone'] as const,
  board: ['plusone', 'board'] as const,
  one: (id: string) => ['plusone', id] as const,
};

/** Board of open requests that fit you, plus your own. Polls while something is in motion. */
export const usePlusOneBoard = () =>
  useQuery({
    queryKey: plusOneKeys.board,
    queryFn: () => rpc<PlusOneBoard>('plusone_board'),
    refetchInterval: (q) =>
      q.state.data?.mine.some((r) => r.status === 'open') || q.state.data?.open.some((r) => r.my_status === 'volunteered') ? 3000 : false,
  });

export const usePlusOne = (id: string) =>
  useQuery({
    queryKey: plusOneKeys.one(id),
    queryFn: () => rpc<PlusOneRequest>('plusone_detail', { id }),
    refetchInterval: (q) => {
      const r = q.state.data;
      return r && r.status === 'open' && (r.is_mine || r.my_status === 'volunteered') ? 2500 : false;
    },
  });

function useInvalidate() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: plusOneKeys.all });
    qc.invalidateQueries({ queryKey: ['explore'] });
    qc.invalidateQueries({ queryKey: ['circle'] });
  };
}

export function useCreatePlusOne() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { venue_id: string; starts_at: string; note: string; looking_for: LookingFor }) => rpc<PlusOneRequest>('plusone_create', input),
    onSuccess: invalidate,
  });
}

export function useVolunteer() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => rpc<'volunteered'>('plusone_volunteer', { id }), onSuccess: invalidate });
}

export function useWithdraw() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => rpc<boolean>('plusone_withdraw', { id }), onSuccess: invalidate });
}

export function usePick() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { id: string; user_id: string }) => rpc<PlusOneRequest>('plusone_pick', input),
    onSuccess: invalidate,
  });
}

export function useCancelPlusOne() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => rpc<boolean>('plusone_cancel', { id }), onSuccess: invalidate });
}

export const LOOKING_FOR_LABEL: Record<LookingFor, string> = { women: 'a woman', men: 'a man', anyone: 'anyone' };
