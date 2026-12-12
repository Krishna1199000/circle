import React, { useEffect, useState } from 'react';
import { Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { ActionSheet, Icon, IconName, Text, color, font, hairline, isSolidGlass, radius, space, usePressScale, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { useBadgeCounts } from '@/features/notifications/api';

const ICONS: Record<string, { icon: IconName; label: string }> = {
  home: { icon: 'house', label: 'Home' },
  explore: { icon: 'search', label: 'Discover' },
  chats: { icon: 'chat', label: 'Inbox' },
  profile: { icon: 'profile', label: 'Profile' },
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

const BAR_HEIGHT = 62;
const SIDE = space.md;
const SPRING = { damping: 20, stiffness: 180, mass: 0.9 };

/** Space a tab screen leaves at the bottom so its last row clears the floating bar. */
export function useTabBarInset() {
  const insets = useSafeAreaInsets();
  return BAR_HEIGHT + Math.max(insets.bottom, space.sm) + space.xs + space.lg;
}

function Tab({ icon, label, focused, count, dot, onPress }: { icon: IconName; label: string; focused: boolean; count: number; dot?: boolean; onPress: () => void }) {
  const press = usePressScale(0.9);
  const tint = focused ? color.accent.primary : color.text.secondary;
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
          {count > 0 && !dot ? (
            <View style={styles.bubble} pointerEvents="none">
              <Text numeric maxFontSizeMultiplier={1.2} style={styles.bubbleText}>
                {count > 9 ? '9+' : count}
              </Text>
            </View>
          ) : null}
          {count > 0 && dot ? <View style={styles.dot} pointerEvents="none" /> : null}
        </View>
        {/* Fixed-height bar: labels scale a little, like the system tab bar; the full label is read by VoiceOver */}
        <Text maxFontSizeMultiplier={1.15} style={[styles.label, { color: tint }, focused && styles.labelOn]} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** The centre "+": everything you can make, in one sheet. */
function CreateButton() {
  const router = useRouter();
  const press = usePressScale(0.88);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => {
          haptics.light();
          setOpen(true);
        }}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="button"
        accessibilityLabel="Create"
        style={styles.item}
      >
        <Animated.View style={[styles.inner, press.style]}>
          <View style={styles.plus}>
            <Icon name="plus" size={22} color={color.accent.primary} />
          </View>
        </Animated.View>
      </Pressable>
      <ActionSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="Create"
        actions={[
          { label: 'Story', icon: 'camera', onPress: () => router.push('/camera') },
          { label: 'Upload a vlog', icon: 'film', onPress: () => router.push('/vlogs/upload') },
          { label: 'Go live', icon: 'live', onPress: () => router.push('/vlogs/go-live') },
          { label: 'Make a meme', icon: 'meme', onPress: () => router.push('/memes/create') },
          { label: 'Host a party', icon: 'confetti', onPress: () => router.push('/host') },
        ]}
      />
    </>
  );
}

/**
 * A floating frosted capsule, like iOS: Home · Discover · + · Inbox · Profile, icons with labels.
 * The page shows softly through it; a pill sits behind the open tab and glides to the next one.
 * Pages still swipe left and right.
 */
export function TabBar({ state, navigation, position }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  // Follow the swipe itself, so the pill lands on a tab the moment its page is mostly in view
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

  const routes = state.routes.filter((r) => ICONS[r.name]);
  const half = Math.ceil(routes.length / 2);
  const slots = routes.length + 1;
  // The + sits in the middle, so tabs after it move one slot right
  const slotOf = (i: number) => (i < half ? i : i + 1);

  const [slotW, setSlotW] = useState(0);
  const x = useSharedValue(0);
  useEffect(() => {
    if (!slotW) return;
    const to = slotOf(shown) * slotW;
    x.value = reduce ? to : withSpring(to, SPRING);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- slotOf only depends on `half`
  }, [shown, slotW, reduce, half]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (e: LayoutChangeEvent) => setSlotW(e.nativeEvent.layout.width / slots);

  const tabs = routes.map((route) => {
    const index = state.routes.indexOf(route);
    const meta = ICONS[route.name];
    const onPress = () => {
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (state.index !== index && !event.defaultPrevented) {
        setShown(index);
        haptics.selection();
        navigation.navigate(route.name);
      }
    };
    return (
      <Tab key={route.key} icon={meta.icon} label={meta.label} focused={shown === index} count={badge[route.name] ?? 0} dot={route.name === 'chats'} onPress={onPress} />
    );
  });

  const solid = isSolidGlass();
  return (
    <View style={[styles.wrap, { bottom: Math.max(insets.bottom, space.sm) + space.xs }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {solid ? null : <BlurView intensity={Platform.OS === 'ios' ? 50 : 32} tint={color.blur} style={styles.fill} />}
        {/* A light wash, not a solid fill: the page underneath still shows through */}
        <View style={[styles.fill, styles.tint, !solid && styles.tintSoft]} />
        <View style={[styles.fill, styles.sheen]} />
        <View style={styles.row} onLayout={onLayout}>
          {slotW ? <Animated.View pointerEvents="none" style={[styles.pill, { width: slotW - space.xs }, pill]} /> : null}
          {tabs.slice(0, half)}
          <CreateButton />
          {tabs.slice(half)}
        </View>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    position: 'absolute',
    left: SIDE,
    right: SIDE,
  },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: radius.full,
    borderWidth: hairline,
    borderColor: color.glassLine,
    overflow: 'hidden',
    shadowColor: color.shadow,
    shadowOpacity: 0.16,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  tint: {
    backgroundColor: color.glass,
  },
  tintSoft: {
    opacity: 0.55,
  },
  // The bright top edge iOS glass has
  sheen: {
    borderRadius: radius.full,
    borderTopWidth: 1,
    borderColor: color.glassSheen,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.xs,
  },
  pill: {
    position: 'absolute',
    left: space.xs + space.xs / 2,
    top: space.xs + 1,
    bottom: space.xs + 1,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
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
    fontFamily: font.sansMedium,
    fontSize: 10.5,
    lineHeight: 13,
  },
  labelOn: {
    fontFamily: font.sansBold,
  },
  plus: {
    width: 44,
    height: 36,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.accent.soft,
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
    backgroundColor: color.state.danger,
  },
  bubbleText: {
    fontFamily: font.sansBold,
    fontSize: 11,
    lineHeight: 13,
    color: color.text.inverse,
  },
  dot: {
    position: 'absolute',
    top: -1,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: radius.full,
    backgroundColor: color.state.danger,
    borderWidth: 1.5,
    borderColor: color.bg.raised,
  },
}));
