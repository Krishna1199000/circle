import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './Text';
import { color, font, radius, space, themedStyles } from './tokens';
import { haptics } from '@/lib/haptics';

interface SegmentedProps<T extends string> {
  items: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}

const PAD = 4;

/** A soft track; the active segment is an ink pill. Switches instantly (no gliding). */
export function Segmented<T extends string>({ items, value, onChange }: SegmentedProps<T>) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      {items.map((item) => {
        const on = item.value === value;
        return (
          <Pressable
            key={item.value}
            onPress={() => {
              if (!on) haptics.selection();
              onChange(item.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.item, on && styles.itemOn]}
          >
            <Text variant="secondaryMedium" tone={on ? 'inverse' : 'secondary'} numberOfLines={1}>
              {item.label}
            </Text>
            {item.count ? (
              <View style={[styles.count, on && styles.countOn]}>
                <Text style={styles.countText} tone="onAccent">
                  {item.count > 99 ? '99+' : item.count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => ({
  track: {
    flexDirection: 'row',
    padding: PAD,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
  },
  item: {
    flex: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs + 2,
    paddingHorizontal: space.sm,
    borderRadius: radius.full,
  },
  itemOn: {
    backgroundColor: color.text.primary,
  },
  count: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  countOn: {
    backgroundColor: color.accent.primary,
  },
  countText: {
    fontFamily: font.display,
    fontSize: 10,
    lineHeight: 12,
  },
}));
