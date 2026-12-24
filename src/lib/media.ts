import { Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { env } from './env';
import { supabase } from './supabase';

export type Bucket = 'profile-photos' | 'chat-media' | 'badge-proofs' | 'post-media' | 'snaps' | 'stories' | 'vlogs' | 'party-media' | 'party-album' | 'memories' | 'artist-media' | 'meme-media' | 'club-media' | 'menu-photos';

const SIGNED_URL_TTL_S = 60 * 60;

/**
 * Photos are stored at phone-screen size, not camera size. A 12MP camera photo is 3–5 MB; at
 * 1280px on the long side and 75% JPEG it is about 200–300 KB and looks the same on any phone.
 * That is ~10x less to store, ~10x less download bill per view, and much faster uploads on mobile
 * data. Badge proofs keep more detail, since they're checked for verification; menu photos too, so
 * the small print stays readable.
 */
const PHOTO_MAX_PX: Partial<Record<Bucket, number>> = { 'badge-proofs': 1800, 'menu-photos': 2000 };
const PHOTO_MAX_DEFAULT = 1280;
const PHOTO_QUALITY = 0.75;

const isPhoto = (type: string) => /^image\/(jpe?g|png|heic|heif|webp)$/i.test(type);

/** Shrinks a photo before upload. If anything goes wrong it returns the original, so an upload never fails here. */
async function shrinkPhoto(uri: string, maxPx: number): Promise<{ uri: string; contentType: string } | null> {
  try {
    const original = await ImageManipulator.manipulate(uri).renderAsync();
    const { width, height } = original;
    original.release();
    const ctx = ImageManipulator.manipulate(uri);
    if (Math.max(width, height) > maxPx) ctx.resize(width >= height ? { width: maxPx } : { height: maxPx });
    const rendered = await ctx.renderAsync();
    const out = await rendered.saveAsync({ compress: PHOTO_QUALITY, format: SaveFormat.JPEG });
    rendered.release();
    return { uri: out.uri, contentType: 'image/jpeg' };
  } catch {
    return null;
  }
}

function storageError(status: number, body: string): Error {
  let message = `upload_failed_${status}`;
  try {
    const parsed = JSON.parse(body) as { message?: string; error?: string };
    message = parsed.message ?? parsed.error ?? message;
  } catch {
    // not JSON: keep the status code
  }
  return Object.assign(new Error(message), { status });
}

/**
 * Sends the file to Storage. On phones it streams straight from disk in native code, so a long
 * video never has to fit in the app's memory (reading it into JS first is what crashes low-memory
 * phones). The web build has no such API and keeps the in-memory upload.
 */
async function send(bucket: Bucket, path: string, uri: string, contentType: string): Promise<void> {
  if (Platform.OS === 'web') {
    const body = await (await fetch(uri)).arrayBuffer();
    const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, upsert: false });
    if (error) throw error;
    return;
  }
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('not_signed_in');
  const url = `${env.supabaseUrl}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const res = await FileSystem.uploadAsync(url, uri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env.supabaseAnonKey,
      'Content-Type': contentType,
      'x-upsert': 'false',
      'cache-control': 'max-age=31536000',
    },
  });
  if (res.status < 200 || res.status >= 300) throw storageError(res.status, res.body);
}

/**
 * Uploads a local file to a bucket at "<folder>/<uuid>.<ext>". Photos are shrunk first.
 * Returns the storage path (never a public URL — private reads go through signed URLs).
 */
export async function uploadFile(params: {
  bucket: Bucket;
  folder: string;
  uri: string;
  contentType: string;
}): Promise<string> {
  let { uri, contentType } = params;
  if (isPhoto(contentType)) {
    const small = await shrinkPhoto(uri, PHOTO_MAX_PX[params.bucket] ?? PHOTO_MAX_DEFAULT);
    if (small) ({ uri, contentType } = small);
  }
  const ext = contentType.split('/')[1]?.replace('jpeg', 'jpg').replace('quicktime', 'mov') ?? 'bin';
  const path = `${params.folder}/${Crypto.randomUUID()}.${ext}`;
  await send(params.bucket, path, uri, contentType);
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
      // Already a full URL (demo content, public files): nothing to sign
      if (/^https?:\/\//.test(path as string)) return path as string;
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path as string, SIGNED_URL_TTL_S);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}
