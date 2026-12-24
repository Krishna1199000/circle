import React from 'react';
import { useRouter } from 'expo-router';
import { ActionSheet } from '@/ui';

/** Everything you can make, in one sheet: a story, a vlog, a live, a meme, a party. */
export function CreateSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const router = useRouter();
  return (
    <ActionSheet
      visible={visible}
      onClose={onClose}
      title="Create"
      actions={[
        { label: 'Story', icon: 'camera', onPress: () => router.push('/camera') },
        { label: 'Upload a vlog', icon: 'film', onPress: () => router.push('/vlogs/upload') },
        { label: 'Go live', icon: 'live', onPress: () => router.push('/vlogs/go-live') },
        { label: 'Make a meme', icon: 'meme', onPress: () => router.push('/memes/create') },
        { label: 'Host a party', icon: 'confetti', onPress: () => router.push('/host') },
      ]}
    />
  );
}
