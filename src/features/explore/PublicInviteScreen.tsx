import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LoadingView, Screen, StateView, Wordmark } from '@/ui';
import { InviteView } from './InviteView';
import { useParty } from './api';

/**
 * The page a shared invite link opens, in any browser, signed in or not. It shows only what an
 * invitee may see: first names, the neighbourhood (not the door), and a way to RSVP in Circle.
 */
export function PublicInviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const party = useParty(id);

  if (party.isPending) return <LoadingView />;
  if (party.isError || !party.data) {
    return (
      <Screen>
        <Wordmark size={24} />
        <StateView title="This invite has expired." body="Ask the host to send you a new link." actionLabel="Open Circle" onAction={() => router.replace('/')} />
      </Screen>
    );
  }

  return <InviteView party={party.data} publicMode onOpenApp={() => router.replace('/')} />;
}
