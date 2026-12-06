import React from 'react';
import { OnMedia } from '@/ui';
import { SnapScreen } from '@/features/snaps/SnapScreen';

/** Full-screen media: light text and icons in either theme */
export default function Route() {
  return (
    <OnMedia>
      <SnapScreen />
    </OnMedia>
  );
}
