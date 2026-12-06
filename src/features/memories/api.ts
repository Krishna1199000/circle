import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { invoke, rpc } from '@/lib/rpc';
import { uploadFile } from '@/lib/media';
import { useUserId } from '@/features/auth/session';
import { vlogKeys } from '@/features/vlogs/api';
import type { MemoriesHome, Memory, Moment } from '@/types/memories';
import type { Vlog, VlogCategory } from '@/types/vlogs';

export const memoryKeys = {
  home: ['memories'] as const,
  one: (id: string) => ['memories', id] as const,
};

/** The `memories` Edge Function groups your moments into nights and signs their media. */
const memories = <T,>(action: 'home' | 'detail' | 'publish', args: Record<string, unknown> = {}) => invoke<T>('memories', { action, ...args });

export const useMemoriesHome = () => useQuery({ queryKey: memoryKeys.home, queryFn: () => memories<MemoriesHome>('home') });

export const useMemory = (id: string) => useQuery({ queryKey: memoryKeys.one(id), queryFn: () => memories<Memory>('detail', { id }) });

export function useRenameMemory(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (title: string) => rpc<boolean>('rename_memory', { id, title }),
    onSuccess: () => qc.invalidateQueries({ queryKey: memoryKeys.home }),
  });
}

/** Adds a memory's mini vlog to your Vlogs (optionally only some of its shots). */
export function usePublishMemory(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title: string; clipIds: string[] }) => memories<string>('publish', { id, title: input.title, clip_ids: input.clipIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: memoryKeys.home });
      qc.invalidateQueries({ queryKey: vlogKeys.all });
    },
  });
}

/** Snaps you send and photos from Circle's camera are kept as moments (server checks the setting). */
export async function saveMoment(input: { path: string; mediaType: 'photo' | 'video'; place?: string }) {
  return rpc<Moment | null>('save_moment', { path: input.path, media_type: input.mediaType, place: input.place ?? null });
}

export interface PickedClip {
  key: string;
  type: 'photo' | 'video';
  uri: string;
  mime: string;
  durationS: number;
  poster: string | null;
  caption: string;
}

export async function posterFor(uri: string): Promise<string | null> {
  try {
    return (await VideoThumbnails.getThumbnailAsync(uri, { time: 500, quality: 0.7 })).uri;
  } catch {
    return null; // not available on web; the clip's first frame shows instead
  }
}

/** "Make a vlog": upload each photo/clip, then stitch them into a montage vlog. */
export function useCreateMontageVlog() {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: async (input: { title: string; description: string; category: VlogCategory; clips: PickedClip[]; tagged: Vlog['tagged'] }) => {
      if (!userId) throw new Error('not_authenticated');
      const uploaded = await Promise.all(
        input.clips.map(async (c) => ({
          type: c.type,
          path: await uploadFile({ bucket: 'vlogs', folder: userId, uri: c.uri, contentType: c.mime }),
          poster: c.poster ? await uploadFile({ bucket: 'vlogs', folder: userId, uri: c.poster, contentType: 'image/jpeg' }) : null,
          duration_s: c.durationS,
          caption: c.caption.trim() || null,
        })),
      );
      return rpc<string>('create_montage_vlog', {
        title: input.title,
        description: input.description,
        category: input.category,
        clips: uploaded,
        tagged: input.tagged,
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: vlogKeys.all }),
  });
}
