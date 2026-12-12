import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { uploadFile } from '@/lib/media';
import { invoke } from '@/lib/rpc';
import { useUserId, profileKey } from '@/features/auth/session';
import type { AnswerValue, OnboardingQuestion, ProfilePhoto } from '@/types/models';

export const questionsKey = ['onboarding', 'questions'] as const;
export const answersKey = ['onboarding', 'answers'] as const;
export const photosKey = ['me', 'photos'] as const;

export function useQuestions() {
  return useQuery({
    queryKey: questionsKey,
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<OnboardingQuestion[]> => {
      const { data, error } = await supabase
        .from('onboarding_questions')
        .select('id, key, prompts, type, options, meta, position')
        .eq('active', true)
        .order('position');
      if (error) throw error;
      return data as OnboardingQuestion[];
    },
  });
}

/** Saved answers keyed by question id. */
export function useAnswers() {
  const userId = useUserId();
  return useQuery({
    queryKey: answersKey,
    enabled: !!userId,
    queryFn: async (): Promise<Record<string, AnswerValue>> => {
      const { data, error } = await supabase.from('user_answers').select('question_id, answer');
      if (error) throw error;
      const rows = data as { question_id: string; answer: AnswerValue }[];
      return Object.fromEntries(rows.map((r) => [r.question_id, r.answer]));
    },
  });
}

export function useSaveAnswer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ key, value }: { key: string; value: AnswerValue }) => {
      const { error } = await supabase.rpc('save_answer', { question_key: key, value });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: answersKey });
      qc.invalidateQueries({ queryKey: profileKey });
    },
  });
}

export function usePhotos() {
  const userId = useUserId();
  return useQuery({
    queryKey: photosKey,
    enabled: !!userId,
    queryFn: async (): Promise<ProfilePhoto[]> => {
      const { data, error } = await supabase
        .from('profile_photos')
        .select('id, storage_path, position')
        .eq('user_id', userId as string)
        .order('position');
      if (error) throw error;
      return data as ProfilePhoto[];
    },
  });
}

export function useAddPhoto() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async ({ uri, mimeType, position }: { uri: string; mimeType: string; position: number }) => {
      if (!userId) throw new Error('not_authenticated');
      const path = await uploadFile({ bucket: 'profile-photos', folder: userId, uri, contentType: mimeType });
      const { error } = await supabase
        .from('profile_photos')
        .insert({ user_id: userId, storage_path: path, position });
      if (error) {
        await supabase.storage.from('profile-photos').remove([path]);
        throw error;
      }
      // Real photos only: the server removes one that looks AI-generated. If the check itself
      // can't run (offline, server not updated yet), the photo stays.
      const check = await invoke<{ rejected: boolean }>('check-photo', { path }).catch(() => null);
      if (check?.rejected) throw new Error('ai_photo');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: photosKey }),
  });
}

export function useRemovePhoto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (photo: ProfilePhoto) => {
      const { error } = await supabase.from('profile_photos').delete().eq('id', photo.id);
      if (error) throw error;
      await supabase.storage.from('profile-photos').remove([photo.storage_path]);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: photosKey }),
  });
}

export async function completeOnboarding() {
  const { error } = await supabase.rpc('complete_onboarding');
  if (error) throw error;
}
