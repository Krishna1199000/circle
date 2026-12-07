import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { IconButton, LoadingView, Screen, StateView, color, themedStyles } from '@/ui';
import { ShareSheet } from '@/features/share/ShareSheet';
import { InviteView } from './InviteView';
import { useParty } from './api';

/** A house party, shown as its invite (iCloud Invites style). */
export function PartyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const party = useParty(id);
  const [shareOpen, setShareOpen] = useState(false);

  if (party.isPending) return <LoadingView />;
  if (party.isError || !party.data) {
    return (
      <Screen>
        <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
        <StateView title="This invite isn't available." body="The host may have cancelled it." actionLabel="Go back" onAction={() => router.back()} />
      </Screen>
    );
  }

  return (
    <View style={styles.root}>
      <InviteView party={party.data} onBack={() => router.back()} onSendToCircle={() => setShareOpen(true)} />
      <ShareSheet payload={`party:${party.data.id}`} visible={shareOpen} onClose={() => setShareOpen(false)} title="Send the invite" />
    </View>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
}));
