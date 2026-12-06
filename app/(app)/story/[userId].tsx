import React from 'react';
import { OnMedia } from '@/ui';
import { StoryViewerScreen } from '@/features/snaps/StoryViewerScreen';

export default function Route() {
  return (
    <OnMedia>
      <StoryViewerScreen />
    </OnMedia>
  );
}
