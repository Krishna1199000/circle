import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Button, IconButton, Screen, Skeleton, StateView, color, screenPadding, space, useTheme, themedStyles } from '@/ui';
import { useTabBarInset } from '@/features/navigation/TabBar';
import { useUserId } from '@/features/auth/session';
import { FullProfileView } from './FullProfileView';
import { useUserView } from './api';

export function OwnProfileScreen() {
  const tabInset = useTabBarInset();
  const theme = useTheme();
  const router = useRouter();
  const me = useUserId();
  const view = useUserView(me ?? '');

  if (view.isPending) {
    return (
      <Screen padded={false} edges={['top']}>
        <Skeleton width="100%" height={420} corner={0} />
        <View style={styles.loadingBody}>
          <Skeleton width="50%" height={28} />
          <Skeleton width="30%" height={14} />
        </View>
      </Screen>
    );
  }

  if (view.isError || view.data.view !== 'full') {
    return (
      <Screen edges={['top']}>
        <StateView title="Couldn't load your profile." actionLabel="Try again" onAction={() => view.refetch()} />
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      <FullProfileView
        bottomInset={tabInset}
        view={view.data}
        topBar={
          <SafeAreaView edges={['top']} style={styles.bar}>
            <View style={styles.barIcons}>
              <IconButton
                name={theme.resolved === 'dark' ? 'sun' : 'moon'}
                onPress={() => theme.setMode(theme.resolved === 'dark' ? 'light' : 'dark')}
                accessibilityLabel={theme.resolved === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
              />
              <IconButton name="ticket" onPress={() => router.push('/plans')} accessibilityLabel="Your plans" />
              <IconButton name="settings" onPress={() => router.push('/settings')} accessibilityLabel="Settings" />
            </View>
          </SafeAreaView>
        }
        actions={
          <>
            <Button title="Upload vlog" size="md" onPress={() => router.push('/vlogs/upload')} style={styles.flex} />
            <Button title="Edit profile" variant="secondary" size="md" onPress={() => router.push('/edit-profile')} style={styles.flex} />
          </>
        }
      />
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
    alignItems: 'flex-end',
    paddingHorizontal: screenPadding - space.md,
  },
  barIcons: {
    flexDirection: 'row',
  },
  loadingBody: {
    padding: screenPadding,
    gap: space.md,
  },
}));
