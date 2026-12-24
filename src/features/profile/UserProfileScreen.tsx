import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import {
  Avatar,
  Button,
  Divider,
  IconButton,
  Screen,
  Skeleton,
  StateView,
  Text,
  color,
  screenPadding,
  space,
  toast,
  themedStyles, EasedGradient,
  enter,
} from '@/ui';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { firstGrapheme } from '@/lib/initial';
import { BadgeShelf } from '@/features/badges/BadgeShelf';
import { conversationWith, useRespondRequest, useUserView } from './api';
import { FullProfileView } from './FullProfileView';
import { PhotoCarousel } from './PhotoCarousel';
import { RequestSheet } from './RequestSheet';
import { SafetySheet } from './SafetySheet';
import type { LimitedUserView } from '@/types/models';

export function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const view = useUserView(id);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [justConnected, setJustConnected] = useState(false);

  if (view.isPending) {
    return (
      <Screen>
        <View style={styles.bar}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        </View>
        <View style={styles.loading}>
          <Skeleton width={120} height={120} round />
          <Skeleton width="40%" height={28} />
          <Skeleton width="60%" height={14} />
        </View>
      </Screen>
    );
  }

  if (view.isError) {
    return (
      <Screen>
        <View style={styles.bar}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        </View>
        <StateView
          icon="profile"
          title="This profile isn't available."
          body={friendlyError(view.error)}
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  const data = view.data;

  // Like Instagram: a deleted account is just gone
  if (data.view === 'deleted') {
    return (
      <Screen>
        <View style={styles.bar}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        </View>
        <StateView
          icon="profile"
          title="User not found"
          body="This account isn't on Circle anymore. Your old messages with them are still in your chats."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  if (data.view === 'full') {
    const openChat = async () => {
      try {
        const conv = await conversationWith(data.id);
        if (conv) router.push({ pathname: '/chat/[id]', params: { id: conv } });
      } catch (e) {
        toast(friendlyError(e), 'danger');
      }
    };
    return (
      <View style={styles.root}>
        <StatusBar style={color.statusBar} />
        <FullProfileView
          view={data}
          reveal={justConnected}
          topBar={
            <SafeAreaView edges={['top']} style={styles.overlayBar}>
              <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
              {!data.is_self ? (
                <IconButton name="more" onPress={() => setSafetyOpen(true)} accessibilityLabel="More options" />
              ) : null}
            </SafeAreaView>
          }
          actions={!data.is_self ? <Button title="Message" onPress={openChat} style={styles.flex} /> : undefined}
        />
        <SafetySheet
          visible={safetyOpen}
          onClose={() => setSafetyOpen(false)}
          userId={data.id}
          name={data.first_name}
          connected
        />
      </View>
    );
  }

  return (
    <>
      <LimitedProfile view={data} onMore={() => setSafetyOpen(true)} onConnected={() => setJustConnected(true)} />
      <SafetySheet
        visible={safetyOpen}
        onClose={() => setSafetyOpen(false)}
        userId={data.id}
        name={data.is_initial ? 'this person' : data.display_name}
        connected={false}
      />
    </>
  );
}

/** Before connection: photos, first letter (or first name at a venue), age, badges, vibe, distance, request. */
function LimitedProfile({
  view,
  onMore,
  onConnected,
}: {
  view: LimitedUserView;
  onMore: () => void;
  onConnected: () => void;
}) {
  const router = useRouter();
  const [requestOpen, setRequestOpen] = useState(false);
  const respond = useRespondRequest();
  const name = view.is_initial ? firstGrapheme(view.display_name) : view.display_name;
  const meta = [`${view.compatibility}% vibe`, view.distance_band, view.at_same_venue ? 'Here now' : null]
    .filter(Boolean)
    .join('  ·  ');

  const accept = (accept: boolean) => {
    if (!view.incoming_request_id) return;
    respond.mutate(
      { requestId: view.incoming_request_id, accept, userId: view.id },
      {
        onSuccess: () => {
          if (accept) {
            haptics.success();
            onConnected();
          } else {
            router.back();
          }
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );
  };

  const footer =
    view.request_state === 'received' ? (
      <View style={styles.footerStack}>
        <Button title="Accept request" onPress={() => accept(true)} loading={respond.isPending && respond.variables?.accept === true} />
        <Button title="Not now" variant="ghost" size="md" onPress={() => accept(false)} disabled={respond.isPending} />
      </View>
    ) : view.request_state === 'sent' ? (
      <Button title="Request sent" variant="secondary" disabled onPress={() => undefined} />
    ) : (
      <Button title="Send request" onPress={() => setRequestOpen(true)} />
    );

  const photos = view.photos ?? [];

  if (!photos.length) {
    return (
      <Screen scroll footer={footer}>
        <View style={styles.bar}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
          <IconButton name="more" onPress={onMore} accessibilityLabel="More options" />
        </View>

        <Animated.View entering={enter.fade} style={styles.hero}>
          <Avatar size={120} initial={view.display_name} accessibilityLabel={view.is_initial ? `Initial ${name}` : name} />
          <Text variant="display" style={styles.name}>
            {name}
            {view.age ? <Text variant="display" tone="secondary">{`, ${view.age}`}</Text> : null}
          </Text>
          <Text variant="secondary" tone="secondary">
            {meta}
          </Text>
        </Animated.View>

        <Divider vertical={space.xl} />
        <BadgeShelf badges={view.badges} />
        <Text variant="caption" tone="tertiary" style={styles.privacy}>
          Full name, Instagram and chat unlock for both of you once a request is accepted.
        </Text>
        <RequestSheet visible={requestOpen} onClose={() => setRequestOpen(false)} userId={view.id} name={name} />
      </Screen>
    );
  }

  // Photos are open to everyone; the name stays a first letter and chat waits for a yes
  return (
    <View style={styles.root}>
      <StatusBar style={color.statusBar} />
      <ScrollView showsVerticalScrollIndicator={false} bounces={false} contentContainerStyle={styles.limitedScroll}>
        <PhotoCarousel paths={photos}>
          <Text variant="display" accessibilityRole="header" accessibilityLabel={view.is_initial ? `Initial ${name}` : name}>
            {name}
            {view.age ? <Text variant="display" tone="secondary">{`, ${view.age}`}</Text> : null}
          </Text>
          <Text variant="secondary" tone="secondary">
            {meta}
          </Text>
        </PhotoCarousel>
        <View style={styles.limitedBody}>
          <BadgeShelf badges={view.badges} />
          <Text variant="caption" tone="tertiary" style={styles.privacy}>
            Full name, Instagram and chat unlock for both of you once a request is accepted.
          </Text>
        </View>
      </ScrollView>
      <EasedGradient colors={color.topFade} style={styles.limitedFade} pointerEvents="none" />
      <SafeAreaView edges={['top']} style={styles.limitedBar} pointerEvents="box-none">
        <View style={styles.overlayBar}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
          <IconButton name="more" onPress={onMore} accessibilityLabel="More options" />
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={styles.limitedFooter}>
        {footer}
      </SafeAreaView>
      <RequestSheet visible={requestOpen} onClose={() => setRequestOpen(false)} userId={view.id} name={name} />
    </View>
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
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginLeft: -space.md,
    marginRight: -space.md,
    paddingTop: space.sm,
  },
  overlayBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: screenPadding - space.md,
  },
  loading: {
    gap: space.lg,
    paddingTop: space.xxl,
  },
  hero: {
    paddingTop: space.xxl,
    gap: space.sm,
  },
  name: {
    marginTop: space.xl,
  },
  footerStack: {
    gap: space.xs,
  },
  privacy: {
    marginTop: space.xxl,
    marginBottom: space.xl,
  },
  limitedScroll: {
    paddingBottom: 140,
  },
  limitedBody: {
    paddingHorizontal: screenPadding,
    paddingTop: space.xl,
  },
  limitedFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 120,
  },
  limitedBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  limitedFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    backgroundColor: color.glass,
    borderTopWidth: 1,
    borderTopColor: color.glassLine,
  },
}));
