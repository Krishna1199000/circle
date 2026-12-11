import React, { useEffect, useState } from 'react';
import { LayoutChangeEvent, Platform, Pressable, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { AccentFill, GlassFill, Icon, IconName, Text, color, font, glow, isSolidGlass, radius, space, usePressScale, themedStyles, EasedGradient } from '@/ui';
import { haptics } from '@/lib/haptics';
import { useBadgeCounts } from '@/features/notifications/api';

const ICONS: Record<string, { icon: IconName; label: string }> = {
  home: { icon: 'house', label: 'Home' },
  vlogs: { icon: 'film', label: 'Vlogs' },
  explore: { icon: 'explore', label: 'Explore' },
  chats: { icon: 'chats', label: 'Chats' },
  profile: { icon: 'profile', label: 'You' },
};

/** The part of the tab navigator's bar props this bar uses (the swipeable tabs pass more). */
export type TabBarProps = {
  state: { index: number; routes: { key: string; name: string }[] };
  /** The pager's live position (0…n-1, fractional mid-swipe) */
  position?: { addListener: (cb: (s: { value: number }) => void) => string; removeListener: (id: string) => void };
  navigation: {
    emit: (e: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean };
    navigate: (name: string) => void;
  };
};

const BAR_HEIGHT = 64;
const SIDE = space.lg;
const INNER = 6;

const barBottom = (insetBottom: number) => Math.max(insetBottom - space.xs, space.md);

/** Space a tab screen leaves at the bottom so its last row clears the floating bar. */
export function useTabBarInset() {
  const insets = useSafeAreaInsets();
  return barBottom(insets.bottom) + BAR_HEIGHT + space.lg;
}

function Tab({ icon, label, focused, count, onPress }: { icon: IconName; label: string; focused: boolean; count: number; onPress: () => void }) {
  const press = usePressScale(0.94);
  const tint = focused ? color.accent.on : color.text.secondary;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={count ? `${label}, ${count} new` : label}
      style={styles.item}
    >
      <Animated.View style={[styles.inner, press.style]}>
        <View>
          <Icon name={icon} size={23} filled={focused} color={tint} />
          {count > 0 ? (
            <View style={[styles.bubble, focused && styles.bubbleOn]} pointerEvents="none">
              <Text numeric maxFontSizeMultiplier={1.2} style={[styles.bubbleText, focused && styles.bubbleTextOn]}>{count > 9 ? '9+' : count}</Text>
            </View>
          ) : null}
        </View>
        {/* Fixed-height bar: labels scale a little, like the system tab bar; the full label is read by VoiceOver */}
        <Text maxFontSizeMultiplier={1.2} style={[styles.label, { color: tint }]} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** A floating frosted-glass pill. The active tab sits in a violet capsule that simply appears on it (no slide). */
export function TabBar({ state, navigation, position }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  // Follow the swipe itself, so the highlight lands on a tab the moment its page is mostly in view
  const [shown, setShown] = useState(state.index);
  useEffect(() => setShown(state.index), [state.index]);
  useEffect(() => {
    if (!position) return;
    const id = position.addListener(({ value }) => {
      const i = Math.round(value);
      setShown((prev) => (prev === i ? prev : i));
    });
    return () => position.removeListener(id);
  }, [position]);
  const counts = useBadgeCounts().data;
  const badge: Record<string, number> = { home: counts?.requests ?? 0, chats: counts?.messages ?? 0 };
  const count = state.routes.filter((r) => ICONS[r.name]).length;
  const itemW = width > 0 ? (width - INNER * 2) / count : 0;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (Math.abs(w - width) > 0.5) setWidth(w);
  };

  return (
    <>
    {/* Scroll edge: content fades as it reaches the floating bar instead of colliding with it */}
    <EasedGradient
      colors={[color.topFade[1], color.topFade[0]]}
      style={[styles.edge, { height: barBottom(insets.bottom) + BAR_HEIGHT + space.xl }]}
      pointerEvents="none"
    />
    <View style={[styles.wrap, { bottom: barBottom(insets.bottom) }]} pointerEvents="box-none">
      <View style={styles.shadow}>
        <View style={styles.bar} onLayout={onLayout} accessibilityRole="tablist">
          {isSolidGlass() ? null : <BlurView intensity={Platform.OS === 'ios' ? 85 : 60} tint={color.blur} style={styles.fill} />}
          <GlassFill corner={radius.full} strong />
          {itemW ? (
            <View style={[styles.highlight, { width: itemW, left: INNER + shown * itemW }]}>
              <AccentFill corner={radius.full} />
            </View>
          ) : null}
          {state.routes.map((route, index) => {
            const meta = ICONS[route.name];
            if (!meta) return null;
            const focused = shown === index;
            const onPress = () => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (state.index !== index && !event.defaultPrevented) {
                setShown(index);
                haptics.selection();
                navigation.navigate(route.name);
              }
            };
            return <Tab key={route.key} icon={meta.icon} label={meta.label} focused={focused} count={badge[route.name] ?? 0} onPress={onPress} />;
          })}
        </View>
      </View>
    </View>
    </>
  );
}

const styles = themedStyles(() => ({
  edge: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  wrap: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
  },
  shadow: {
    borderRadius: radius.full,
    shadowColor: color.accent.deep,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  bar: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: INNER,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: color.glassLine,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  highlight: {
    position: 'absolute',
    top: INNER,
    height: BAR_HEIGHT - INNER * 2,
    borderRadius: radius.full,
    ...glow('soft'),
  },
  item: {
    flex: 1,
    height: '100%',
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  label: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 13,
  },
  bubble: {
    position: 'absolute',
    top: -space.xs,
    right: -space.md,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.primary,
  },
  bubbleOn: {
    backgroundColor: color.accent.on,
  },
  bubbleText: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 13,
    color: color.accent.on,
  },
  bubbleTextOn: {
    color: color.accent.primary,
  },
}));
