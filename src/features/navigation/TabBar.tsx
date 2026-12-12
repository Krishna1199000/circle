import React, { useEffect, useState } from 'react';
import { Platform, Pressable, View, type LayoutChangeEvent } from 'react-native';
import { BlurView } from 'expo-blur';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { ActionSheet, Icon, IconName, color, hairline, isSolidGlass, radius, space, usePressScale, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { useBadgeCounts } from '@/features/notifications/api';
import { useOwnProfile } from '@/features/auth/session';
import { usePhotos } from '@/features/onboarding/api';
import { PersonAvatar } from '@/features/media/PersonAvatar';

const ICONS: Record<string, { icon: IconName; label: string }> = {
  home: { icon: 'house', label: 'Home' },
  explore: { icon: 'search', label: 'Discover' },
  chats: { icon: 'send', label: 'Inbox' },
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

const BAR_HEIGHT = 60;
const SIDE = space.lg;
const SPRING = { damping: 20, stiffness: 180, mass: 0.9 };

/** Space a tab screen leaves at the bottom so its last row clears the floating bar. */
export function useTabBarInset() {
  const insets = useSafeAreaInsets();
  return BAR_HEIGHT + Math.max(insets.bottom, space.sm) + space.sm + space.lg;
}

function Tab({ icon, label, focused, dot, avatar, onPress }: { icon: IconName; label: string; focused: boolean; dot: boolean; avatar?: React.ReactNode; onPress: () => void }) {
  const press = usePressScale(0.88);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={dot ? `${label}, new` : label}
      style={styles.item}
    >
      <Animated.View style={[styles.inner, press.style]}>
        <View>
          {avatar ?? <Icon name={icon} size={26} filled={focused} color={color.text.primary} />}
          {dot ? <View style={styles.dot} pointerEvents="none" /> : null}
        </View>
      </Animated.View>
    </Pressable>
  );
}

/** The "+": everything you can make, in one sheet. */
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
            <Icon name="plus" size={20} color={color.text.primary} />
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

function MeAvatar({ focused }: { focused: boolean }) {
  const me = useOwnProfile();
  const photos = usePhotos();
  return (
    <View style={[styles.me, focused && styles.meOn]}>
      <PersonAvatar photo={photos.data?.[0]?.storage_path} initial={me.data?.first_name?.slice(0, 1) ?? 'Y'} size={26} />
    </View>
  );
}

/**
 * A floating glass capsule, like Instagram's: Home · Discover · + · Inbox · you. Icons only; a soft
 * bubble sits behind the open tab and glides to the next one. Pages still swipe left and right.
 */
export function TabBar({ state, navigation, position }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  // Follow the swipe itself, so the bubble lands on a tab the moment its page is mostly in view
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
  const badge: Record<string, number> = { home: counts?.requests ?? 0, chats: counts?.messages ?? 0, profile: 0 };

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
  const bubble = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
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
      <Tab
        key={route.key}
        icon={meta.icon}
        label={meta.label}
        focused={shown === index}
        dot={(badge[route.name] ?? 0) > 0}
        avatar={route.name === 'profile' ? <MeAvatar focused={shown === index} /> : undefined}
        onPress={onPress}
      />
    );
  });

  return (
    <View style={[styles.wrap, { bottom: Math.max(insets.bottom, space.sm) + space.xs }]} pointerEvents="box-none">
      <View style={styles.bar} accessibilityRole="tablist">
        {isSolidGlass() ? null : <BlurView intensity={Platform.OS === 'ios' ? 60 : 40} tint={color.blur} style={styles.fill} />}
        <View style={[styles.fill, styles.tint]} />
        <View style={styles.row} onLayout={onLayout}>
          {slotW ? <Animated.View pointerEvents="none" style={[styles.bubble, { width: slotW - space.xs * 2 }, bubble]} /> : null}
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
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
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
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.xs,
  },
  bubble: {
    position: 'absolute',
    left: space.xs * 2,
    top: space.xs + 2,
    bottom: space.xs + 2,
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
  },
  plus: {
    width: 28,
    height: 28,
    borderRadius: radius.xs,
    borderWidth: 2,
    borderColor: color.text.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  me: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  meOn: {
    borderColor: color.text.primary,
  },
  dot: {
    position: 'absolute',
    bottom: -2,
    right: -3,
    width: 9,
    height: 9,
    borderRadius: radius.full,
    backgroundColor: color.state.danger,
    borderWidth: 1.5,
    borderColor: color.bg.raised,
  },
}));
