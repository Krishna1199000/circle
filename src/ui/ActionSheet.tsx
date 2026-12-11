import React from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from './Sheet';
import { Text } from './Text';
import { Icon, type IconName } from './icons';
import { color, hairline, radius, space, themedStyles } from './tokens';

export interface SheetAction {
  label: string;
  icon?: IconName;
  onPress: () => void;
  /** Shown in red. Irreversible actions should still confirm (lib/confirm) after this. */
  destructive?: boolean;
}

/**
 * Apple's action sheet: a short list of things you can do to one item, opened by a long press.
 * Each action says exactly what happens, destructive ones are red and sit last, and there is
 * always a Cancel.
 */
export function ActionSheet({
  visible,
  onClose,
  title,
  actions,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  actions: SheetAction[];
}) {
  const ordered = [...actions.filter((a) => !a.destructive), ...actions.filter((a) => a.destructive)];
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.group}>
        {ordered.map((a, i) => (
          <Pressable
            key={a.label}
            onPress={() => {
              onClose();
              a.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={({ pressed }) => [styles.row, i > 0 && styles.divided, pressed && styles.pressed]}
          >
            {a.icon ? <Icon name={a.icon} size={20} color={a.destructive ? color.state.danger : color.text.primary} /> : null}
            <Text variant="bodyMedium" tone={a.destructive ? 'danger' : 'primary'}>
              {a.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Cancel"
        style={({ pressed }) => [styles.group, styles.row, styles.cancel, pressed && styles.pressed]}
      >
        <Text variant="bodyMedium" align="center" style={styles.flex}>
          Cancel
        </Text>
      </Pressable>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  group: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
  },
  divided: {
    borderTopWidth: hairline,
    borderTopColor: color.line.subtle,
  },
  pressed: {
    backgroundColor: color.fill.highlight,
  },
  cancel: {
    marginTop: space.sm,
  },
}));
