import React from 'react';
import { Pressable, View } from 'react-native';
import { create } from 'zustand';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { color, hairline, radius, space, themedStyles } from './tokens';
import { haptics } from '@/lib/haptics';

interface Ask {
  title: string;
  body: string;
  action: string;
  resolve: (ok: boolean) => void;
}

const useAsk = create<{ ask: Ask | null; open: boolean }>(() => ({ ask: null, open: false }));

/**
 * Ask before something destructive, in the app's own sheet (never the browser's "this site says"
 * box or a system alert): title, one line saying what happens, a red action and Cancel.
 * Resolves true only when the red action is tapped.
 */
export function askConfirm(title: string, body: string, action = 'Delete'): Promise<boolean> {
  return new Promise((resolve) => {
    // A question still open is answered "no" before the new one replaces it
    useAsk.getState().ask?.resolve(false);
    useAsk.setState({ ask: { title, body, action, resolve }, open: true });
  });
}

function answer(ok: boolean) {
  const { ask, open } = useAsk.getState();
  if (!open || !ask) return;
  // Close first; the sheet keeps the text while it slides away
  useAsk.setState({ open: false });
  ask.resolve(ok);
}

/** Mounted once at the root, next to the toasts. */
export function ConfirmHost() {
  const { ask, open } = useAsk();
  return (
    <Sheet visible={open} onClose={() => answer(false)}>
      {ask ? (
        <View style={styles.wrap}>
          <View style={styles.copy}>
            <Text variant="h2" align="center">
              {ask.title}
            </Text>
            {ask.body ? (
              <Text variant="secondary" tone="secondary" align="center">
                {ask.body}
              </Text>
            ) : null}
          </View>
          <View style={styles.group}>
            <Pressable
              onPress={() => {
                haptics.warning();
                answer(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={ask.action}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <Text variant="bodyMedium" tone="danger" align="center">
                {ask.action}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => answer(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={({ pressed }) => [styles.row, styles.divided, pressed && styles.pressed]}
            >
              <Text variant="bodyMedium" align="center">
                Cancel
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.xl,
    paddingTop: space.sm,
  },
  copy: {
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  group: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  row: {
    minHeight: 56,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  divided: {
    borderTopWidth: hairline,
    borderTopColor: color.line.subtle,
  },
  pressed: {
    backgroundColor: color.fill.highlight,
  },
}));
