import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Divider, Icon, Text, color, screenPadding, space, themedStyles } from '@/ui';
import { BadgeShelf } from '@/features/badges/BadgeShelf';
import { HighlightsRow } from '@/features/highlights/Highlights';
import { VlogGrid } from '@/features/vlogs/VlogGrid';
import { PhotoCarousel } from './PhotoCarousel';
import type { FullUserView } from '@/types/models';

interface Props {
  view: FullUserView;
  reveal?: boolean;
  /** Buttons row under the name (Message, Edit …) */
  actions?: React.ReactNode;
  topBar?: React.ReactNode;
  /** Extra space at the bottom (clears the floating tab bar on your own profile) */
  bottomInset?: number;
}

/** Opens the profile in the Instagram app, or on the web if it isn't installed. */
async function openInstagram(handle: string) {
  const app = `instagram://user?username=${encodeURIComponent(handle)}`;
  try {
    if (await Linking.canOpenURL(app)) {
      await Linking.openURL(app);
      return;
    }
  } catch {
    // fall through to the web profile
  }
  await Linking.openURL(`https://instagram.com/${encodeURIComponent(handle)}`);
}

/** Profile as seen by connected users and by yourself (claude.md §10.1). */
export function FullProfileView({ view, reveal, actions, topBar, bottomInset = 0 }: Props) {
  const router = useRouter();
  const meta = [view.age ? String(view.age) : null, view.city].filter(Boolean).join('  ·  ');

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={bottomInset ? { paddingBottom: bottomInset } : undefined}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <PhotoCarousel paths={view.photos} reveal={reveal}>
        <Text variant="display" accessibilityRole="header">
          {view.first_name}
        </Text>
        {view.full_name && view.full_name !== view.first_name ? (
          <Text variant="secondary" tone="secondary">
            {view.full_name}
          </Text>
        ) : null}
        {view.username ? (
          <Text numberOfLines={1} variant="caption" tone="secondary">
            @{view.username}
          </Text>
        ) : null}
      </PhotoCarousel>
      {topBar ? <View style={styles.topBar}>{topBar}</View> : null}

      <View style={styles.body}>
        {meta ? (
          <Text variant="secondary" tone="secondary">
            {meta}
          </Text>
        ) : null}

        {actions ? <View style={styles.actions}>{actions}</View> : null}

        {view.bio ? <Text variant="body">{view.bio}</Text> : null}

        {view.instagram_handle ? (
          <>
            <Divider />
            <Pressable
              onPress={() => openInstagram(view.instagram_handle as string)}
              accessibilityRole="link"
              accessibilityLabel={view.is_self ? `Your Instagram, @${view.instagram_handle}` : `Follow @${view.instagram_handle} on Instagram`}
              style={styles.instagram}
            >
              <Icon name="instagram" size={22} color={color.text.secondary} />
              <View style={styles.flex}>
                <Text variant="secondary">@{view.instagram_handle}</Text>
                {!view.is_self ? (
                  <Text variant="caption" tone="tertiary">
                    Follow on Instagram
                  </Text>
                ) : null}
              </View>
              <Icon name="chevron" size={16} color={color.text.tertiary} />
            </Pressable>
            <Divider />
          </>
        ) : null}

        <View style={styles.section}>
          <Text variant="overline" tone="tertiary">
            Highlights
          </Text>
          <HighlightsRow userId={view.is_self ? 'me' : view.id} own={view.is_self} />
        </View>

        <BadgeShelf
          badges={view.badges}
          emptyText={view.is_self ? 'Badges you earn at real places show up here.' : 'No badges yet.'}
          action={
            view.is_self ? (
              <Button title="Check in" variant="ghost" size="md" onPress={() => router.push('/checkin')} />
            ) : undefined
          }
        />

        <VlogGrid userId={view.is_self ? 'me' : view.id} emptyText={view.is_self ? 'Film your next night out. Your vlogs live here.' : 'No vlogs yet.'} />
      </View>
    </ScrollView>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  body: {
    paddingHorizontal: screenPadding,
    paddingTop: space.lg,
    paddingBottom: space.huge,
    gap: space.xl,
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  section: {
    gap: space.lg,
  },
  instagram: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
  },
}));
