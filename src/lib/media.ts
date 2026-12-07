import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';

export type Bucket = 'profile-photos' | 'chat-media' | 'badge-proofs' | 'post-media' | 'snaps' | 'stories' | 'vlogs' | 'party-media' | 'party-album' | 'memories' | 'artist-media' | 'meme-media' | 'club-media';

const SIGNED_URL_TTL_S = 60 * 60;

/**
 * Uploads a local file to a private bucket at "<userId>/<...>/<uuid>.<ext>".
 * Returns the storage path (never a public URL — reads always go through signed URLs).
 */
export async function uploadFile(params: {
  bucket: Bucket;
  folder: string;
  uri: string;
  contentType: string;
}): Promise<string> {
  const ext = params.contentType.split('/')[1]?.replace('jpeg', 'jpg') ?? 'bin';
  const path = `${params.folder}/${Crypto.randomUUID()}.${ext}`;
  const body = await (await fetch(params.uri)).arrayBuffer();

  const { error } = await supabase.storage.from(params.bucket).upload(path, body, {
    contentType: params.contentType,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

/**
 * Signed URL for a private object, cached slightly shorter than its lifetime.
 * Storage RLS decides whether the caller may read it (e.g. only connected users see photos).
 */
export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed-url', bucket, path],
    enabled: !!path,
    staleTime: (SIGNED_URL_TTL_S - 300) * 1000,
    gcTime: SIGNED_URL_TTL_S * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path as string, SIGNED_URL_TTL_S);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}
