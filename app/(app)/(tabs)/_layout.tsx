import React from 'react';
import { View } from 'react-native';
import { TopTabs } from 'expo-router/js-top-tabs';
import { color } from '@/ui';
import { TabBar, type TabBarProps } from '@/features/navigation/TabBar';

/**
 * Home · Explore · Discover · Inbox · Profile, as swipeable pages: swipe left for the next tab, right
 * for the previous one. Tapping a tab jumps straight there (no slide). Pages mount the first time
 * they're opened, then stay mounted; media inside pauses when its page isn't focused. Explore is the
 * feed (your circle's posts, everyone's grid, memes); Discover is going out (events, places).
 */
export default function TabsLayout() {
  return (
    <TopTabs
      tabBarPosition="bottom"
      tabBar={(props: TabBarProps) => <TabBar {...props} />}
      style={{ backgroundColor: color.bg.canvas }}
      screenOptions={{
        lazy: true,
        lazyPlaceholder: () => <View style={{ flex: 1, backgroundColor: color.bg.canvas }} />,
        animationEnabled: false,
        swipeEnabled: true,
        sceneStyle: { backgroundColor: color.bg.canvas },
      }}
    >
      <TopTabs.Screen name="home" />
      <TopTabs.Screen name="feed" />
      <TopTabs.Screen name="explore" />
      <TopTabs.Screen name="chats" />
      <TopTabs.Screen name="profile" />
    </TopTabs>
  );
}
