import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from './Text';
import { Icon, badgeGlyph } from './icons';
import { color, font, space, themedStyles } from './tokens';

export interface BadgeData {
  id: string;
  name: string;
  subtitle?: string | null;
  icon_key: string;
  status: 'pending' | 'verified' | 'rejected';
  tier?: 'visited' | 'regular' | 'insider' | null;
}

interface BadgeProps {
  badge: BadgeData;
  /** `mini` for list rows (medallion only), `shelf` with serif label below. */
  size?: 'mini' | 'shelf';
}

/**
 * Lifestyle badge medallion: violet ring and glyph when verified, a dashed grey outline while pending.
 */
export function Badge({ badge, size = 'shelf' }: BadgeProps) {
  const verified = badge.status === 'verified';
  const d = size === 'mini' ? 28 : 64;
  const r = d / 2;
  const ring = verified ? color.text.primary : color.text.tertiary;

  const medallion = (
    <View style={{ width: d, height: d }}>
      <Svg width={d} height={d}>
        <Circle cx={r} cy={r} r={r - 0.75} fill={verified ? color.fill.secondary : color.bg.raised} stroke={ring} strokeWidth={1.5} />
        {size === 'shelf' ? (
          <Circle
            cx={r}
            cy={r}
            r={r - 5}
            fill="none"
            stroke={verified ? color.text.secondary : color.line.strong}
            strokeWidth={0.5}
            strokeDasharray={verified ? undefined : '2 3'}
          />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Icon name={badgeGlyph(badge.icon_key)} size={size === 'mini' ? 14 : 24} color={ring} />
      </View>
    </View>
  );

  if (size === 'mini') {
    return (
      <View accessible accessibilityLabel={`${badge.name}${verified ? ', verified' : ', pending'}`}>
        {medallion}
      </View>
    );
  }

  return (
    <View
      style={styles.shelfItem}
      accessible
      accessibilityLabel={`${badge.name}${badge.subtitle ? `, ${badge.subtitle}` : ''}${verified ? ', verified' : ', pending verification'}`}
    >
      {medallion}
      <Text style={styles.label} numberOfLines={2} align="center" tone={verified ? 'primary' : 'tertiary'}>
        {badge.name}
      </Text>
      {badge.subtitle ? (
        <Text variant="caption" tone="tertiary" align="center" numberOfLines={1}>
          {badge.subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfItem: {
    width: 96,
    alignItems: 'center',
    gap: space.xs,
  },
  label: {
    fontFamily: font.sansSemiBold,
    fontSize: 13,
    lineHeight: 17,
    marginTop: space.xs,
  },
}));
