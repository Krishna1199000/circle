import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { toast } from '@/ui';
import { friendlyError } from '@/lib/errors';
import type { ActivitySummary, LoginSession, UserSettings } from '@/types/settings';

export const settingsKey = ['settings', 'prefs'] as const;

export const useSettings = () => useQuery({ queryKey: settingsKey, queryFn: () => rpc<UserSettings>('get_settings') });

/** Saves a change optimistically, so switches move the instant you tap them. */
export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<UserSettings>) => rpc<UserSettings>('update_settings', { patch }),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: settingsKey });
      const previous = qc.getQueryData<UserSettings>(settingsKey);
      if (previous) {
        qc.setQueryData<UserSettings>(settingsKey, {
          ...previous,
          ...patch,
          notify: { ...previous.notify, ...(patch.notify ?? {}) },
        });
      }
      return { previous };
    },
    onError: (e, _p, ctx) => {
      if (ctx?.previous) qc.setQueryData(settingsKey, ctx.previous);
      toast(friendlyError(e), 'danger');
    },
    onSettled: () => qc.invalidateQueries({ queryKey: settingsKey }),
  });
}

export const useLoginSessions = () =>
  useQuery({ queryKey: ['settings', 'sessions'], queryFn: () => rpc<LoginSession[]>('login_sessions') });

export const useActivity = () => useQuery({ queryKey: ['settings', 'activity'], queryFn: () => rpc<ActivitySummary>('activity_summary') });

/** Adds or changes a password (sign-in also works with an email code). */
export function useSetPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (password: string) => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      return rpc<UserSettings>('update_settings', { patch: { has_password: true } }).then(() => true);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: settingsKey }),
  });
}

export async function signOutOtherSessions() {
  await supabase.auth.signOut({ scope: 'others' });
}

export const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'mr', name: 'Marathi', native: 'मराठी' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
];
