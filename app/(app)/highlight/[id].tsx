import React from 'react';
import { OnMedia } from '@/ui';
import { HighlightViewerScreen } from '@/features/highlights/HighlightViewerScreen';

/** Full-screen media: light text and icons in either theme */
export default function Route() {
  return (
    <OnMedia>
      <HighlightViewerScreen />
    </OnMedia>
  );
}
