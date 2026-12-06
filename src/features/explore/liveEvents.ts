import { liveGet } from '@/lib/liveApi';
import type { EventItem } from '@/types/explore';

/** Real concerts and festivals from /api/events (server/liveEvents.js). Null when no events key is set. */

const PREFIX = 'live-';
export const isLiveEvent = (id: string) => id.startsWith(PREFIX);

/** Your city's gigs (ranked by India's charts, then date) and big events, plus everything in other cities. */
export const liveConcerts = (city: string) =>
  liveGet<{ city: string; items: EventItem[]; festivals: EventItem[]; elsewhere?: EventItem[] }>(`events?city=${encodeURIComponent(city)}`);

/** Every upcoming date for an artist, genre or venue. */
export const searchLiveConcerts = async (q: string) => (await liveGet<{ items: EventItem[] }>(`events?q=${encodeURIComponent(q)}`))?.items ?? null;

export async function liveConcert(id: string) {
  const e = await liveGet<EventItem>(`events/${encodeURIComponent(id)}`);
  if (!e) throw new Error('not_found');
  return e;
}
