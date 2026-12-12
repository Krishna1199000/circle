import React from 'react';
import { Pressable, StyleProp, View, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Text } from './Text';
import { Spinner } from './Spinner';
import { usePressScale } from './motion';
import { AccentFill, GlassFill, glow } from './Liquid';
import { color, radius, space, themedStyles } from './tokens';
import { useOnMedia } from './surface';
import { haptics } from '@/lib/haptics';

type Variant = 'primary' | 'brand' | 'secondary' | 'ghost';

interface ButtonProps {
  title: string;
  onPress: () => void;
  /**
   * primary / brand = solid violet with a soft glow (send, join, pay, continue).
   * secondary = frosted glass. ghost = text only. One primary or brand button per screen.
   */
  variant?: Variant;
  size?: 'lg' | 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  loading = false,
  disabled = false,
  icon,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const press = usePressScale(0.97);
  const onMedia = useOnMedia();
  const inactive = disabled || loading;

  const handlePress = () => {
    if (inactive) return;
    if (variant === 'primary' || variant === 'brand') haptics.light();
    onPress();
  };

  const solid = variant === 'primary' || variant === 'brand';
  const labelTone = disabled ? 'tertiary' : solid ? 'onAccent' : variant === 'ghost' ? 'secondary' : 'primary';

  return (
    <Animated.View style={[press.style, style]}>
      <Pressable
        onPress={handlePress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        // The small size is 34pt tall: reach the 44pt touch minimum without growing it
        hitSlop={size === 'sm' ? 5 : undefined}
        pressRetentionOffset={16}
        disabled={inactive}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        accessibilityState={{ disabled: inactive, busy: loading }}
        style={[
          styles.base,
          size === 'lg' ? styles.lg : size === 'md' ? styles.md : styles.sm,
          solid && (disabled ? styles.disabled : styles.solid),
          variant === 'ghost' && styles.ghost,
        ]}
      >
        {solid && !disabled ? <AccentFill corner={radius.full} /> : null}
        {variant === 'secondary' ? (
          // Over photos and video the frosted white pill would swallow the light label: use the media dim instead
          onMedia ? <View pointerEvents="none" style={styles.mediaFill} /> : <GlassFill corner={radius.full} />
        ) : null}
        {/* The label stays in place (hidden) while loading, so the button keeps its width */}
        <View style={[styles.content, loading && styles.hidden]}>
          {icon}
          <Text variant="button" tone={labelTone} style={size === 'sm' ? styles.smLabel : undefined}>
            {title}
          </Text>
        </View>
        {loading ? (
          <View style={styles.spinner} pointerEvents="none">
            <Spinner size={20} tint={solid ? color.accent.on : color.text.primary} />
          </View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  base: {
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  lg: {
    minHeight: 54,
  },
  md: {
    minHeight: 44,
    paddingHorizontal: space.lg + space.xs,
  },
  sm: {
    minHeight: 34,
    paddingHorizontal: space.md + space.xs,
  },
  smLabel: {
    fontSize: 13,
    lineHeight: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  hidden: {
    opacity: 0,
  },
  spinner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solid: glow(),
  disabled: {
    backgroundColor: color.fill.secondary,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  mediaFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius.full,
    backgroundColor: color.media.scrim,
    borderWidth: 1,
    borderColor: color.line.onPhoto,
  },
}));
