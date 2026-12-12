import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { uploadFile } from '@/lib/media';
import { invoke } from '@/lib/rpc';
import { useUserId } from '@/features/auth/session';
import type { SnapInboxItem, StoryGroup } from '@/types/models';

export const snapKeys = {
  inbox: ['snaps', 'inbox'] as const,
  stories: ['stories'] as const,
};

export function useSnapInbox() {
  return useQuery({
    queryKey: snapKeys.inbox,
    refetchInterval: 60_000,
    queryFn: async (): Promise<SnapInboxItem[]> => {
      const { data, error } = await supabase.rpc('snap_inbox');
      if (error) throw error;
      return (data ?? []) as SnapInboxItem[];
    },
  });
}

export function useStories() {
  return useQuery({
    queryKey: snapKeys.stories,
    refetchInterval: 120_000,
    queryFn: async (): Promise<StoryGroup[]> => {
      const { data, error } = await supabase.rpc('circle_stories');
      if (error) throw error;
      return (data ?? []) as StoryGroup[];
    },
  });
}

export interface Capture {
  uri: string;
  type: 'photo' | 'video';
  /** From the gallery rather than the camera; its own type (png, mov…) */
  mimeType?: string;
  filter?: string | null;
}

/** The database hasn't been given the filter parameter yet (older schema): call without it. */
const missingParam = (e: { code?: string; message?: string } | null) => !!e && (e.code === 'PGRST202' || /function .* does not exist|Could not find the function/i.test(e.message ?? ''));

function contentTypeOf(capture: Capture) {
  if (capture.mimeType && /^(image\/(jpeg|png)|video\/(mp4|quicktime))$/.test(capture.mimeType)) return capture.mimeType;
  return capture.type === 'photo' ? 'image/jpeg' : 'video/mp4';
}

export function useSendSnap() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async ({ capture, recipients, toStory }: { capture: Capture; recipients: string[]; toStory: boolean }) => {
      if (!userId) throw new Error('not_authenticated');
      const contentType = contentTypeOf(capture);
      const filter = capture.filter ?? null;

      // Both uploads at once: a story and a snap of the same video shouldn't take twice as long
      await Promise.all([
        recipients.length > 0
          ? (async () => {
              const key = await uploadFile({ bucket: 'snaps', folder: userId, uri: capture.uri, contentType });
              let { error } = await supabase.rpc('send_snap', { media_key: key, snap_media_type: capture.type, recipients, snap_filter: filter });
              if (missingParam(error)) ({ error } = await supabase.rpc('send_snap', { media_key: key, snap_media_type: capture.type, recipients }));
              if (error) throw error;
            })()
          : null,
        toStory
          ? (async () => {
              const key = await uploadFile({ bucket: 'stories', folder: userId, uri: capture.uri, contentType });
              let { error } = await supabase.rpc('post_story', { media_key: key, story_media_type: capture.type, story_filter: filter });
              if (missingParam(error)) ({ error } = await supabase.rpc('post_story', { media_key: key, story_media_type: capture.type }));
              if (error) throw error;
            })()
          : null,
      ]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: snapKeys.stories }),
  });
}

export interface StoryViewer {
  user_id: string;
  first_name: string;
  photo_path: string | null;
  viewed_at: string;
}

/** Who has seen one of your stories. Empty until the story_filters migration is in. */
export function useStoryViewers(storyId: string | null) {
  return useQuery({
    queryKey: ['stories', 'viewers', storyId],
    enabled: !!storyId,
    queryFn: async (): Promise<StoryViewer[]> => {
      const { data, error } = await supabase.rpc('story_viewers', { story: storyId });
      if (missingParam(error)) return [];
      if (error) throw error;
      return (data ?? []) as StoryViewer[];
    },
  });
}

/** One view only: the server marks it opened and returns a URL that lives for 60 seconds. */
export async function openSnap(snapId: string): Promise<{ url: string; media_type: 'photo' | 'video'; filter?: string | null } | null> {
  try {
    const data = await invoke<{ url: string; media_type: 'photo' | 'video'; filter?: string | null }>('open-snap', { snap_id: snapId });
    return data?.url ? data : null;
  } catch {
    return null;
  }
}

export async function reportSnapScreenshot(snapId: string) {
  await supabase.rpc('report_snap_screenshot', { snap: snapId });
}

export async function markStoryViewed(storyId: string) {
  await supabase.rpc('mark_story_viewed', { story: storyId });
}

/** Removes one of your stories, and its file, straight away. */
export function useDeleteStory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, media_key }: { id: string; media_key: string }) => {
      const { error } = await supabase.from('stories').delete().eq('id', id);
      if (error) throw error;
      await supabase.storage.from('stories').remove([media_key]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: snapKeys.stories }),
  });
}
