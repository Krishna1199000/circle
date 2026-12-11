import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge, Sheet, Text, space, type BadgeData, themedStyles } from '@/ui';

interface Props {
  badges: BadgeData[];
  emptyText?: string;
  action?: React.ReactNode;
}

function tierLabel(tier: BadgeData['tier']) {
  return tier ? tier.charAt(0).toUpperCase() + tier.slice(1) : null;
}

/** The flex: places this person has really been (claude.md §10.3). Tap a badge for details. */
export function BadgeShelf({ badges, emptyText = 'No badges yet.', action }: Props) {
  const [open, setOpen] = useState<BadgeData | null>(null);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text variant="overline" tone="tertiary">
          Badges
        </Text>
        {action}
      </View>
      {badges.length === 0 ? (
        <Text variant="secondary" tone="tertiary">
          {emptyText}
        </Text>
      ) : (
        <View style={styles.grid}>
          {badges.map((b) => (
            <Pressable key={b.id} onPress={() => setOpen(b)} accessibilityRole="button">
              <Badge badge={b} />
            </Pressable>
          ))}
        </View>
      )}

      <Sheet visible={!!open} onClose={() => setOpen(null)}>
        {open ? (
          <View style={styles.detail}>
            <Badge badge={open} />
            <View style={styles.detailText}>
              <Text variant="h2">{open.name}</Text>
              {open.subtitle ? (
                <Text variant="secondary" tone="secondary">
                  {open.subtitle}
                </Text>
              ) : null}
              <Text variant="caption" tone={open.status === 'verified' ? 'primary' : 'tertiary'}>
                {open.status === 'verified'
                  ? ['Verified', tierLabel(open.tier)].filter(Boolean).join('  ·  ')
                  : 'Pending verification'}
              </Text>
            </View>
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.lg,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.sm,
    rowGap: space.xl,
  },
  detail: {
    flexDirection: 'row',
    gap: space.lg,
    alignItems: 'flex-start',
  },
  detailText: {
    flex: 1,
    gap: space.xs,
  },
}));
