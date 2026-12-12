import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { supabase } from '@/lib/supabase';
import { uploadFile } from '@/lib/media';
import { rpc } from '@/lib/rpc';
import { liveOrigin } from '@/lib/liveApi';
import { env } from '@/lib/env';
import type {
  AdminVenue,
  ClubAdminHome,
  ClubBooking,
  ClubHome,
  LayoutDraft,
  NightDetail,
  NightDraft,
} from '@/types/clubs';
import type { MenuItem, VenueExtras } from '@/types/explore';

const keys = {
  bookable: ['clubs', 'bookable'] as const,
  home: (venue: string) => ['clubs', 'home', venue] as const,
  night: (night: string) => ['clubs', 'night', night] as const,
  pass: (booking: string) => ['clubs', 'pass', booking] as const,
  mine: ['clubs', 'mine'] as const,
  adminVenues: ['clubs', 'admin', 'venues'] as const,
  admin: (venue: string) => ['clubs', 'admin', venue] as const,
  guests: (night: string) => ['clubs', 'guests', night] as const,
};

// ── venue page ───────────────────────────────────────────────

/** The owner's menu, upcoming club nights and who's going, for a venue page. Missing pieces just don't show. */
export function useVenueExtras(venue: string | null | undefined, place: string | null | undefined) {
  return useQuery({
    queryKey: ['clubs', 'extras', venue ?? '', place ?? ''] as const,
    enabled: !!(venue || place),
    staleTime: 60_000,
    // Owners change lineups and set times on the night: keep the venue page current
    refetchInterval: 60_000,
    retry: false,
    queryFn: () => rpc<VenueExtras>('venue_extras', { venue: venue ?? null, place: place ?? null }),
  });
}

/** Owners and managers save the whole menu at once. */
export function useSaveMenu(venue: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: MenuItem[]) => rpc<MenuItem[]>('club_save_menu', { venue, items }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['clubs', 'extras'] }),
  });
}

// ── guests ───────────────────────────────────────────────────

/** Venue ids taking bookings on Circle in the next 30 days. */
export function useBookableClubs() {
  return useQuery({
    queryKey: keys.bookable,
    staleTime: 5 * 60_000,
    queryFn: () => rpc<string[]>('bookable_clubs'),
  });
}

export function useClubHome(venue: string | null | undefined) {
  return useQuery({
    queryKey: keys.home(venue ?? ''),
    enabled: !!venue,
    queryFn: () => rpc<ClubHome>('club_home', { venue }),
  });
}

/** Tonight's map moves while people book: refresh every 20 s on screen. */
export function useClubNight(night: string) {
  return useQuery({
    queryKey: keys.night(night),
    refetchInterval: 20_000,
    queryFn: () => rpc<NightDetail>('club_night', { night }),
  });
}

export function useHoldBooking(night: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { kind: 'entry' | 'table'; item: string; qty?: number; guests?: number; note?: string }) =>
      rpc<ClubBooking>('hold_club_booking', {
        night,
        kind: args.kind,
        item: args.item,
        qty: args.qty ?? 1,
        guests: args.guests ?? null,
        note: args.note ?? '',
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.night(night) }),
  });
}

export function useConfirmBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (booking: string) => rpc<ClubBooking>('confirm_club_booking', { booking }),
    onSuccess: (b) => {
      qc.setQueryData(keys.pass(b.id), b);
      qc.invalidateQueries({ queryKey: ['clubs'] });
      qc.invalidateQueries({ queryKey: ['plans'] });
    },
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (booking: string) => rpc<boolean>('cancel_club_booking', { booking }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['clubs'] });
      qc.invalidateQueries({ queryKey: ['plans'] });
    },
  });
}

export function useClubPass(booking: string) {
  return useQuery({
    queryKey: keys.pass(booking),
    // Picks up "admitted" while the guest is at the door
    refetchInterval: 15_000,
    queryFn: () => rpc<ClubBooking | null>('club_pass', { booking }),
  });
}

export function useMyClubBookings() {
  return useQuery({ queryKey: keys.mine, queryFn: () => rpc<ClubBooking[]>('my_club_bookings') });
}

// ── the rotating pass ────────────────────────────────────────
const WINDOW_S = 30;

/**
 * The QR changes every 30 seconds: circle:pass:<booking>:<first 10 hex of sha256(secret:window)>.
 * The door accepts the current window and the one either side, so a screenshot dies within a minute.
 */
export function usePassCode(booking: string, secret: string | null | undefined) {
  const [state, setState] = useState<{ payload: string | null; secondsLeft: number }>({ payload: null, secondsLeft: WINDOW_S });

  useEffect(() => {
    if (!secret) return;
    let alive = true;
    let lastSlot = -1;
    const tick = async () => {
      const now = Date.now() / 1000;
      const slot = Math.floor(now / WINDOW_S);
      const secondsLeft = Math.ceil((slot + 1) * WINDOW_S - now);
      if (slot !== lastSlot) {
        lastSlot = slot;
        const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${secret}:${slot}`);
        if (alive) setState({ payload: `circle:pass:${booking}:${hash.slice(0, 10)}`, secondsLeft });
      } else if (alive) {
        setState((s) => ({ ...s, secondsLeft }));
      }
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [booking, secret]);

  return state;
}

// ── club staff ───────────────────────────────────────────────

export function useClubAdminVenues(enabled = true) {
  return useQuery({ queryKey: keys.adminVenues, enabled, queryFn: () => rpc<AdminVenue[]>('club_admin_venues') });
}

export function useClubAdmin(venue: string) {
  return useQuery({ queryKey: keys.admin(venue), queryFn: () => rpc<ClubAdminHome>('club_admin_home', { venue }) });
}

export function useSaveLayout(venue: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: LayoutDraft) => rpc<ClubAdminHome>('club_save_layout', { venue, payload }),
    onSuccess: (home) => {
      qc.setQueryData(keys.admin(venue), home);
      qc.invalidateQueries({ queryKey: ['clubs', 'night'] });
      qc.invalidateQueries({ queryKey: keys.adminVenues });
    },
  });
}

export function useSaveNight(venue: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: NightDraft) => rpc<ClubAdminHome>('club_save_night', { venue, payload }),
    onSuccess: (home) => {
      qc.setQueryData(keys.admin(venue), home);
      qc.invalidateQueries({ queryKey: keys.home(venue) });
      qc.invalidateQueries({ queryKey: keys.bookable });
      qc.invalidateQueries({ queryKey: keys.adminVenues });
    },
  });
}

export function useNightGuests(night: string | null) {
  return useQuery({
    queryKey: keys.guests(night ?? ''),
    enabled: !!night,
    refetchInterval: 30_000,
    queryFn: () => rpc<ClubBooking[]>('club_night_bookings', { night }),
  });
}

export const doorScan = (payload: string) => rpc<ClubBooking>('club_door_scan', { payload });

export function useAdmit(night: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { booking: string; count: number }) => rpc<ClubBooking>('club_admit', args),
    onSettled: () => {
      if (night) qc.invalidateQueries({ queryKey: keys.guests(night) });
    },
  });
}

export function useSetStaff(venue: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { username: string; role: 'owner' | 'manager' | 'door' | 'remove' }) =>
      rpc<unknown>('club_set_staff', { venue, username: args.username, role: args.role }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.admin(venue) }),
  });
}

/** Photos for a club (floor plan, night posters) go to the public club-media bucket, under the venue's folder. */
export async function uploadClubImage(venue: string, uri: string, contentType = 'image/jpeg'): Promise<string> {
  // Through the shared uploader, so posters and floor plans are shrunk and streamed like every other photo
  const path = await uploadFile({ bucket: 'club-media', folder: venue, uri, contentType });
  return supabase.storage.from('club-media').getPublicUrl(path).data.publicUrl;
}

export class DraftUnavailable extends Error {}

/** A photo of the floor plan → a first draft of the map (server/layoutDraft.js, Claude). Nothing is saved. */
export async function draftLayoutFromPhoto(venue: string, image: string): Promise<Pick<LayoutDraft, 'width' | 'height' | 'shapes' | 'tables'>> {
  const origin = liveOrigin ?? env.apiUrl;
  if (!origin) throw new DraftUnavailable('not_configured');
  const { data } = await supabase.auth.getSession();
  const res = await fetch(`${origin}/api/clubs/layout-draft`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
    },
    body: JSON.stringify({ venue, image }),
  });
  const body = (await res.json().catch(() => null)) as (LayoutDraft & { error?: string }) | null;
  if (res.status === 503) throw new DraftUnavailable('not_configured');
  if (!res.ok || !body) throw new Error(body?.error ?? `draft_failed_${res.status}`);
  return body;
}
