/**
 * expo-image, tuned for this app. Metro hands this file to every `import … from 'expo-image'` under
 * src/ and app/ (see metro.config.js), so all images get it without each screen opting in:
 *
 *  - Private photos come from Supabase signed URLs, which carry a fresh token every hour. The cache
 *    is keyed by URL, so each new token meant downloading the same photo again. The cache key here
 *    is the file's path without the token: a photo downloads once and then opens instantly.
 *  - Memory and disk cache by default, so scrolling back up never re-decodes from disk.
 *  - A recycling key, so a list row reused by FlashList never flashes the previous row's photo.
 */
import React, { forwardRef } from 'react';
import { Image as ExpoImage, type ImageProps, type ImageSource } from 'expo-image';

export * from 'expo-image';

const SIGNED = /\/storage\/v1\/object\/sign\//;

/** The same photo under any token: the URL without its query string. */
const stableKey = (uri: string) => (SIGNED.test(uri) ? uri.split('?')[0] : undefined);

function withKey(source: ImageProps['source']): ImageProps['source'] {
  if (typeof source === 'string') {
    const cacheKey = stableKey(source);
    return cacheKey ? { uri: source, cacheKey } : source;
  }
  if (Array.isArray(source)) return source.map((s) => withKey(s) as ImageSource);
  if (source && typeof source === 'object' && 'uri' in source && typeof source.uri === 'string' && !source.cacheKey) {
    const cacheKey = stableKey(source.uri);
    return cacheKey ? { ...source, cacheKey } : source;
  }
  return source;
}

function keyOf(source: ImageProps['source']): string | undefined {
  if (typeof source === 'string') return stableKey(source) ?? source;
  if (source && typeof source === 'object' && !Array.isArray(source) && 'uri' in source && typeof source.uri === 'string') {
    return source.cacheKey ?? stableKey(source.uri) ?? source.uri;
  }
  return undefined;
}

const Wrapped = forwardRef<ExpoImage, ImageProps>(function Image(props, ref) {
  const source = withKey(props.source);
  return <ExpoImage ref={ref} cachePolicy="memory-disk" recyclingKey={keyOf(source)} {...props} source={source} />;
});

// Keep Image.prefetch, Image.clearMemoryCache and the rest working
type Statics = Omit<typeof ExpoImage, 'prototype'>;
for (const key of Object.getOwnPropertyNames(ExpoImage) as (keyof Statics)[]) {
  if (!(key in Wrapped) && typeof ExpoImage[key] === 'function') {
    (Wrapped as unknown as Record<string, unknown>)[key] = (ExpoImage[key] as (...a: unknown[]) => unknown).bind(ExpoImage);
  }
}

export const Image = Wrapped as unknown as typeof ExpoImage;
