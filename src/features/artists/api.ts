import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';
import { uploadFile } from '@/lib/media';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/features/auth/session';
import type { Booking } from '@/types/explore';
import type { Artist, ArtistBooking, ArtistEventType, ArtistInput, StageDashboard } from '@/types/artists';

export const artistKeys = {
  all: ['artists'] as const,
  list: (kind: string) => ['artists', 'list', kind] as const,
  one: (id: string) => ['artists', id] as const,
  stage: ['artists', 'stage'] as const,
};

/** Artist photos are public (they're a storefront). */
const photoUrl = (p: string) => (p.startsWith('http') ? p : supabase.storage.from('artist-media').getPublicUrl(p).data.publicUrl);
const withPhotos = (a: Artist): Artist => ({ ...a, photos: a.photos.map(photoUrl) });

export const useArtists = (kind = 'All') =>
  useQuery({
    queryKey: artistKeys.list(kind),
    queryFn: async () => (await rpc<Artist[]>('artists_list', { kind })).map(withPhotos),
    placeholderData: (prev) => prev,
  });

export const useArtist = (id: string) =>
  useQuery({ queryKey: artistKeys.one(id), queryFn: async () => withPhotos(await rpc<Artist>('artist_detail', { id })) });

export function useBookArtist() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { artist_id: string; package_id: string; date: string; event_type: ArtistEventType; place: string; guests: number; notes: string }) =>
      rpc<Booking>('artist_book', input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['explore'] });
      qc.invalidateQueries({ queryKey: artistKeys.all });
    },
  });
}

/** The artist's own dashboard; polls so new requests show up. */
export const useStage = () =>
  useQuery({
    queryKey: artistKeys.stage,
    queryFn: async () => {
      const d = await rpc<StageDashboard>('stage_dashboard');
      return d.artist ? { ...d, artist: withPhotos(d.artist) } : d;
    },
    refetchInterval: 4000,
  });

export function useSaveStage() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (input: ArtistInput) => {
      if (!userId) throw new Error('not_authenticated');
      const photos = await Promise.all(
        input.photos.map((uri) => (uri.startsWith('http') ? uri : uploadFile({ bucket: 'artist-media', folder: userId, uri, contentType: 'image/jpeg' }))),
      );
      return rpc<Artist>('stage_save', { ...input, photos });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: artistKeys.all }),
  });
}

export function useRespondBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { booking_id: string; accept: boolean }) => rpc<ArtistBooking>('stage_respond', input),
    onSuccess: () => qc.invalidateQueries({ queryKey: artistKeys.stage }),
  });
}

/** Circle's fee on bookings (shown to the person booking) */
export const STAGE_FEE = 0.05;
