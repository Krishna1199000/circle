import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { IconButton, LoadingView, OnMedia, Text, color, font, space, themedStyles } from '@/ui';
import { MemePager } from '@/features/memes/MemePager';
import { useMemesOrDemo } from './api';

/** Memes from Explore: one per screen, swipe up for the next, like reels. */
export function MemeFeedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const feed = useMemesOrDemo();

  if (feed.isPending && !feed.memes.length) return <LoadingView />;

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <MemePager memes={feed.memes} bottomInset={insets.bottom + space.md} refreshing={feed.isRefetching} onRefresh={() => feed.refetch()} />
      <SafeAreaView edges={['top']} style={styles.bar} pointerEvents="box-none">
        <OnMedia>
          <View style={styles.barRow}>
            <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
            <Text style={styles.title}>Memes</Text>
            <View style={styles.flex} />
            <IconButton name="plus" onPress={() => router.push('/memes/create')} accessibilityLabel="Make a meme" />
          </View>
        </OnMedia>
      </SafeAreaView>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.media.bg,
  },
  flex: {
    flex: 1,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.sm,
  },
  title: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 26,
    color: color.media.text,
  },
}));
