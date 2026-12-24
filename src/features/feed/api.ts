import { useMemo } from 'react';
import { useVlogFeed } from '@/features/vlogs/api';
import { useMemeFeed } from '@/features/social/api';
import { DEMO_CIRCLE, DEMO_EXPLORE, DEMO_MEMES, SHOW_DEMO, type FeedItem } from '@/features/demo/demo';
import type { Vlog } from '@/types/vlogs';

export type FeedList = 'circle' | 'explore';

const fromVlog = (v: Vlog): FeedItem => ({
  id: `vlog-${v.id}`,
  kind: 'vlog',
  image: v.thumbnail,
  // Montage vlogs play on their own page; here they show their cover
  video: v.montage?.length ? null : v.video || null,
  author: { id: v.creator.id, name: v.creator.name, photo: v.creator.photo, connected: v.creator.connected },
  caption: v.title,
  place: v.tagged?.title ?? null,
  likes: v.likes,
  comments: v.comment_count,
  created_at: v.created_at,
  vlogId: v.id,
});

/**
 * Explore's two lists: your circle's posts (the rail up top) and everyone else's (the grid).
 * Real vlogs come first; demo posts fill in behind them while Circle is new (SHOW_DEMO).
 */
export function useFeed() {
  const vlogs = useVlogFeed('All');
  const data = useMemo(() => {
    const real = (vlogs.data ?? []).filter((v) => v.thumbnail).map(fromVlog);
    return {
      circle: [...real.filter((i) => i.author.connected), ...(SHOW_DEMO ? DEMO_CIRCLE : [])],
      explore: [...real.filter((i) => !i.author.connected), ...(SHOW_DEMO ? DEMO_EXPLORE : [])],
    };
  }, [vlogs.data]);
  return { ...data, isPending: vlogs.isPending && !SHOW_DEMO, refetch: vlogs.refetch, isRefetching: vlogs.isRefetching };
}

/** The meme feed, or a few demo memes if it's empty. */
export function useMemesOrDemo() {
  const feed = useMemeFeed();
  const memes = feed.data?.length ? feed.data : SHOW_DEMO && !feed.isPending ? DEMO_MEMES : (feed.data ?? []);
  return { memes, isPending: feed.isPending, refetch: feed.refetch, isRefetching: feed.isRefetching };
}
