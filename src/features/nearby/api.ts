import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import type { CurrentVenue, NearbyPerson, VenuePerson } from '@/types/models';

export const RADIUS_OPTIONS = [1000, 3000, 5000, 10000, 25000] as const;

export const useRadius = create<{ radius: number; setRadius: (r: number) => void }>((set) => ({
  radius: 5000,
  setRadius: (radius) => set({ radius }),
}));

export function formatRadius(m: number) {
  return `${m / 1000} km`;
}

export function useNearby(enabled: boolean) {
  const radius = useRadius((s) => s.radius);
  return useQuery({
    queryKey: ['nearby', radius],
    enabled,
    // Changing the radius keeps the current list up until the new one lands (no collapse to skeletons)
    placeholderData: (prev) => prev,
    // Not realtime (cheaper): pull-to-refresh plus every 60 s while on screen (§7.5)
    refetchInterval: 60_000,
    queryFn: async (): Promise<NearbyPerson[]> => {
      const { data, error } = await supabase.rpc('nearby_people', { radius_m: radius });
      if (error) throw error;
      return (data ?? []) as NearbyPerson[];
    },
  });
}

/**
 * Precise fix inside a venue's outline but no 10-minute dwell yet: "Are you at X?" One tap checks you in
 * (the server re-checks your latest fix; it never takes the app's word for it).
 */
export function useVenueSuggestion(enabled = true) {
  return useQuery({
    queryKey: ['venue', 'suggestion'],
    enabled,
    refetchInterval: 60_000,
    queryFn: async (): Promise<CurrentVenue | null> => {
      const { data, error } = await supabase.rpc('venue_suggestion');
      if (error) throw error;
      return (data as CurrentVenue | null) ?? null;
    },
  });
}

export function useConfirmHere() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (venue: string) => {
      const { error } = await supabase.rpc('confirm_here', { venue });
      if (error) throw error;
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['venue'] });
      qc.invalidateQueries({ queryKey: ['scene'] });
    },
  });
}

export function useCurrentVenue(enabled = true) {
  return useQuery({
    queryKey: ['venue', 'current'],
    enabled,
    refetchInterval: 60_000,
    queryFn: async (): Promise<CurrentVenue | null> => {
      const { data, error } = await supabase.rpc('current_venue');
      if (error) throw error;
      const rows = (data ?? []) as CurrentVenue[];
      return rows[0] ?? null;
    },
  });
}

export function useVenuePeople(venueId: string) {
  return useQuery({
    queryKey: ['venue', venueId, 'people'],
    refetchInterval: 30_000,
    queryFn: async (): Promise<VenuePerson[]> => {
      const { data, error } = await supabase.rpc('venue_people', { target_venue: venueId });
      if (error) throw error;
      return (data ?? []) as VenuePerson[];
    },
  });
}
