import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { Avatar, Badge, Button, Header, Screen, StateView, Text, color, radius, space, Spinner, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { useSignedUrl } from '@/lib/media';
import { answerChallenge, challengePlayer, leaveLobby, matchState, pollLobby } from './api';
import type { GameId, Opponent } from '@/types/explore';

type Phase = 'searching' | 'found' | 'incoming' | 'waiting' | 'error';

const RING = 220;
const POLL_MS = 2500;
/** How long to wait for someone to accept before moving on */
const ASK_TIMEOUT_MS = 45_000;

function Pulse({ delay }: { delay: number }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1));
  }, [reduce, delay, p]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [{ scale: 0.3 + p.value * 0.9 }],
  }));
  return <Animated.View style={[styles.ring, style]} />;
}

function OpponentCard({ opponent }: { opponent: Opponent }) {
  const photo = useSignedUrl('profile-photos', opponent.photo || null);
  const meta = [opponent.username ? `@${opponent.username}` : null, opponent.city, `${opponent.games_won} wins`].filter(Boolean).join('  ·  ');
  return (
    <View style={styles.found}>
      <View style={styles.photo}>
        {photo.data ? (
          <Image source={{ uri: photo.data }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
        ) : (
          <View style={styles.initial}>
            <Avatar size={140} initial={opponent.name} />
          </View>
        )}
        <LinearGradient colors={color.photoFade} style={styles.fade} />
        <View style={styles.photoText}>
          <Text variant="display">
            {opponent.name}
            {opponent.age ? <Text variant="display" tone="secondary">{`, ${opponent.age}`}</Text> : null}
          </Text>
          <Text variant="secondary" tone="secondary">
            {meta}
          </Text>
        </View>
      </View>
      {opponent.badges.length > 0 ? (
        <View style={styles.badges}>
          {opponent.badges.map((b) => (
            <Badge key={b.id} badge={b} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Real matchmaking: you wait in the game's lobby; anyone else waiting shows up and you can ask them to
 * play, or they ask you. Both sides land on the same match.
 */
export function MatchScreen() {
  const { game } = useLocalSearchParams<{ game: GameId }>();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>('searching');
  const [opponent, setOpponent] = useState<Opponent | null>(null);
  const [incomingId, setIncomingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const skip = useRef<string | null>(null);
  const asked = useRef<{ id: string; at: number } | null>(null);
  const started = useRef(false);

  const startGame = (matchId: string) => {
    started.current = true;
    haptics.success();
    router.replace({ pathname: '/games/play', params: { game, match: matchId } });
  };

  // Lobby heartbeat: keeps you visible, finds people, and catches anyone asking you
  useEffect(() => {
    let live = true;
    const tick = async () => {
      const p = phaseRef.current;
      try {
        if (p === 'waiting' && asked.current) {
          const m = await matchState(asked.current.id);
          if (!live) return;
          if (m.status === 'active') return startGame(m.id);
          if (m.status === 'declined' || m.status === 'cancelled' || Date.now() - asked.current.at > ASK_TIMEOUT_MS) {
            toast(m.status === 'declined' ? 'They passed this time. Finding someone else.' : 'No answer. Finding someone else.');
            skip.current = m.opponent.id;
            asked.current = null;
            setOpponent(null);
            setPhase('searching');
          }
          return;
        }
        if (p === 'incoming') return;
        const lobby = await pollLobby(game, skip.current);
        if (!live) return;
        if (lobby.incoming) {
          haptics.light();
          setIncomingId(lobby.incoming.match_id);
          setOpponent(lobby.incoming.opponent);
          setPhase('incoming');
        } else if (p === 'searching' && lobby.candidate) {
          haptics.light();
          setOpponent(lobby.candidate);
          setPhase('found');
        } else if (p === 'found' && !lobby.candidate) {
          setOpponent(null);
          setPhase('searching');
        }
      } catch {
        if (live && phaseRef.current === 'searching') setPhase('error');
      }
    };
    tick();
    const t = setInterval(tick, POLL_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
    // startGame only reads stable values
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  // Leaving the screen takes you out of the lobby (and withdraws an unanswered ask)
  useEffect(
    () => () => {
      if (!started.current) leaveLobby();
    },
    [],
  );

  const ask = async () => {
    if (!opponent) return;
    setBusy(true);
    try {
      const id = await challengePlayer(game, opponent.id);
      asked.current = { id, at: Date.now() };
      haptics.light();
      setPhase('waiting');
    } catch (e) {
      toast(friendlyError(e), 'danger');
    } finally {
      setBusy(false);
    }
  };

  const answer = async (accept: boolean) => {
    if (!incomingId) return;
    setBusy(true);
    try {
      await answerChallenge(incomingId, accept);
      if (accept) return startGame(incomingId);
      skip.current = opponent?.id ?? null;
      setIncomingId(null);
      setOpponent(null);
      setPhase('searching');
    } catch {
      toast('That invite expired.');
      setIncomingId(null);
      setOpponent(null);
      setPhase('searching');
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    skip.current = opponent?.id ?? null;
    setOpponent(null);
    setPhase('searching');
  };

  if (phase === 'error') {
    return (
      <Screen>
        <Header back />
        <StateView title="Couldn't reach the game lobby." body="Check your connection and try again." actionLabel="Try again" onAction={() => setPhase('searching')} />
      </Screen>
    );
  }

  const footer =
    phase === 'found' && opponent ? (
      <View style={styles.footer}>
        <Button title={`Ask ${opponent.name} to play`} onPress={ask} loading={busy} />
        <Button title="Find someone else" variant="ghost" size="md" onPress={next} />
      </View>
    ) : phase === 'incoming' && opponent ? (
      <View style={styles.footer}>
        <Button title="Play" variant="brand" onPress={() => answer(true)} loading={busy} />
        <Button title="Not now" variant="ghost" size="md" onPress={() => answer(false)} disabled={busy} />
      </View>
    ) : null;

  return (
    <Screen footer={footer}>
      <Header back overline={game === 'connect4' ? 'Four in a Row' : 'Noughts & Crosses'} />

      {phase === 'searching' || !opponent ? (
        <View style={styles.center}>
          <View style={styles.radar}>
            <Pulse delay={0} />
            <Pulse delay={800} />
            <Pulse delay={1600} />
            <View style={styles.core} />
          </View>
          <Text variant="h2" align="center">
            Waiting for a player
          </Text>
          <Text variant="secondary" tone="tertiary" align="center">
            Anyone on Circle who opens this game shows up here. Keep this screen open.
          </Text>
        </View>
      ) : (
        <View style={styles.found}>
          {phase === 'incoming' ? (
            <Text variant="h2">{opponent.name} wants to play</Text>
          ) : null}
          <OpponentCard opponent={opponent} />
          {phase === 'waiting' ? (
            <View style={styles.waiting} accessibilityLiveRegion="polite">
              <Spinner size={22} />
              <Text variant="secondary" tone="secondary">
                Waiting for {opponent.name} to accept
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingBottom: space.huge,
    paddingHorizontal: space.lg,
  },
  radar: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xxl,
  },
  ring: {
    position: 'absolute',
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 1,
    borderColor: color.text.secondary,
  },
  core: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: color.text.primary,
  },
  found: {
    gap: space.xl,
  },
  photo: {
    height: 380,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
    justifyContent: 'flex-end',
  },
  initial: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: space.huge,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '55%',
  },
  photoText: {
    padding: space.xl,
    gap: space.xs,
  },
  badges: {
    flexDirection: 'row',
    gap: space.sm,
  },
  waiting: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
  },
  footer: {
    gap: space.xs,
  },
}));
