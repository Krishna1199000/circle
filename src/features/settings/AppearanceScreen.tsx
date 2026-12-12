import React from 'react';
import { Pressable, View } from 'react-native';
import { Header, Icon, Screen, Text, color, radius, space, useTheme, type ThemeMode, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';

/** Fixed swatches for the previews: they show each theme, whichever one is active. */
const SWATCH = {
  dark: { bg: '#000000', card: '#1C1C1E', line: '#48484A', ink: '#FFFFFF' },
  light: { bg: '#F7F3EE', card: '#FFFFFF', line: '#D6CBBF', ink: '#15110E' },
};

function Phone({ kind }: { kind: 'dark' | 'light' | 'system' }) {
  const half = (k: 'dark' | 'light') => {
    const s = SWATCH[k];
    return (
      <View style={[styles.screen, { backgroundColor: s.bg }]}>
        <View style={[styles.bar, { backgroundColor: s.ink, width: '46%' }]} />
        <View style={[styles.card, { backgroundColor: s.card }]}>
          <View style={[styles.cardImg, { backgroundColor: s.line }]} />
        </View>
        <View style={[styles.pill, { backgroundColor: color.accent.primary }]} />
      </View>
    );
  };
  if (kind !== 'system') return <View style={styles.phone}>{half(kind)}</View>;
  return (
    <View style={[styles.phone, styles.split]}>
      <View style={styles.splitHalf}>{half('light')}</View>
      <View style={styles.splitHalf}>{half('dark')}</View>
    </View>
  );
}

const OPTIONS: { value: ThemeMode; label: string; caption: string; icon: 'contrast' | 'sun' | 'moon' }[] = [
  { value: 'system', label: 'Auto', caption: 'follows your phone', icon: 'contrast' },
  { value: 'light', label: 'Day', caption: 'bright and clean', icon: 'sun' },
  { value: 'dark', label: 'Night', caption: 'easy on the eyes', icon: 'moon' },
];

/** Appearance: Auto (follow the phone), Day or Night. */
export function AppearanceScreen() {
  const { mode, setMode } = useTheme();
  return (
    <Screen scroll>
      <Header back overline="Settings" title="Appearance" />
      <View style={styles.row}>
        {OPTIONS.map((o) => {
          const on = mode === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => {
                if (on) return;
                haptics.selection();
                setMode(o.value);
              }}
              style={[styles.option, on && styles.optionOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={o.label}
            >
              <Phone kind={o.value === 'system' ? 'system' : o.value} />
              <View style={styles.label}>
                <Icon name={o.icon} size={16} color={on ? color.accent.text : color.text.secondary} />
                <Text variant="bodyMedium">{o.label}</Text>
              </View>
              <Text variant="caption" tone="tertiary" align="center">
                {o.caption}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" tone="tertiary" style={styles.note}>
        Stories, live streams and the camera stay dark either way, so photos look right.
      </Text>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: 'row',
    gap: space.sm,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    gap: space.xs,
    padding: space.sm,
    paddingBottom: space.md,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: color.bg.raised,
  },
  optionOn: {
    borderColor: color.accent.text,
  },
  phone: {
    width: '100%',
    aspectRatio: 0.62,
    borderRadius: radius.sm,
    overflow: 'hidden',
    marginBottom: space.sm,
  },
  split: {
    flexDirection: 'row',
  },
  splitHalf: {
    flex: 1,
    overflow: 'hidden',
  },
  screen: {
    flex: 1,
    padding: space.sm,
    gap: space.sm,
  },
  bar: {
    height: 6,
    borderRadius: 3,
  },
  card: {
    flex: 1,
    borderRadius: 6,
    padding: 4,
  },
  cardImg: {
    height: '55%',
    borderRadius: 4,
  },
  pill: {
    height: 10,
    borderRadius: 5,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  note: {
    marginTop: space.xl,
  },
}));
