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
}

export function useSendSnap() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async ({ capture, recipients, toStory }: { capture: Capture; recipients: string[]; toStory: boolean }) => {
      if (!userId) throw new Error('not_authenticated');
      const contentType = capture.type === 'photo' ? 'image/jpeg' : 'video/mp4';

      if (recipients.length > 0) {
        const key = await uploadFile({ bucket: 'snaps', folder: userId, uri: capture.uri, contentType });
        const { error } = await supabase.rpc('send_snap', {
          media_key: key,
          snap_media_type: capture.type,
          recipients,
        });
        if (error) throw error;
      }

      if (toStory) {
        const key = await uploadFile({ bucket: 'stories', folder: userId, uri: capture.uri, contentType });
        const { error } = await supabase.rpc('post_story', { media_key: key, story_media_type: capture.type });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: snapKeys.stories }),
  });
}

/** One view only: the server marks it opened and returns a URL that lives for 60 seconds. */
export async function openSnap(snapId: string): Promise<{ url: string; media_type: 'photo' | 'video' } | null> {
  try {
    const data = await invoke<{ url: string; media_type: 'photo' | 'video' }>('open-snap', { snap_id: snapId });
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
