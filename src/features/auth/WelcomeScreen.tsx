import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Image } from 'expo-image';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { ActionSheet, Button, Icon, OnMedia, Text, Wordmark, color, font, radius, screenPadding, space, themedStyles, usePressScale } from '@/ui';
import { haptics } from '@/lib/haptics';
import { initialOf } from '@/lib/initial';
import { NightBackdrop } from './NightBackdrop';
import { forgetAccount, useSavedAccounts, type SavedAccount } from './accounts';

const TILE = 96;

/** One saved account: photo (or initial) in a rounded square, name and handle under it. */
function AccountTile({ account, onPress, onLongPress }: { account: SavedAccount; onPress: () => void; onLongPress: () => void }) {
  const press = usePressScale(0.95);
  const [broken, setBroken] = useState(false);
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPress={onPress}
        onLongPress={onLongPress}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={styles.tile}
        accessibilityRole="button"
        accessibilityLabel={`Continue as ${account.name ?? account.email}`}
        accessibilityHint="Long press to remove from this phone"
      >
        <View style={styles.tileFace}>
          {account.photo && !broken ? (
            <Image source={{ uri: account.photo }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} onError={() => setBroken(true)} />
          ) : (
            <Text style={styles.initial}>{initialOf(account.name ?? account.email)}</Text>
          )}
        </View>
        <Text variant="secondaryMedium" numberOfLines={1} align="center">
          {account.name ?? account.email.split('@')[0]}
        </Text>
        {account.username ? (
          <Text variant="caption" tone="media" numberOfLines={1} align="center" style={styles.handle}>
            @{account.username}
          </Text>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

/**
 * "Who's vibing?" over real nights out. Accounts used on this phone show as tiles (tap one and
 * its email and password are filled in); otherwise: create an account, or sign in.
 */
export function WelcomeScreen() {
  const router = useRouter();
  const reduce = useReducedMotion();
  const { list, loaded, refresh } = useSavedAccounts();
  const [managing, setManaging] = useState<SavedAccount | null>(null);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signIn = (account?: SavedAccount) => {
    haptics.light();
    router.push(account ? { pathname: '/email', params: { account: account.id } } : '/email');
  };

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <NightBackdrop />
      <OnMedia>
        <SafeAreaView style={styles.flex}>
          <Animated.View entering={reduce ? undefined : FadeIn.duration(500)} style={styles.top}>
            <Wordmark size={30} tone="media" />
          </Animated.View>

          <View style={styles.bottom}>
            <Animated.View entering={reduce ? undefined : FadeInDown.duration(500).delay(100)} style={styles.copy}>
              <Text style={styles.title} align="center">
                Who's vibing?
              </Text>
              <Text variant="body" tone="media" align="center">
                {list.length ? 'pick up where you left off' : 'the people, places and nights worth going out for'}
              </Text>
            </Animated.View>

            {loaded && list.length ? (
              <Animated.View entering={reduce ? undefined : FadeInDown.delay(200).duration(400)}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles}>
                  {list.map((a) => (
                    <AccountTile key={a.id} account={a} onPress={() => signIn(a)} onLongPress={() => setManaging(a)} />
                  ))}
                  <Pressable onPress={() => signIn()} style={styles.tile} accessibilityRole="button" accessibilityLabel="Sign in to another account">
                    <View style={[styles.tileFace, styles.addFace]}>
                      <Icon name="plus" size={30} />
                    </View>
                    <Text variant="secondaryMedium" align="center">
                      Add account
                    </Text>
                  </Pressable>
                </ScrollView>
              </Animated.View>
            ) : null}

            <Animated.View entering={reduce ? undefined : FadeInDown.delay(280).duration(400)} style={styles.buttons}>
              <Button title="Create account" variant="brand" onPress={() => router.push('/signup')} />
              {!list.length ? <Button title="I already have an account" variant="secondary" onPress={() => signIn()} /> : null}
            </Animated.View>

            <Text variant="caption" tone="media" align="center" style={styles.legal}>
              Circle is 18+. By continuing you agree to our Terms and Privacy Policy.
            </Text>
          </View>
        </SafeAreaView>
      </OnMedia>

      <ActionSheet
        visible={!!managing}
        onClose={() => setManaging(null)}
        title={managing?.name ?? managing?.email}
        actions={[
          {
            label: 'Remove from this phone',
            icon: 'trash',
            destructive: true,
            onPress: () => {
              if (managing) forgetAccount(managing.id);
            },
          },
        ]}
      />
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
  top: {
    alignItems: 'center',
    paddingTop: space.lg,
  },
  bottom: {
    flex: 1,
    justifyContent: 'flex-end',
    gap: space.xl,
    paddingBottom: space.md,
  },
  copy: {
    gap: space.sm,
    paddingHorizontal: screenPadding,
  },
  title: {
    fontFamily: font.black,
    fontSize: 44,
    lineHeight: 48,
    letterSpacing: -1.2,
    color: color.media.text,
  },
  tiles: {
    paddingHorizontal: screenPadding,
    gap: space.lg,
    justifyContent: 'center',
    flexGrow: 1,
  },
  tile: {
    width: TILE,
    alignItems: 'center',
    gap: 2,
  },
  tileFace: {
    width: TILE,
    height: TILE,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
    backgroundColor: color.accent.primary,
    borderWidth: 2,
    borderColor: color.line.onPhoto,
  },
  addFace: {
    backgroundColor: color.media.scrim,
  },
  initial: {
    fontFamily: font.black,
    fontSize: 40,
    lineHeight: 46,
    color: color.accent.on,
  },
  handle: {
    opacity: 0.8,
  },
  buttons: {
    gap: space.md,
    paddingHorizontal: screenPadding,
  },
  legal: {
    paddingHorizontal: screenPadding,
    opacity: 0.75,
  },
}));
