import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { rpc } from '@/lib/rpc';
import type { RequestsOverview, ScenePlace, SquadMember } from '@/types/scene';
import type { NearbyPerson } from '@/types/models';

export const sceneKeys = {
  places: (r: number) => ['scene', 'places', r] as const,
  squad: ['scene', 'squad'] as const,
  requests: ['scene', 'requests'] as const,
};

export const SCENE_RADII = [1000, 3000, 5000, 10000, 25000] as const;

export const useSceneRadius = create<{ radius: number; setRadius: (r: number) => void }>((set) => ({
  // Home shows the whole night around you: one city-wide radius, no km picker
  radius: 10000,
  setRadius: (radius) => set({ radius }),
}));

export function useScenePlaces() {
  const radius = useSceneRadius((s) => s.radius);
  return useQuery({
    queryKey: sceneKeys.places(radius),
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
    queryFn: () => rpc<ScenePlace[]>('scene_places', { radius_m: radius }),
  });
}

/** Everyone on Circle within the same radius as the scene (people get a distance band, never a position). */
export function useAroundYou() {
  const radius = useSceneRadius((s) => s.radius);
  return useQuery({
    queryKey: [...sceneKeys.places(radius), 'people'],
    refetchInterval: 60_000,
    placeholderData: (prev) => prev,
    queryFn: () => rpc<NearbyPerson[]>('nearby_people', { radius_m: radius }),
  });
}

export function useSquad() {
  return useQuery({ queryKey: sceneKeys.squad, refetchInterval: 60_000, queryFn: () => rpc<SquadMember[]>('squad_radar') });
}

export function useRequestsOverview() {
  return useQuery({ queryKey: sceneKeys.requests, queryFn: () => rpc<RequestsOverview>('requests_overview') });
}

export function useCancelRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => rpc<null>('cancel_request', { target_user: userId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['scene'] }),
  });
}

export function km(m: number | null | undefined) {
  if (m == null) return '';
  if (m < 1000) return `${(m / 1000).toFixed(1)} km`;
  return `${m < 10000 ? (m / 1000).toFixed(1) : Math.round(m / 1000)} km`;
}

export function since(min: number | null | undefined) {
  if (min == null) return '';
  if (min < 60) return `${Math.max(1, Math.round(min))}m`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

export const KIND_LABEL: Record<string, string> = {
  club: 'Club',
  bar: 'Bar',
  restaurant: 'Food',
  sports: 'Sports',
  games: 'Gaming',
  house_party: 'House party',
  cafe: 'Café',
};
