import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc, invoke } from '@/lib/rpc';
import { uploadFile } from '@/lib/media';
import { useUserId } from '@/features/auth/session';
import { userViewKey } from '@/features/profile/api';
import type { CheckInPlace, CheckInResult, Highlight } from '@/types/explore';

/** Places around you that you can check in to, closest first. */
export const useCheckInPlaces = () =>
  useQuery({ queryKey: ['badges', 'checkin-places'], queryFn: () => rpc<CheckInPlace[]>('checkin_places') });

/** Highlights build themselves from verified check-in photos — nobody curates them. */
export const useHighlights = (userId: string) =>
  useQuery({ queryKey: ['highlights', userId], queryFn: () => rpc<Highlight[]>('highlights', { user_id: userId }) });

export interface CheckInInput {
  place: CheckInPlace;
  distanceM: number;
  accuracyM: number | null;
  isMocked: boolean;
  coords: { lat: number; lng: number } | null;
  venueCode: string;
  photoUri: string;
  capturedAt: string;
}

/**
 * Three signals, checked again on the server: inside the venue (its radius, allowing for GPS error),
 * the venue's rotating code (printed at the bar / entrance), and a live in-app photo.
 * Radius + photo without a code goes to review; the code makes it instant.
 */
export function useCheckIn() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (i: CheckInInput) => {
      if (!userId) throw new Error('not_authenticated');
      const proofPath = await uploadFile({ bucket: 'badge-proofs', folder: userId, uri: i.photoUri, contentType: 'image/jpeg' });
      return invoke<CheckInResult>('claim-badge', {
        venue_id: i.place.venue_id,
        distance_m: i.distanceM,
        accuracy_m: i.accuracyM,
        is_mocked: i.isMocked,
        lat: i.coords?.lat ?? null,
        lng: i.coords?.lng ?? null,
        venue_code: i.venueCode.trim().toUpperCase(),
        proof_path: proofPath,
        captured_at: i.capturedAt,
      });
    },
    onSuccess: () => {
      if (userId) qc.invalidateQueries({ queryKey: userViewKey(userId) });
      qc.invalidateQueries({ queryKey: ['badges'] });
      qc.invalidateQueries({ queryKey: ['highlights'] });
      qc.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export const REJECTION_COPY: Record<string, string> = {
  too_far: 'You need to be inside the venue to check in. Head in, or to the entrance or bar, and try again.',
  weak_gps: 'Your GPS signal is too weak right now. Step near a window or the entrance for a few seconds and try again.',
  mocked_location: 'Your phone is reporting a simulated location. Turn off any location-spoofing apps and try again.',
  duplicate_photo: 'That photo has been used before. Take a new one while you’re there.',
  invalid_claim: 'That check-in didn’t go through. Try again.',
};
