import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Circle, Line } from 'react-native-svg';
import { Button, Divider, Header, Screen, Skeleton, Text, color, hairline, radius, space, themedStyles } from '@/ui';
import { compact } from '@/features/explore/format';
import { useGames } from './api';
import type { GameId } from '@/types/explore';

function GameArt({ id }: { id: GameId }) {
  const s = 56;
  if (id === 'tictactoe') {
    return (
      <Svg width={s} height={s}>
        <Line x1={s / 3} y1={4} x2={s / 3} y2={s - 4} stroke={color.line.strong} strokeWidth={1} />
        <Line x1={(2 * s) / 3} y1={4} x2={(2 * s) / 3} y2={s - 4} stroke={color.line.strong} strokeWidth={1} />
        <Line x1={4} y1={s / 3} x2={s - 4} y2={s / 3} stroke={color.line.strong} strokeWidth={1} />
        <Line x1={4} y1={(2 * s) / 3} x2={s - 4} y2={(2 * s) / 3} stroke={color.line.strong} strokeWidth={1} />
        <Line x1={8} y1={8} x2={16} y2={16} stroke={color.text.primary} strokeWidth={1.5} />
        <Line x1={16} y1={8} x2={8} y2={16} stroke={color.text.primary} strokeWidth={1.5} />
        <Circle cx={s / 2} cy={s / 2} r={5} stroke={color.text.secondary} strokeWidth={1.5} fill="none" />
      </Svg>
    );
  }
  if (id === 'dots') {
    const g = [8, 24, 40];
    return (
      <Svg width={s} height={s}>
        <Line x1={8} y1={8} x2={24} y2={8} stroke={color.text.primary} strokeWidth={2} />
        <Line x1={8} y1={8} x2={8} y2={24} stroke={color.text.primary} strokeWidth={2} />
        <Line x1={24} y1={8} x2={24} y2={24} stroke={color.text.primary} strokeWidth={2} />
        <Line x1={24} y1={24} x2={40} y2={24} stroke={color.text.tertiary} strokeWidth={2} />
        {g.map((y) => g.map((x) => <Circle key={`${x}-${y}`} cx={x} cy={y} r={2.5} fill={color.text.secondary} />))}
      </Svg>
    );
  }
  if (id === 'reversi') {
    return (
      <Svg width={s} height={s}>
        <Circle cx={20} cy={20} r={9} fill={color.text.primary} />
        <Circle cx={38} cy={20} r={9} fill={color.text.tertiary} />
        <Circle cx={20} cy={38} r={9} fill={color.text.tertiary} />
        <Circle cx={38} cy={38} r={9} fill={color.text.primary} />
      </Svg>
    );
  }
  if (id === 'gomoku') {
    return (
      <Svg width={s} height={s}>
        {[0, 1, 2, 3, 4].map((k) => (
          <Circle key={k} cx={8 + k * 10} cy={8 + k * 10} r={4.5} fill={color.text.primary} />
        ))}
        <Circle cx={28} cy={8} r={4.5} fill={color.text.tertiary} />
        <Circle cx={8} cy={38} r={4.5} fill={color.text.tertiary} />
      </Svg>
    );
  }
  return (
    <Svg width={s} height={s}>
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <Circle
            key={`${r}-${c}`}
            cx={8 + c * 13}
            cy={8 + r * 13}
            r={5}
            fill={r === 3 && c < 3 ? color.text.primary : r === 2 && c === 1 ? color.text.secondary : 'none'}
            stroke={color.line.strong}
            strokeWidth={1}
          />
        )),
      )}
    </Svg>
  );
}

/** Online games: get matched with someone nearby; they accept, you play. */
export function GamesScreen() {
  const router = useRouter();
  const games = useGames();

  return (
    <Screen scroll>
      <Header back overline="Games" title="Play with someone new." />
      <Text variant="body" tone="secondary" style={styles.lead}>
        Get matched with someone nearby. You'll see who they are; if they accept, you play. Win or lose, you can send a request after.
      </Text>

      {games.isPending ? (
        <View style={styles.list}>
          <Skeleton width="100%" height={140} corner={radius.lg} />
          <Skeleton width="100%" height={140} corner={radius.lg} />
        </View>
      ) : (
        <View style={styles.list}>
          {games.data?.games.map((g) => (
            <View key={g.id} style={styles.card}>
              <View style={styles.cardTop}>
                <GameArt id={g.id} />
                <View style={styles.flex}>
                  <Text variant="h2">{g.name}</Text>
                  <Text variant="secondary" tone="secondary">
                    {g.tagline}
                  </Text>
                  <View style={styles.meta}>
                    <View style={styles.liveDot} />
                    <Text variant="caption" tone="tertiary">
                      {compact(g.online)} playing now  ·  {g.players}  ·  {g.minutes}
                    </Text>
                  </View>
                </View>
              </View>
              <Button
                title="Find someone to play"
                variant="secondary"
                size="md"
                onPress={() => router.push({ pathname: '/games/match', params: { game: g.id } })}
              />
            </View>
          ))}

          <Divider vertical={space.lg} />
          <Text variant="overline" tone="tertiary">
            Coming soon
          </Text>
          <View style={styles.soon}>
            {games.data?.coming_soon.map((name) => (
              <View key={name} style={styles.soonItem}>
                <Text numberOfLines={1} variant="secondary" tone="tertiary">
                  {name}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
    gap: space.xs,
  },
  lead: {
    marginBottom: space.xl,
  },
  list: {
    gap: space.lg,
    paddingBottom: space.xxl,
  },
  card: {
    padding: space.xl,
    gap: space.xl,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    backgroundColor: color.bg.raised,
  },
  cardTop: {
    flexDirection: 'row',
    gap: space.lg,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: color.state.live,
  },
  soon: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  soonItem: {
    paddingHorizontal: space.lg,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: radius.full,
    borderWidth: hairline,
    borderColor: color.line.subtle,
  },
}));
