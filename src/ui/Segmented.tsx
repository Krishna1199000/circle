import React from 'react';
import { Pressable, View } from 'react-native';
import { Text } from './Text';
import { AccentFill, GlassFill, glow } from './Liquid';
import { color, font, radius, space, themedStyles } from './tokens';
import { haptics } from '@/lib/haptics';

interface SegmentedProps<T extends string> {
  items: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (value: T) => void;
}

const PAD = 4;

/** A frosted track; the active segment is solid violet. Switches instantly (no gliding). */
export function Segmented<T extends string>({ items, value, onChange }: SegmentedProps<T>) {
  return (
    <View style={styles.track} accessibilityRole="tablist">
      <GlassFill corner={radius.full} />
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
            {on ? <AccentFill corner={radius.full} /> : null}
            <Text variant="secondaryMedium" tone={on ? 'onAccent' : 'secondary'} numberOfLines={1}>
              {item.label}
            </Text>
            {item.count ? (
              <View style={[styles.count, on && styles.countOn]}>
                <Text style={styles.countText} tone="onAccent" numeric maxFontSizeMultiplier={1.2}>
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
  itemOn: glow('soft'),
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
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
  },
  countText: {
    fontFamily: font.display,
    fontSize: 11,
    lineHeight: 13,
  },
}));
