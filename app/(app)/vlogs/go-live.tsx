import React from 'react';
import { OnMedia } from '@/ui';
import { GoLiveScreen } from '@/features/vlogs/GoLiveScreen';

/** Full-screen media: light text and icons in either theme */
export default function Route() {
  return (
    <OnMedia>
      <GoLiveScreen />
    </OnMedia>
  );
}
