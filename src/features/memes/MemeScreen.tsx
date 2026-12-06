import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { IconButton, LoadingView, OnMedia, StateView, Text, color, font, space, themedStyles } from '@/ui';
import { useMeme, useMemes } from '@/features/social/api';
import { MemePager } from './MemePager';

/** Memes full screen, opened from a chat or a link: starts at that meme, keep scrolling for more. */
export function MemeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const one = useMeme(id);
  const feed = useMemes('all');

  if (one.isPending || feed.isPending) return <LoadingView />;
  if (!one.data) {
    return (
      <SafeAreaView style={styles.root}>
        <StateView title="This meme is gone." actionLabel="Back" onAction={() => router.back()} />
      </SafeAreaView>
    );
  }
  const list = feed.data?.some((m) => m.id === id) ? feed.data : [one.data, ...(feed.data ?? [])];

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <MemePager memes={list} startId={id} bottomInset={insets.bottom + space.md} />
      <SafeAreaView edges={['top']} style={styles.bar} pointerEvents="box-none">
        <OnMedia>
          <View style={styles.barRow}>
            <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
            <Text style={styles.title}>Memes</Text>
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
