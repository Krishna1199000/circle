import React from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
import { Text } from './Text';
import { Icon, type IconName } from './icons';
import { usePressScale } from './motion';
import { color, hairline, isSolidGlass, radius, space, themedStyles } from './tokens';

/** Frosted glass over artwork or the canvas: blurred, tinted, light washing in from the top-left, a thin bright edge. */
export function GlassSurface({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.surface, style]}>
      {isSolidGlass() ? null : <BlurView intensity={Platform.OS === 'ios' ? 75 : 50} tint={color.blur} style={StyleSheet.absoluteFill} />}
      <View style={[StyleSheet.absoluteFill, styles.tint]} />
      <LinearGradient colors={[color.glassSheen, 'rgba(255, 255, 255, 0)']} locations={[0, 0.7]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {children}
    </View>
  );
}

/**
 * A glass card with an optional header: icon tile, title, subtitle, a hairline, then the body.
 * Headers read like iCloud's "Guest List · 1 Going".
 */
export function GlassCard({
  icon,
  iconNode,
  title,
  subtitle,
  right,
  children,
  style,
  bodyStyle,
}: {
  icon?: IconName;
  iconNode?: React.ReactNode;
  title?: string;
  subtitle?: string;
  right?: React.ReactNode;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
}) {
  return (
    <GlassSurface style={style}>
      {title ? (
        <>
          <View style={styles.header}>
            {iconNode ?? (icon ? (
              <View style={styles.iconTile}>
                <Icon name={icon} size={17} />
              </View>
            ) : null)}
            <View style={styles.flex}>
              <Text variant="secondaryMedium" numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {right}
          </View>
          {children ? <View style={styles.rule} /> : null}
        </>
      ) : null}
      {children ? <View style={[styles.body, bodyStyle]}>{children}</View> : null}
    </GlassSurface>
  );
}

/** Round frosted icon button for use over photos (back, share). */
export function GlassIconButton({ name, onPress, accessibilityLabel, size = 40 }: { name: IconName; onPress: () => void; accessibilityLabel: string; size?: number }) {
  const press = usePressScale(0.94);
  return (
    <Animated.View style={press.style}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={accessibilityLabel} hitSlop={space.xs}>
        <GlassSurface style={[styles.round, { width: size, height: size, borderRadius: size / 2 }]}>
          <View style={styles.roundInner}>
            <Icon name={name} size={size * 0.48} />
          </View>
        </GlassSurface>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  surface: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  tint: {
    backgroundColor: color.glassCard,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.fill.highlight,
  },
  rule: {
    height: hairline,
    backgroundColor: color.glassLine,
  },
  body: {
    padding: space.lg,
  },
  round: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundInner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
