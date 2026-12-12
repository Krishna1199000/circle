import React, { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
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

const BAR_HEIGHT = 58;

/** Space a tab screen leaves at the bottom so its last row clears the bar. */
export function useTabBarInset() {
  const insets = useSafeAreaInsets();
  return BAR_HEIGHT + Math.max(insets.bottom, space.sm) + space.lg;
}

function Tab({ icon, label, focused, count, dot, onPress }: { icon: IconName; label: string; focused: boolean; count: number; dot?: boolean; onPress: () => void }) {
  const press = usePressScale(0.92);
  const tint = focused ? color.accent.text : color.text.secondary;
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
          <Icon name={icon} size={25} filled={focused} color={focused ? color.accent.primary : color.text.secondary} />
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
        <Text maxFontSizeMultiplier={1.2} style={[styles.label, { color: tint }, focused && styles.labelOn]} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** The centre "+": everything you can make, in one sheet. */
function CreateButton() {
  const router = useRouter();
  const press = usePressScale(0.9);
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
            <Icon name="plus" size={24} color={color.accent.primary} />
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
 * Full-width bar pinned to the bottom, like iOS: Home · Discover · + · Inbox · Profile. Icons with
 * labels; the active tab is filled in the accent colour. Pages still swipe left and right.
 */
export function TabBar({ state, navigation, position }: TabBarProps) {
  const insets = useSafeAreaInsets();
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

  const tabs = state.routes.map((route, index) => {
    const meta = ICONS[route.name];
    if (!meta) return null;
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
  const half = Math.ceil(tabs.length / 2);

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]} accessibilityRole="tablist">
      {isSolidGlass() ? null : <BlurView intensity={Platform.OS === 'ios' ? 80 : 50} tint={color.blur} style={styles.fill} />}
      <View style={[styles.fill, styles.tint]} />
      <View style={styles.row}>
        {tabs.slice(0, half)}
        <CreateButton />
        {tabs.slice(half)}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: hairline,
    borderTopColor: color.line.subtle,
    overflow: 'hidden',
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
  row: {
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  item: {
    flex: 1,
    height: '100%',
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    fontFamily: font.sansMedium,
    fontSize: 11,
    lineHeight: 13,
  },
  labelOn: {
    fontFamily: font.sansBold,
  },
  plus: {
    width: 52,
    height: 42,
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
