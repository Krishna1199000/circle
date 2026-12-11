import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Avatar, Badge, Text, space, usePressScale, type BadgeData, themedStyles } from '@/ui';
import type { RequestState } from '@/types/models';
import { PersonAvatar } from '@/features/media/PersonAvatar';
import { firstGrapheme } from '@/lib/initial';

interface PersonRowProps {
  name: string;
  isInitial: boolean;
  age: number | null;
  badges: BadgeData[];
  compatibility: number;
  meta?: string | null;
  live?: boolean;
  requestState?: RequestState;
  photo?: string | null;
  onPress: () => void;
}

/** One person, before connection: initial (or first name at a venue), age, vibe, distance, top badges. */
export function PersonRow({
  name,
  isInitial,
  age,
  badges,
  compatibility,
  meta,
  live,
  requestState,
  photo,
  onPress,
}: PersonRowProps) {
  const press = usePressScale(0.99);
  const rest = [meta, requestState === 'sent' ? 'Request sent' : null].filter(Boolean).join('  ·  ');
  const details = [`${compatibility}% vibe`, rest, requestState === 'received' ? 'Wants to connect' : null].filter(Boolean).join('  ·  ');

  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${isInitial ? `Someone, initial ${name}` : name}${age ? `, ${age}` : ''}. ${details}`}
        style={styles.row}
      >
        <PersonAvatar size={56} initial={name} photo={photo} live={live} />
        <View style={styles.text}>
          {/* A long name gives way; the age never does */}
          <View style={styles.nameLine}>
            <Text variant="h2" numberOfLines={1} style={styles.name}>
              {isInitial ? firstGrapheme(name) : name}
            </Text>
            {age ? (
              <Text variant="h2" tone="secondary" style={styles.age}>{`, ${age}`}</Text>
            ) : null}
          </View>
          <Text variant="caption" tone="tertiary" numberOfLines={1}>
            <Text variant="caption" tone="live">{`${compatibility}% vibe`}</Text>
            {rest ? `  ·  ${rest}` : ''}
            {requestState === 'received' ? <Text variant="caption" tone="primary">{'  ·  Wants to connect'}</Text> : null}
          </Text>
        </View>
        {badges.length > 0 ? (
          <View style={styles.badges}>
            {badges.slice(0, 3).map((b) => (
              <Badge key={b.id} badge={b} size="mini" />
            ))}
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.lg,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: space.xs,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  name: {
    flexShrink: 1,
  },
  age: {
    flexShrink: 0,
  },
  badges: {
    flexDirection: 'row',
    gap: space.xs,
  },
}));
