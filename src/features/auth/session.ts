import type { Session } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { clearQueryCache } from '@/lib/queryClient';
import { unregisterPushToken } from '@/features/notifications/usePushNotifications';
import type { OwnProfile } from '@/types/models';

interface SessionState {
  session: Session | null;
  ready: boolean;
  /**
   * A password-reset code was just accepted: the person is signed in but must choose a new
   * password before going anywhere (the auth screens don't bounce them into the app meanwhile).
   */
  recovering: boolean;
}

export const useSession = create<SessionState>(() => ({ session: null, ready: false, recovering: false }));

export const useUserId = () => useSession((s) => s.session?.user.id ?? null);

/** Call once at app start. Keeps the session store in sync with Supabase auth. */
export function startAuthListener(): () => void {
  supabase.auth.getSession().then(({ data }) => {
    useSession.setState({ session: data.session, ready: true });
  });
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    useSession.setState({ session, ready: true });
    if (!session) clearQueryCache().catch(() => undefined);
  });
  return () => data.subscription.unsubscribe();
}

const PROFILE_COLUMNS =
  'id, first_name, full_name, dob, gender, interested_in, city, bio, ghost_mode, show_at_venues, username, instagram_handle, onboarding_completed, plan';

export const profileKey = ['me'] as const;

export function useOwnProfile() {
  const userId = useUserId();
  return useQuery({
    queryKey: profileKey,
    enabled: !!userId,
    queryFn: async (): Promise<OwnProfile> => {
      const { data, error } = await supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', userId as string)
        .single();
      if (error) throw error;
      return data as OwnProfile;
    },
  });
}

export async function signOut() {
  await unregisterPushToken().catch(() => undefined);
  await supabase.auth.signOut();
}
