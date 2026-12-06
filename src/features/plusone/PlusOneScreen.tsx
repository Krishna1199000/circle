import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button, Header, Icon, Screen, Skeleton, StateView, Text, color, hairline, radius, space, themedStyles } from '@/ui';
import { PlusOneCard } from './components';
import { usePlusOneBoard } from './api';

/** Plus One board: people who need a +1 for couple entry tonight, and your own request. */
export function PlusOneScreen() {
  const router = useRouter();
  const board = usePlusOneBoard();
  const open = (id: string) => router.push({ pathname: '/plusone/[id]', params: { id } });
  const myOpen = board.data?.mine.find((r) => r.status === 'open');

  return (
    <Screen
      scroll
      footer={
        myOpen ? (
          <Button title={`Your request · ${myOpen.volunteer_count} in`} variant="secondary" onPress={() => open(myOpen.id)} />
        ) : (
          <Button title="Find a +1" variant="brand" icon={<Icon name="plus" size={16} />} onPress={() => router.push('/plusone/new')} />
        )
      }
    >
      <Header back overline="Plus One" title="Walk in as a couple." />
      <Text variant="secondary" tone="secondary" style={styles.lead}>
        Most clubs let couples in free and charge stags. Heading out? Find someone going to the same place and walk in together.
      </Text>

      <View style={styles.rules}>
        {[
          { icon: 'eyeOff' as const, text: 'Only first letter, age, badges and vibe until you pick someone' },
          { icon: 'users' as const, text: 'Picking someone connects you both and opens a chat' },
          { icon: 'shield' as const, text: 'Meet at the entrance. Either of you can cancel or report' },
        ].map((r) => (
          <View key={r.text} style={styles.rule}>
            <Icon name={r.icon} size={16} color={color.text.secondary} />
            <Text variant="caption" tone="secondary" style={styles.flex}>
              {r.text}
            </Text>
          </View>
        ))}
      </View>

      {board.isPending ? (
        <View style={styles.list}>
          <Skeleton width="100%" height={230} corner={radius.lg} />
          <Skeleton width="100%" height={230} corner={radius.lg} />
        </View>
      ) : board.isError || !board.data ? (
        <StateView title="Couldn't load Plus One." actionLabel="Try again" onAction={() => board.refetch()} />
      ) : (
        <View style={styles.list}>
          {board.data.mine.length ? (
            <View style={styles.group}>
              <Text variant="h2">Yours</Text>
              {board.data.mine.map((r) => (
                <PlusOneCard key={r.id} req={r} onPress={() => open(r.id)} />
              ))}
            </View>
          ) : null}

          <View style={styles.group}>
            <Text variant="h2">Need a +1 near you</Text>
            {board.data.open.length === 0 ? (
              <StateView icon="users" title="No requests right now." body="Post your own and people heading out tonight will see it." />
            ) : (
              board.data.open.map((r, i) => (
                <Animated.View key={r.id} entering={FadeInDown.delay(i * 60).duration(350)}>
                  <PlusOneCard req={r} onPress={() => open(r.id)} />
                </Animated.View>
              ))
            )}
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  lead: {
    marginTop: -space.md,
  },
  rules: {
    marginTop: space.lg,
    padding: space.md,
    gap: space.sm,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  list: {
    marginTop: space.xl,
    gap: space.xxl,
    paddingBottom: space.xl,
  },
  group: {
    gap: space.lg,
  },
}));
