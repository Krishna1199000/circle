import { Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useMemo } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '@/lib/rpc';
import { supabase } from '@/lib/supabase';
import { env } from '@/lib/env';
import { uploadFile } from '@/lib/media';
import { liveGet, liveGetOrThrow, qs } from '@/lib/liveApi';
import { useOwnProfile, useUserId } from '@/features/auth/session';
import { useLastFix } from '@/features/location/store';
import { toast } from '@/ui';
import { isLiveEvent, liveConcert, liveConcerts, searchLiveConcerts } from './liveEvents';
import type {
  Artist,
  ArtistBoard,
  ArtistDetail,
  ArtistTier,
  Booking,
  BookingKind,
  EventItem,
  ExploreCategory,
  ExploreHome,
  FomoNotification,
  HouseParty,
  InvitePlace,
  Movie,
  MovieDetail,
  RsvpStatus,
  SearchResults,
  Venue,
} from '@/types/explore';

type Fix = { lat: number; lng: number } | null;

export const exploreKeys = {
  home: (city: string, fix: Fix) => ['explore', 'home', city, fix?.lat ?? null, fix?.lng ?? null] as const,
  list: (c: ExploreCategory, city: string, fix: Fix) => ['explore', 'list', c, city, fix?.lat ?? null, fix?.lng ?? null] as const,
  venue: (id: string) => ['explore', 'venue', id] as const,
  event: (id: string) => ['explore', 'event', id] as const,
  party: (id: string) => ['explore', 'party', id] as const,
  movie: (id: string) => ['explore', 'movie', id] as const,
  artist: (id: string) => ['explore', 'artist', id] as const,
  search: (q: string) => ['explore', 'search', q] as const,
  bookings: ['explore', 'bookings'] as const,
  booking: (id: string) => ['explore', 'booking', id] as const,
  alerts: ['explore', 'alerts'] as const,
  tiers: ['explore', 'tiers'] as const,
};

export type ExploreList =
  | { kind: 'venues'; items: Venue[] }
  | { kind: 'events'; items: EventItem[]; elsewhere: EventItem[]; city: string }
  | { kind: 'parties'; items: HouseParty[] };

/** Where Explore looks: your position (rounded) when location is on, your profile's city otherwise. */
export function useExploreWhere() {
  const me = useOwnProfile();
  const fix = useLastFix((s) => s.fix);
  return { city: me.data?.city?.trim() || 'Mumbai', fix, ready: !me.isPending };
}

const placesPath = (section: string, city: string, fix: Fix) =>
  `places?${qs({ section, lat: fix?.lat, lng: fix?.lng, city: fix ? null : city })}`;

const coverUrl = (path: string) => (!path || path.startsWith('http') ? path : supabase.storage.from('party-media').getPublicUrl(path).data.publicUrl);
const withCovers = (p: HouseParty): HouseParty => ({ ...p, photos: p.photos.map(coverUrl), image: coverUrl(p.image) });

/** A source that fails shouldn't take Explore down: that section is just left out. */
async function settle<T>(label: string, p: Promise<T>, fallback: T): Promise<{ value: T; ok: boolean }> {
  try {
    return { value: await p, ok: true };
  } catch (err) {
    console.warn(`[explore] ${label} unavailable:`, err);
    return { value: fallback, ok: false };
  }
}

const sameDay = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();

const EMPTY_MOVIES = { now_playing: [] as Movie[], upcoming: [] as Movie[] };

/**
 * Explore's front page, one query per source so each section appears the moment its own data
 * arrives (and is saved for the next open): a slow or sleeping source never holds back the rest.
 * `isPending` is true only until the first section lands.
 */
export function useExploreHome(): {
  data: ExploreHome | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
} {
  const { city, fix, ready } = useExploreWhere();
  const base = ['explore', 'home', city, fix?.lat ?? null, fix?.lng ?? null] as const;
  const venues = (section: string) => () => liveGet<{ items: Venue[] }>(placesPath(section, city, fix)).then((r) => r?.items ?? []);
  const opts = { enabled: ready, staleTime: 5 * 60_000, placeholderData: <T,>(prev: T | undefined) => prev };
  const results = useQueries({
    queries: [
      { queryKey: [...base, 'events'], queryFn: () => liveConcerts(city), ...opts },
      { queryKey: ['explore', 'artists', 'india'], queryFn: () => fetchTrendingArtists('india'), ...opts, staleTime: 30 * 60_000 },
      { queryKey: ['explore', 'artists', 'global'], queryFn: () => fetchTrendingArtists('global'), ...opts, staleTime: 30 * 60_000 },
      { queryKey: ['explore', 'movies'], queryFn: () => liveGet<{ now_playing: Movie[]; upcoming: Movie[] }>('movies'), ...opts, staleTime: 60 * 60_000 },
      { queryKey: [...base, 'clubs'], queryFn: venues('clubs'), ...opts },
      { queryKey: [...base, 'dining'], queryFn: venues('dining'), ...opts },
      { queryKey: [...base, 'outdoor'], queryFn: venues('outdoor'), ...opts },
      { queryKey: [...base, 'celebrations'], queryFn: venues('celebrations'), ...opts },
      { queryKey: ['explore', 'parties'], queryFn: () => rpc<HouseParty[]>('explore_parties'), ...opts },
    ],
  });
  const [events, artists, globalArtists, movies, clubs, dining, outdoor, celebrations, parties] = results;

  const data = useMemo<ExploreHome | undefined>(() => {
    if (results.every((r) => r.data === undefined)) return undefined;
    const ev = events.data as Awaited<ReturnType<typeof liveConcerts>> | undefined;
    const gigs = ev?.items ?? [];
    const fests = ev?.festivals ?? [];
    return {
      city,
      tonight: [...fests, ...gigs].filter((e) => sameDay(e.starts_at)),
      concerts: gigs,
      festivals: fests,
      elsewhere: ev?.elsewhere ?? [],
      artists: (artists.data as Artist[] | undefined) ?? [],
      global_artists: (globalArtists.data as Artist[] | undefined) ?? [],
      movies: (movies.data as ExploreHome['movies'] | null | undefined) ?? EMPTY_MOVIES,
      clubs: (clubs.data as Venue[] | undefined) ?? [],
      dining: (dining.data as Venue[] | undefined) ?? [],
      outdoor: (outdoor.data as Venue[] | undefined) ?? [],
      celebrations: (celebrations.data as Venue[] | undefined) ?? [],
      parties: ((parties.data as HouseParty[] | undefined) ?? []).map(withCovers),
      sources: {
        events: !!ev,
        artists: !!artists.data,
        movies: !!movies.data,
        places: !!(clubs.data ?? dining.data),
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each result's data is the real input
  }, [city, ...results.map((r) => r.data)]);

  return {
    data,
    isPending: !data && results.some((r) => r.isPending),
    isError: !data && results.every((r) => r.isError),
    isFetching: results.some((r) => r.isFetching),
    refetch: () => Promise.all(results.map((r) => r.refetch())),
  };
}

export function useExploreList(category: ExploreCategory) {
  const { city, fix, ready } = useExploreWhere();
  return useQuery({
    queryKey: exploreKeys.list(category, city, fix),
    enabled: ready,
    // A new city or location keeps the current list up until the new one lands
    placeholderData: (prev) => prev,
    queryFn: async (): Promise<ExploreList> => {
      if (category === 'concerts') {
        const live = await liveConcerts(city);
        return { kind: 'events', items: live ? [...live.festivals, ...live.items] : [], elsewhere: live?.elsewhere ?? [], city: live?.city ?? city };
      }
      if (category === 'parties') return { kind: 'parties', items: (await rpc<HouseParty[]>('explore_parties')).map(withCovers) };
      if (category === 'clubs' || category === 'dining' || category === 'outdoor' || category === 'celebrations') {
        const r = await liveGet<{ items: Venue[] }>(placesPath(category, city, fix));
        return { kind: 'venues', items: r?.items ?? [] };
      }
      return { kind: 'venues', items: [] };
    },
  });
}

/** A place: Google place ids ("g-…") directly; database venues (from Home, check-ins) through their Google id. */
export function useVenue(id: string) {
  const fix = useLastFix((s) => s.fix);
  return useQuery({
    queryKey: exploreKeys.venue(id),
    queryFn: async () => {
      let placeId = id.startsWith('g-') ? id.slice(2) : null;
      if (!placeId) {
        const row = await rpc<{ place_provider_id: string | null } | null>('venue_basics', { id });
        placeId = row?.place_provider_id?.startsWith('google:') ? row.place_provider_id.slice('google:'.length) : null;
      }
      if (!placeId) throw new Error('not_found');
      return liveGetOrThrow<Venue>(`places/${encodeURIComponent(placeId)}?${qs({ lat: fix?.lat, lng: fix?.lng })}`);
    },
    // Tonight's lineup moves: check again every few minutes while the page is open (the server caches)
    refetchInterval: 5 * 60_000,
  });
}

/**
 * A bar's or restaurant's printed menu from the web: photos and PDFs from its own website, and
 * Google Maps menu photos. Fetched the first time someone opens the menu.
 */
export function useMenuPhotos(placeId: string | null | undefined, opened: boolean) {
  const get = (maps: boolean) => async () => {
    const r = await liveGet<{ photos?: string[]; pdfs?: string[] }>(`places/${encodeURIComponent(placeId!)}/menu${maps ? '' : '?maps=0'}`);
    return { photos: r?.photos ?? [], pdfs: r?.pdfs ?? [] };
  };
  // Their website is free to read: as soon as the page opens, so the row can say what's there
  const site = useQuery({ queryKey: ['explore', 'menu-site', placeId ?? ''] as const, enabled: !!placeId, staleTime: 24 * 60 * 60_000, retry: false, queryFn: get(false) });
  // Google Maps uses the monthly search quota: only once someone opens the menu
  const all = useQuery({ queryKey: ['explore', 'menu-photos', placeId ?? ''] as const, enabled: opened && !!placeId, staleTime: 24 * 60 * 60_000, retry: false, queryFn: get(true) });
  const data = useMemo(
    () => ({
      photos: [...new Set([...(all.data?.photos ?? []), ...(site.data?.photos ?? [])])],
      pdfs: [...new Set([...(all.data?.pdfs ?? []), ...(site.data?.pdfs ?? [])])],
    }),
    [all.data, site.data],
  );
  return { data, isFetching: site.isFetching || all.isFetching };
}

export interface CommunityMenuPhoto {
  id: string;
  path: string;
  mine: boolean;
  created_at: string;
}

export const menuPhotoUrl = (path: string) => supabase.storage.from('menu-photos').getPublicUrl(path).data.publicUrl;

const communityKey = (venue: string | null | undefined, place: string | null | undefined) => ['explore', 'menu-community', venue ?? '', place ?? ''] as const;

/** Menu photos people on Circle added for this place (and the venue's staff). */
export function useCommunityMenu(venue: string | null | undefined, place: string | null | undefined) {
  return useQuery({
    queryKey: communityKey(venue, place),
    enabled: !!(venue || place),
    staleTime: 60_000,
    queryFn: () => rpc<CommunityMenuPhoto[]>('menu_photos', { venue: venue ?? null, place: place ?? null }),
  });
}

/** Uploads photos of the menu (up to 6 at a time) and files them under this place. */
export function useAddMenuPhotos(venue: string | null | undefined, place: string | null | undefined) {
  const qc = useQueryClient();
  const me = useUserId();
  return useMutation({
    mutationFn: async (assets: { uri: string; mimeType?: string | null }[]) => {
      if (!me) throw new Error('not_signed_in');
      for (const a of assets.slice(0, 6)) {
        const path = await uploadFile({ bucket: 'menu-photos', folder: me, uri: a.uri, contentType: a.mimeType ?? 'image/jpeg' });
        await rpc('add_menu_photo', { venue: venue ?? null, place: place ?? null, path });
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: communityKey(venue, place) }),
  });
}

export function useRemoveMenuPhoto(venue: string | null | undefined, place: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (photo: CommunityMenuPhoto) => {
      const path = await rpc<string | null>('remove_menu_photo', { photo: photo.id });
      if (path && photo.mine) await supabase.storage.from('menu-photos').remove([path]);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: communityKey(venue, place) }),
  });
}

export function useReportMenuPhoto(venue: string | null | undefined, place: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (photo: CommunityMenuPhoto) => rpc('report_menu_photo', { photo: photo.id }),
    onSettled: () => qc.invalidateQueries({ queryKey: communityKey(venue, place) }),
  });
}

export const useEvent = (id: string) =>
  useQuery({
    queryKey: exploreKeys.event(id),
    queryFn: () => (isLiveEvent(id) ? liveConcert(id) : Promise.reject(new Error('not_found'))),
  });

export const useMovie = (id: string) =>
  useQuery({ queryKey: exploreKeys.movie(id), queryFn: () => liveGetOrThrow<MovieDetail>(`movies/${encodeURIComponent(id)}`), staleTime: 60 * 60_000 });

/** Everything in theatres in India now, and what's releasing next (TMDB). Null data = movies not set up. */
export const useMovies = () =>
  useQuery({
    queryKey: ['explore', 'movies'] as const,
    queryFn: () => liveGet<{ now_playing: Movie[]; upcoming: Movie[]; languages?: string[] }>('movies'),
    staleTime: 60 * 60_000,
  });

/**
 * Spotify top artists, India or worldwide: read straight from the database (kept fresh by the API
 * server), instant to load. Falls back to asking the server directly while the table is empty.
 */
async function fetchTrendingArtists(board: ArtistBoard = 'india'): Promise<Artist[]> {
  const { data, error } = await supabase
    .from('trending_artists')
    .select('id, rank, name, image, genre, top_song, chart_songs, peak, movement, spotify_url, monthly_listeners, chart')
    .eq('chart', board)
    .order('rank')
    .limit(board === 'global' ? 50 : 30);
  if (!error && data?.length) return data.map(({ chart, ...a }) => ({ ...a, board: chart as ArtistBoard }));
  const live = await liveGetOrThrow<{ chart?: ArtistBoard; items: Artist[] }>(`artists?chart=${board}`);
  // An older server ignores ?chart= and always answers India: never show that as the world chart
  if ((live.chart ?? 'india') !== board) return [];
  return live.items;
}

export const useTrendingArtists = (board: ArtistBoard = 'india') =>
  useQuery({ queryKey: ['explore', 'artists', board] as const, queryFn: () => fetchTrendingArtists(board), staleTime: 30 * 60_000 });

export const useArtist = (id: string, board: ArtistBoard = 'india') =>
  useQuery({
    queryKey: [...exploreKeys.artist(id), board],
    queryFn: () => liveGetOrThrow<ArtistDetail>(`artists/${encodeURIComponent(id)}?chart=${board}`),
    staleTime: 30 * 60_000,
  });

export const useParty = (id: string) =>
  useQuery({
    queryKey: exploreKeys.party(id),
    queryFn: async () => withCovers(await rpc<HouseParty>('party_detail', { id })),
    // While a request is waiting on the host, check back so approval shows up
    refetchInterval: (q) => (q.state.data?.my_status === 'requested' ? 2000 : false),
  });

const EMPTY: SearchResults = { clubs: [], dining: [], outdoor: [], events: [], parties: [], movies: [], artists: [] };

/** Search across places near you, gigs, movies, trending artists and house parties. */
export function useSearch(query: string) {
  const qc = useQueryClient();
  const { city, fix } = useExploreWhere();
  return useQuery({
    queryKey: [...exploreKeys.search(query), city, fix?.lat ?? null],
    placeholderData: (prev) => prev,
    queryFn: async (): Promise<SearchResults> => {
      const q = query.trim();
      // What Explore's front page already loaded (each section is its own cached query)
      const cachedEvents = qc.getQueriesData<Awaited<ReturnType<typeof liveConcerts>>>({ queryKey: ['explore', 'home'] }).find(([k, d]) => k[k.length - 1] === 'events' && d)?.[1];
      const home = {
        concerts: cachedEvents?.items ?? [],
        movies: qc.getQueryData<ExploreHome['movies']>(['explore', 'movies']) ?? { now_playing: [], upcoming: [] },
        artists: qc.getQueryData<Artist[]>(['explore', 'artists', 'india']) ?? [],
        global_artists: qc.getQueryData<Artist[]>(['explore', 'artists', 'global']) ?? [],
        parties: (qc.getQueryData<HouseParty[]>(['explore', 'parties']) ?? []).map(withCovers),
      };
      if (!q) return { ...EMPTY, events: home.concerts.slice(0, 6), movies: home.movies.now_playing.slice(0, 6), artists: home.artists.slice(0, 6) };
      const lower = q.toLowerCase();
      const parties = home.parties.filter((p) => `${p.title} ${p.area}`.toLowerCase().includes(lower));
      // Both charts, each artist once (India first)
      const seenArtist = new Set<string>();
      const artists = [...home.artists, ...home.global_artists]
        .filter((a) => a.name.toLowerCase().includes(lower))
        .filter((a) => (seenArtist.has(a.id) ? false : (seenArtist.add(a.id), true)));
      // Each live search spends provider quota, so skip one- and two-letter queries
      if (q.length < 3) return { ...EMPTY, parties, artists };
      const [events, movies, places] = await Promise.all([
        settle('event search', searchLiveConcerts(q), null),
        settle('movie search', liveGet<{ items: Movie[] }>(`movies?${qs({ q })}`), null),
        fix ? settle('place search', liveGet<{ items: Venue[] }>(`places/search?${qs({ q, lat: fix.lat, lng: fix.lng })}`), null) : Promise.resolve({ value: null, ok: false }),
      ]);
      const found = places.value?.items ?? [];
      return {
        clubs: found.filter((v) => v.kind === 'club'),
        dining: found.filter((v) => v.kind === 'restaurant'),
        outdoor: found.filter((v) => v.kind !== 'club' && v.kind !== 'restaurant'),
        events: events.value ?? [],
        movies: movies.value?.items ?? [],
        artists,
        parties,
      };
    },
  });
}

export const useMyBookings = () => useQuery({ queryKey: exploreKeys.bookings, queryFn: () => rpc<Booking[]>('my_bookings') });

export const useBooking = (id: string) =>
  useQuery({ queryKey: exploreKeys.booking(id), queryFn: () => rpc<Booking>('booking_detail', { id }) });

export const useArtistTiers = () =>
  useQuery({ queryKey: exploreKeys.tiers, queryFn: () => rpc<ArtistTier[]>('artist_tiers'), staleTime: Infinity });

export const useAlerts = () =>
  useQuery({ queryKey: exploreKeys.alerts, queryFn: () => rpc<FomoNotification[]>('notifications') });

function useInvalidateExplore() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['explore'] });
}

export interface BookingInput {
  kind: BookingKind;
  ref_id: string;
  package_id: string | null;
  when: string;
  guests: number;
  slot: string | null;
  /** What the plan shows (live places and events aren't stored by Circle) */
  title: string;
  subtitle?: string;
  image?: string;
}

export function useCreateBooking() {
  const invalidate = useInvalidateExplore();
  return useMutation({
    mutationFn: (input: BookingInput) =>
      rpc<Booking>('create_booking', {
        kind: input.kind,
        ref_id: input.ref_id,
        when_at: input.when,
        guests: input.guests,
        title: input.title,
        subtitle: input.subtitle ?? '',
        image: input.image ?? '',
        slot: input.slot,
        package_id: input.package_id,
      }),
    onSuccess: invalidate,
  });
}

export function useCancelBooking() {
  const invalidate = useInvalidateExplore();
  return useMutation({ mutationFn: (id: string) => rpc<null>('cancel_booking', { id }), onSuccess: invalidate });
}

/** Going / Maybe / Not going. "Going" becomes "requested" when the host approves guests. */
export function useRsvp() {
  const invalidate = useInvalidateExplore();
  return useMutation({
    mutationFn: (input: { id: string; status: Exclude<RsvpStatus, 'none' | 'requested'> }) => rpc<RsvpStatus>('rsvp_party', input),
    onSuccess: invalidate,
  });
}

/** Guests who are going add photos to the party's shared album. */
export function useAddPartyPhotos(id: string) {
  const invalidate = useInvalidateExplore();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (uris: string[]) => {
      if (!userId) throw new Error('not_authenticated');
      const paths = await Promise.all(uris.map((uri) => uploadFile({ bucket: 'party-album', folder: `${id}/${userId}`, uri, contentType: 'image/jpeg' })));
      return rpc<number>('add_party_photos', { id, paths });
    },
    onSuccess: invalidate,
  });
}

export interface PartyInput {
  /** A house party at your place, or your guest list at a club */
  kind?: 'house' | 'club';
  title: string;
  host_note: string;
  starts_at: string;
  ends_at: string | null;
  area: string;
  place: Omit<InvitePlace, 'exact'> | null;
  links: { title: string; url: string }[];
  capacity: number;
  entry: number;
  byob: boolean;
  approval: boolean;
  vibe: string[];
  /** Local photo URIs, cover first (1–6) */
  photos: string[];
}

export function useCreateParty() {
  const invalidate = useInvalidateExplore();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (input: PartyInput) => {
      if (!userId) throw new Error('not_authenticated');
      const photos = await Promise.all(
        input.photos.map((uri) => uploadFile({ bucket: 'party-media', folder: `${userId}/covers`, uri, contentType: 'image/jpeg' })),
      );
      // The server takes the party fields; `kind` only steers the app's own flow
      const { kind: _kind, ...fields } = input;
      return rpc<HouseParty>('create_house_party', { ...fields, photos });
    },
    onSuccess: invalidate,
  });
}

/** Public link to an invite; opens the invite page in any browser. */
export function inviteUrl(id: string) {
  const base = env.appUrl || (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://circle.app');
  return `${base.replace(/\/$/, '')}/invite/${id}`;
}

export async function shareInvite(party: Pick<HouseParty, 'id' | 'title' | 'starts_at'>) {
  const url = inviteUrl(party.id);
  const when = new Date(party.starts_at).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const message = `You're invited: ${party.title}, ${when}. ${url}`;
  try {
    if (Platform.OS === 'web' && !(typeof navigator !== 'undefined' && 'share' in navigator)) {
      await Clipboard.setStringAsync(url);
      toast('Invite link copied.');
      return;
    }
    await Share.share(Platform.OS === 'ios' ? { message: `You're invited: ${party.title}, ${when}.`, url } : { message });
  } catch {
    await Clipboard.setStringAsync(url);
    toast('Invite link copied.');
  }
}

export function useHostClub() {
  const invalidate = useInvalidateExplore();
  return useMutation({
    mutationFn: (input: { venue_id: string; venue_name?: string; image?: string; tier: number; date: string; guests: number; notes: string }) =>
      rpc<Booking>('host_club_enquiry', input),
    onSuccess: invalidate,
  });
}

export function useMarkAlertsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => rpc<null>('mark_notifications_read'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: exploreKeys.alerts });
      qc.invalidateQueries({ queryKey: ['badge-counts'] });
    },
  });
}
