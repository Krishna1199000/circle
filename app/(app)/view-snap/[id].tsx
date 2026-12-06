import React from 'react';
import { OnMedia } from '@/ui';
import { SnapViewerScreen } from '@/features/snaps/SnapViewerScreen';

/** Full-screen media: light text and icons in either theme */
export default function Route() {
  return (
    <OnMedia>
      <SnapViewerScreen />
    </OnMedia>
  );
}
