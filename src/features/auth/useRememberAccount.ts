import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { usePhotos } from '@/features/onboarding/api';
import { useOwnProfile, useSession } from './session';
import { keepPhoto, rememberAccount, useSavedAccounts } from './accounts';

/**
 * While signed in, keep this device's saved copy of the account fresh (name, username, profile
 * photo), so the "Who's vibing?" picker shows the right face after signing out.
 */
export function useRememberAccount(active: boolean) {
  const session = useSession((s) => s.session);
  const profile = useOwnProfile();
  const photos = usePhotos();
  const id = session?.user.id;
  const email = session?.user.email;
  const name = profile.data?.first_name ?? null;
  const username = profile.data?.username ?? null;
  const first = photos.data?.[0]?.storage_path ?? null;

  useEffect(() => {
    if (!active || !id || !email || !profile.data || photos.isPending) return;
    let cancelled = false;
    (async () => {
      await useSavedAccounts.getState().refresh();
      const saved = useSavedAccounts.getState().list.find((a) => a.id === id);
      let photo: string | undefined;
      if (first && saved?.photoKey !== first) {
        const { data } = await supabase.storage.from('profile-photos').createSignedUrl(first, 60 * 60 * 24 * 30);
        if (data?.signedUrl) photo = await keepPhoto(id, data.signedUrl);
      }
      if (cancelled) return;
      await rememberAccount({ id, email, name, username, ...(photo ? { photo, photoKey: first } : {}) });
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [active, id, email, name, username, first, profile.data, photos.isPending]);
}
