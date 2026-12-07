import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Divider, Header, SkeletonPersonRow, StateView, Text, ToggleRow, color, screenPadding, space, toast, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { errorCode, friendlyError } from '@/lib/errors';
import { profileKey, useOwnProfile } from '@/features/auth/session';
import { PersonRow } from '@/features/nearby/PersonRow';
import { useCurrentVenue, useVenuePeople } from '@/features/nearby/api';

/** "Who's here" (claude.md §7.4): first names, only while you're checked in yourself. */
export function VenueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useOwnProfile();
  const venue = useCurrentVenue();
  const people = useVenuePeople(id);
  const name = venue.data?.venue_id === id ? venue.data.name : 'This place';

  const toggleShowMe = async (value: boolean) => {
    const userId = profile.data?.id;
    if (!userId) return;
    const { error } = await supabase.from('profiles').update({ show_at_venues: value }).eq('id', userId);
    if (error) toast(friendlyError(error), 'danger');
    qc.invalidateQueries({ queryKey: profileKey });
  };

  const header = (
    <View>
      <Header back overline="Here now" title={name} />
      <ToggleRow
        title="Show me here"
        description="Others at this venue can see your first name and badges."
        value={profile.data?.show_at_venues ?? true}
        onChange={toggleShowMe}
      />
      <Divider vertical={space.sm} />
    </View>
  );

  if (people.isError) {
    const notHere = errorCode(people.error) === 'not_at_venue';
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.padded}>
          <Header back />
          <StateView
            icon="pin"
            title={notHere ? "You've left." : "Couldn't load who's here."}
            body={notHere ? "You'll see who's around next time you check in somewhere." : 'Check your connection and try again.'}
            actionLabel={notHere ? 'Back to Nearby' : 'Try again'}
            onAction={() => (notHere ? router.back() : people.refetch())}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <FlashList
        data={people.data ?? []}
        keyExtractor={(p) => p.user_id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <Divider inset={72} />}
        ListEmptyComponent={
          people.isPending ? (
            <View>
              {Array.from({ length: 4 }, (_, i) => (
                <SkeletonPersonRow key={i} />
              ))}
            </View>
          ) : (
            <StateView
              icon="stage"
              title="You're the first one here."
              body="People on Circle show up here as they arrive. Their first name, never their exact spot."
            />
          )
        }
        renderItem={({ item }) => (
          <PersonRow
            name={item.first_name}
            isInitial={false}
            age={item.age}
            badges={item.badges}
            compatibility={item.compatibility}
            meta={item.connected ? 'In your Circle' : null}
            live
            requestState={item.request_state}
            photo={item.photo_path}
            onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })}
          />
        )}
      />
      <Text variant="caption" tone="tertiary" style={styles.footnote}>
        The list refreshes while you're here.
      </Text>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    backgroundColor: color.bg.canvas,
  },
  padded: {
    paddingHorizontal: screenPadding,
  },
  list: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.xxxl,
  },
  footnote: {
    paddingHorizontal: screenPadding,
    paddingBottom: space.xl,
  },
}));
