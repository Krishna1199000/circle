import React from 'react';
import { OnMedia } from '@/ui';
import { LiveScreen } from '@/features/vlogs/LiveScreen';

/** Full-screen media: light text and icons in either theme */
export default function Route() {
  return (
    <OnMedia>
      <LiveScreen />
    </OnMedia>
  );
}
