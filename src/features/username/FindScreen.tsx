import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Avatar, Header, Icon, Input, Screen, Text, color, space, Spinner, themedStyles } from '@/ui';
import { normaliseUsername, useFindByUsername } from './api';

/**
 * Find someone by their @username. You land on their limited profile (initial, badges),
 * so the privacy rules still hold until they accept your request.
 */
export function FindScreen() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const query = normaliseUsername(q);
  const result = useFindByUsername(q);
  const match = result.data;

  return (
    <Screen>
      <Header back overline="Find" title="Know their username?" />
      <Input
        value={q}
        onChangeText={setQ}
        prefix="@"
        placeholder="username"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        maxLength={24}
        accessibilityLabel="Search by username"
      />

      <View style={styles.result} accessibilityLiveRegion="polite">
        {query.length < 3 ? (
          <Text variant="caption" tone="tertiary">
            Usernames are unique, so you'll find exactly one person.
          </Text>
        ) : result.isFetching ? (
          <Spinner size={28} />
        ) : match ? (
          <Animated.View entering={FadeIn.duration(250)}>
            <Pressable
              onPress={() =>
                match.is_self ? router.push('/profile') : router.push({ pathname: '/user/[id]', params: { id: match.user_id } })
              }
              style={styles.row}
              accessibilityRole="button"
              accessibilityLabel={`Open @${match.username}`}
            >
              <Avatar size={52} initial={match.initial} />
              <View style={styles.flex}>
                <Text numberOfLines={1} variant="bodyMedium">@{match.username}</Text>
                <Text variant="caption" tone="tertiary">
                  {match.is_self ? "That's you" : 'View profile and badges'}
                </Text>
              </View>
              <Icon name="chevron" size={16} color={color.text.tertiary} />
            </Pressable>
          </Animated.View>
        ) : (
          <Text variant="secondary" tone="tertiary">
            No one on Circle is @{query}.
          </Text>
        )}
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  result: {
    marginTop: space.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.md,
  },
}));
