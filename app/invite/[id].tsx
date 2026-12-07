import React from 'react';
import { Canvas } from '@/ui';
import { PublicInviteScreen } from '@/features/explore/PublicInviteScreen';

/** Outside the app's stacks, so it brings its own lit canvas. */
export default function InviteRoute() {
  return (
    <Canvas>
      <PublicInviteScreen />
    </Canvas>
  );
}
