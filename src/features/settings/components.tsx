import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Icon, Text, ToggleRow, color, hairline, radius, space, usePressScale, type IconName, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';

/** A titled group of rows on one raised panel, rows split by hairlines (Instagram / iOS settings). */
export function SettingsGroup({ title, footer, children }: { title?: string; footer?: string; children: React.ReactNode }) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {title ? (
        <Text variant="overline" tone="tertiary" style={styles.groupTitle}>
          {title}
        </Text>
      ) : null}
      <View style={styles.panel}>
        {rows.map((row, i) => (
          <View key={i}>
            {i > 0 ? <View style={styles.rule} /> : null}
            {row}
          </View>
        ))}
      </View>
      {footer ? (
        <Text variant="caption" tone="tertiary" style={styles.footer}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export function SettingsRow({
  icon,
  title,
  subtitle,
  value,
  onPress,
  danger,
  badge,
  chevron = true,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  badge?: string;
  chevron?: boolean;
}) {
  const press = usePressScale(0.99);
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        disabled={!onPress}
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel={value ? `${title}, ${value}` : title}
      >
        {icon ? (
          <View style={[styles.iconTile, danger && styles.iconDanger]}>
            <Icon name={icon} size={18} color={danger ? color.state.danger : color.text.primary} />
          </View>
        ) : null}
        <View style={styles.text}>
          <Text variant="bodyMedium" tone={danger ? 'danger' : 'primary'} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" tone="tertiary" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
        {value ? (
          <Text variant="secondary" tone="tertiary" numberOfLines={1} style={styles.value}>
            {value}
          </Text>
        ) : null}
        {chevron && onPress ? <Icon name="chevron" size={15} color={color.text.tertiary} /> : null}
      </Pressable>
    </Animated.View>
  );
}

export function SettingsToggle(props: { title: string; description?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <View style={styles.toggle}>
      <ToggleRow {...props} />
    </View>
  );
}

/** Pick one (radio). */
export function ChoiceList<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string; description?: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
}) {
  return (
    <>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <View key={o.value}>
            {i > 0 ? <View style={styles.rule} /> : null}
            <Pressable
              onPress={() => {
                if (!on) haptics.selection();
                onChange(o.value);
              }}
              style={styles.row}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.label}
            >
              <View style={styles.text}>
                <Text variant="bodyMedium">{o.label}</Text>
                {o.description ? (
                  <Text variant="caption" tone="tertiary">
                    {o.description}
                  </Text>
                ) : null}
              </View>
              <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
            </Pressable>
          </View>
        );
      })}
    </>
  );
}

const styles = themedStyles(() => ({
  group: {
    marginTop: space.xl,
  },
  groupTitle: {
    marginBottom: space.sm,
    marginLeft: space.xs,
  },
  panel: {
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    overflow: 'hidden',
  },
  footer: {
    marginTop: space.sm,
    marginHorizontal: space.xs,
  },
  rule: {
    height: hairline,
    backgroundColor: color.line.subtle,
    marginLeft: space.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
  },
  iconDanger: {
    backgroundColor: color.fill.secondary,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  value: {
    maxWidth: 140,
  },
  badge: {
    paddingHorizontal: space.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: color.accent.primary,
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
    color: color.accent.on,
  },
  toggle: {
    paddingHorizontal: space.lg,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: color.line.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderColor: color.accent.text,
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: color.accent.text,
  },
}));
