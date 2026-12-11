import React from 'react';
import { create } from 'zustand';

/**
 * Worst-case data, development builds only (Emil › break-ui). When on, every piece of text the
 * app draws through `Text` is tripled and every avatar drops its photo, so a screen shows at
 * once how it copes with long names, long venue titles, huge counts and missing images.
 * Release builds never read the switch: `__DEV__` is false there and the store stays off.
 */
export const useStress = create<{ on: boolean; toggle: () => void }>((set) => ({
  on: false,
  toggle: () => set((s) => ({ on: !s.on })),
}));

function stretchOne(node: React.ReactNode): React.ReactNode {
  if (typeof node === 'string') return node.trim() ? `${node} ${node} ${node}` : node;
  if (typeof node === 'number') return node * 1000 + 999;
  return node;
}

export function stretch(children: React.ReactNode): React.ReactNode {
  return Array.isArray(children) ? children.map(stretchOne) : stretchOne(children);
}

/** True only in a development build with the switch on. */
export function useStressOn(): boolean {
  // __DEV__ is a build-time constant, so this hook is either always called or never
  return __DEV__ ? useStress((s) => s.on) : false;
}
