import React from 'react';
import { Avatar } from '@/ui';
import { useSignedUrl } from '@/lib/media';

/**
 * Someone's face: their first profile photo (visible before a connection), or the letter disc
 * while it loads or if they have none.
 */
export function PersonAvatar({
  photo,
  initial,
  size = 44,
  ring,
  live,
}: {
  photo: string | null | undefined;
  initial: string;
  size?: number;
  ring?: boolean;
  live?: boolean;
}) {
  const url = useSignedUrl('profile-photos', photo);
  return <Avatar size={size} initial={initial} uri={url.data} ring={ring} live={live} />;
}
