import React, { createContext, useContext } from 'react';
import { View, type ViewProps } from 'react-native';

const OnMediaCtx = createContext(false);

/**
 * Marks a subtree as sitting on photos or video (camera, live, players, pills over images).
 * Text, icons and icon buttons inside default to the always-light media colours, so they stay
 * readable in the day theme too.
 */
export function OnMedia({ children }: { children: React.ReactNode }) {
  return <OnMediaCtx.Provider value>{children}</OnMediaCtx.Provider>;
}

export const useOnMedia = () => useContext(OnMediaCtx);

/** A View whose contents sit on media (e.g. a duration pill over a thumbnail) */
export function MediaView(props: ViewProps) {
  return (
    <OnMedia>
      <View {...props} />
    </OnMedia>
  );
}
