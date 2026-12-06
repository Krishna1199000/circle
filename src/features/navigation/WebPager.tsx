import React from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';
// react-native-tab-view's own web pager. It isn't exported, so metro.config.js maps this name to it.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PanResponderAdapter } = require('circle/tab-view-pan-adapter') as {
  PanResponderAdapter: React.ComponentType<Record<string, unknown>>;
};

/** True when the touch began inside something that scrolls sideways (a rail of cards, chips…). */
function startsInHorizontalScroller(e: GestureResponderEvent): boolean {
  // On web the responder event carries the DOM node the touch started on.
  let el = (e.nativeEvent as unknown as { target?: Element | null }).target ?? null;
  while (el && el !== document.body) {
    if (el instanceof HTMLElement) {
      const overflowX = getComputedStyle(el).overflowX;
      if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) return true;
    }
    el = el.parentElement;
  }
  return false;
}

/**
 * Web only (swapped in for the library's Pager by metro.config.js). The library's pager grabs every
 * sideways drag, so on a phone browser dragging a rail of cards would flip the whole tab. This wrapper
 * claims those drags first and does nothing with them: the rail scrolls natively, the tab stays put.
 * Drags anywhere else still swipe between tabs. On iOS/Android the native pager already lets inner
 * horizontal scrollers win, so this file isn't used there.
 */
export function Pager(props: Record<string, unknown>) {
  return (
    <View style={styles.fill} onMoveShouldSetResponderCapture={startsInHorizontalScroller} onResponderTerminationRequest={() => true}>
      <PanResponderAdapter {...props} />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
