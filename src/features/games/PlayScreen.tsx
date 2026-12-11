import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import Animated, { FadeIn, FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, Line } from 'react-native-svg';
import { Avatar, Button, IconButton, LoadingDots, Screen, StateView, Text, color, font, hairline, radius, screenPadding, space, toast, themedStyles, enter } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { useOwnProfile, useUserId } from '@/features/auth/session';
import { useSendRequest } from '@/features/profile/api';
import { C4_COLS, C4_ROWS, c4Drop, c4Empty, c4Full, c4LandingRow, c4Winner, tttFull, tttWinner, type Cell } from './engine';
import { reportResult, useMatchChannel, useMatchState } from './api';
import { GameChat } from './GameChat';
import type { GameId } from '@/types/explore';

type Result = 'you' | 'them' | 'draw' | null;

// ─────────────────────────────────────────────────────────────
// Noughts & Crosses
// ─────────────────────────────────────────────────────────────
function Mark({ who, size }: { who: Cell; size: number }) {
  const pad = size * 0.28;
  return (
    <Animated.View entering={ZoomIn.duration(220)}>
      <Svg width={size} height={size}>
        {who === 1 ? (
          <>
            <Line x1={pad} y1={pad} x2={size - pad} y2={size - pad} stroke={color.text.primary} strokeWidth={2} strokeLinecap="round" />
            <Line x1={size - pad} y1={pad} x2={pad} y2={size - pad} stroke={color.text.primary} strokeWidth={2} strokeLinecap="round" />
          </>
        ) : (
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - pad} stroke={color.text.secondary} strokeWidth={2} fill="none" />
        )}
      </Svg>
    </Animated.View>
  );
}

function TicTacToe({ board, myTurn, line, onPlay }: { board: Cell[]; myTurn: boolean; line: number[] | null; onPlay: (i: number) => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min(width - screenPadding * 2, 360);
  const cell = size / 3;

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        {[1, 2].map((k) => (
          <React.Fragment key={k}>
            <Line x1={cell * k} y1={8} x2={cell * k} y2={size - 8} stroke={color.line.strong} strokeWidth={1} />
            <Line x1={8} y1={cell * k} x2={size - 8} y2={cell * k} stroke={color.line.strong} strokeWidth={1} />
          </React.Fragment>
        ))}
      </Svg>
      <View style={styles.tttGrid}>
        {board.map((c, i) => (
          <Pressable
            key={i}
            onPress={() => onPlay(i)}
            disabled={!myTurn || !!c}
            style={[{ width: cell, height: cell }, styles.center, line?.includes(i) && styles.winCell]}
            accessibilityRole="button"
            accessibilityLabel={`Square ${i + 1}${c === 1 ? ', yours' : c === 2 ? ', theirs' : ''}`}
          >
            {c ? <Mark who={c} size={cell} /> : null}
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Four in a Row
// ─────────────────────────────────────────────────────────────
function Disc({ who, size, row }: { who: Cell; size: number; row: number }) {
  const reduce = useReducedMotion();
  return (
    <Animated.View
      entering={reduce ? undefined : FadeInDown.duration(180 + row * 45)}
      style={[
        styles.disc,
        { width: size, height: size, borderRadius: size / 2 },
        who === 1 ? styles.discYou : styles.discThem,
      ]}
    />
  );
}

function FourInARow({ board, myTurn, win, onDrop }: { board: Cell[][]; myTurn: boolean; win: [number, number][] | null; onDrop: (col: number) => void }) {
  const { width } = useWindowDimensions();
  const boardW = Math.min(width - screenPadding * 2, 380);
  const slot = boardW / C4_COLS;
  const disc = slot * 0.74;
  const isWin = (r: number, c: number) => !!win?.some(([wr, wc]) => wr === r && wc === c);

  return (
    <View style={[styles.c4Board, { width: boardW, height: slot * C4_ROWS }]}>
      {Array.from({ length: C4_COLS }, (_, c) => (
        <Pressable
          key={c}
          onPress={() => onDrop(c)}
          disabled={!myTurn || c4LandingRow(board, c) < 0}
          style={{ width: slot, height: slot * C4_ROWS }}
          accessibilityRole="button"
          accessibilityLabel={`Drop in column ${c + 1}`}
        >
          {Array.from({ length: C4_ROWS }, (_, r) => (
            <View key={r} style={[styles.center, { width: slot, height: slot }]}>
              <View style={[styles.hole, { width: disc, height: disc, borderRadius: disc / 2 }, isWin(r, c) && styles.winHole]}>
                {board[r][c] ? <Disc who={board[r][c]} size={disc} row={r} /> : null}
              </View>
            </View>
          ))}
        </Pressable>
      ))}
    </View>
  );
}

function Thinking() {
  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.thinking}>
      <LoadingDots />
    </Animated.View>
  );
}

// ─────────────────────────────────────────────────────────────
// Screen: two real players. Each sees themselves as 1 and the other as 2; boards travel flipped.
// ─────────────────────────────────────────────────────────────
type Board = Cell[] | Cell[][];

const fresh = (game: GameId): Board => (game === 'connect4' ? c4Empty() : (Array(9).fill(0) as Cell[]));
const flipCell = (c: number): Cell => (c === 1 ? 2 : c === 2 ? 1 : 0);
const flip = (b: number[] | number[][]): Board =>
  (Array.isArray(b[0]) ? (b as number[][]).map((row) => row.map(flipCell)) : (b as number[]).map(flipCell)) as Board;
const isEmpty = (b: Board) => (b as (Cell | Cell[])[]).flat().every((c) => c === 0);

function outcome(game: GameId, b: Board): { result: Result; line: number[] | null; cells: [number, number][] | null } {
  if (game === 'connect4') {
    const w = c4Winner(b as Cell[][]);
    if (w.winner) return { result: w.winner === 1 ? 'you' : 'them', line: null, cells: w.cells };
    return { result: c4Full(b as Cell[][]) ? 'draw' : null, line: null, cells: null };
  }
  const w = tttWinner(b as Cell[]);
  if (w.winner) return { result: w.winner === 1 ? 'you' : 'them', line: w.line, cells: null };
  return { result: tttFull(b as Cell[]) ? 'draw' : null, line: null, cells: null };
}

export function PlayScreen() {
  const { game, match } = useLocalSearchParams<{ game: GameId; match: string }>();
  const router = useRouter();
  const me = useOwnProfile();
  const userId = useUserId();
  const state = useMatchState(match);
  const request = useSendRequest();
  const role = state.data?.role;
  const opponent = state.data?.opponent;

  const [round, setRound] = useState(0);
  const [board, setBoard] = useState<Board>(() => fresh(game));
  const [myTurn, setMyTurn] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const [line, setLine] = useState<number[] | null>(null);
  const [cells, setCells] = useState<[number, number][] | null>(null);
  const [score, setScore] = useState({ you: 0, them: 0 });
  const [requested, setRequested] = useState(false);
  const live = useRef({ round: 0, board: fresh(game), lastMoveMine: false });

  const begin = (r: number) => {
    const b = fresh(game);
    live.current = { round: r, board: b, lastMoveMine: false };
    setRound(r);
    setBoard(b);
    setResult(null);
    setLine(null);
    setCells(null);
    setMyTurn((r % 2 === 0 ? 'a' : 'b') === role);
  };

  // Whose turn it is once we know our role
  useEffect(() => {
    if (role && isEmpty(live.current.board)) setMyTurn((live.current.round % 2 === 0 ? 'a' : 'b') === role);
  }, [role]);

  const settle = (b: Board) => {
    const o = outcome(game, b);
    if (!o.result) return false;
    setLine(o.line);
    setCells(o.cells);
    setMyTurn(false);
    if (o.result === 'you') {
      haptics.success();
      setScore((s) => ({ ...s, you: s.you + 1 }));
      if (match && userId) reportResult(match, userId);
    } else {
      haptics.warning();
      if (o.result === 'them') setScore((s) => ({ ...s, them: s.them + 1 }));
    }
    setResult(o.result);
    return true;
  };

  const channel = useMatchChannel(state.data?.status === 'active' ? match : undefined, {
    move: (p) => {
      if (p.round !== live.current.round) return;
      const b = flip(p.board);
      live.current = { ...live.current, board: b, lastMoveMine: false };
      haptics.selection();
      setBoard(b);
      if (!settle(b)) setMyTurn(true);
    },
    rematch: (p) => {
      if (p.round > live.current.round) begin(p.round);
    },
    joined: () => {
      // They may have missed our last move while (re)connecting
      if (live.current.lastMoveMine) channel.send('move', { round: live.current.round, board: live.current.board });
    },
  });

  const commit = (b: Board) => {
    live.current = { ...live.current, board: b, lastMoveMine: true };
    setBoard(b);
    channel.send('move', { round: live.current.round, board: b });
    if (!settle(b)) setMyTurn(false);
  };

  const playTtt = (i: number) => {
    const b = board as Cell[];
    if (!myTurn || result || b[i]) return;
    haptics.light();
    const next = [...b];
    next[i] = 1;
    commit(next);
  };

  const dropC4 = (col: number) => {
    if (!myTurn || result) return;
    const next = c4Drop(board as Cell[][], col, 1);
    if (!next) return;
    haptics.light();
    commit(next);
  };

  const rematch = () => {
    const r = round + 1;
    channel.send('rematch', { round: r });
    begin(r);
  };

  if (!match) return <Redirect href="/games" />;

  if (state.isPending) {
    return (
      <Screen>
        <View style={styles.loading}>
          <LoadingDots />
        </View>
      </Screen>
    );
  }

  if (state.isError || !opponent || state.data.status !== 'active') {
    return (
      <Screen>
        <View style={styles.top}>
          <IconButton name="close" onPress={() => router.replace('/games')} accessibilityLabel="Leave game" />
        </View>
        <StateView icon="game" title="This game has ended." body="Head back to find another player." actionLabel="Find a player" onAction={() => router.replace({ pathname: '/games/match', params: { game } })} />
      </Screen>
    );
  }

  const connect = () =>
    request.mutate(
      { userId: opponent.id, note: `Good game! (${game === 'connect4' ? 'Four in a Row' : 'Noughts & Crosses'})` },
      {
        onSuccess: (r) => {
          setRequested(true);
          haptics.success();
          toast(r === 'connected' ? `You and ${opponent.name} are now in each other's Circle.` : 'Request sent.');
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );

  const status = channel.peerLeft
    ? `${opponent.name} left the game`
    : !channel.peerHere
      ? `Waiting for ${opponent.name} to join`
      : result
        ? ' '
        : myTurn
          ? 'Your move'
          : `${opponent.name}'s move`;

  return (
    <Screen scroll footer={<GameChat name={opponent.name} messages={channel.messages} onSend={channel.say} />}>
      <View style={styles.top}>
        <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Leave game" />
        <Text variant="overline" tone="tertiary">
          {game === 'connect4' ? 'Four in a Row' : 'Noughts & Crosses'}  ·  Round {round + 1}
        </Text>
        <View style={styles.spacer} />
      </View>

      <View style={styles.players}>
        <View style={styles.player}>
          <Avatar size={48} initial={me.data?.first_name ?? 'You'} />
          <Text variant="secondaryMedium">You</Text>
          <Text variant="caption" tone="tertiary">
            {game === 'connect4' ? 'Solid' : 'Cross'}
          </Text>
        </View>
        <Text style={styles.score}>
          {score.you} – {score.them}
        </Text>
        <View style={styles.player}>
          <Avatar size={48} initial={opponent.name} />
          <Text numberOfLines={1} variant="secondaryMedium">{opponent.name}</Text>
          <Text variant="caption" tone="tertiary">
            {game === 'connect4' ? 'Grey' : 'Nought'}
          </Text>
        </View>
      </View>

      <Text variant="caption" tone="tertiary" align="center" style={styles.turn} accessibilityLiveRegion="polite">
        {status}
      </Text>

      <View style={styles.boardWrap}>
        {game === 'connect4' ? (
          <FourInARow board={board as Cell[][]} myTurn={myTurn && channel.peerHere && !channel.peerLeft} win={cells} onDrop={dropC4} />
        ) : (
          <TicTacToe board={board as Cell[]} myTurn={myTurn && channel.peerHere && !channel.peerLeft} line={line} onPlay={playTtt} />
        )}
        {!myTurn && !result && channel.peerHere && !channel.peerLeft ? <Thinking /> : null}
      </View>

      {result ? (
        <Animated.View entering={enter.rise} style={styles.result}>
          <Text variant="h1" align="center">
            {result === 'you' ? 'You won.' : result === 'them' ? `${opponent.name} won.` : 'A draw.'}
          </Text>
          <View style={styles.resultActions}>
            <Button title="Rematch" variant="secondary" onPress={rematch} disabled={channel.peerLeft} style={styles.flex} />
            <Button
              title={requested ? 'Request sent' : `Connect with ${opponent.name}`}
              onPress={connect}
              disabled={requested}
              loading={request.isPending}
              style={styles.flex}
            />
          </View>
        </Animated.View>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: -space.md,
    paddingTop: space.sm,
  },
  spacer: {
    width: 44,
  },
  players: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.xl,
  },
  player: {
    alignItems: 'center',
    gap: space.xs,
    width: 96,
  },
  score: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 36,
    color: color.text.primary,
  },
  turn: {
    marginTop: space.lg,
  },
  boardWrap: {
    alignItems: 'center',
    marginTop: space.xl,
  },
  tttGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  winCell: {
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
    borderRadius: radius.sm,
  },
  c4Board: {
    flexDirection: 'row',
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    overflow: 'hidden',
  },
  hole: {
    backgroundColor: color.bg.base,
    overflow: 'hidden',
  },
  winHole: {
    borderWidth: 2,
    borderColor: color.text.primary,
  },
  disc: {
    position: 'absolute',
  },
  discYou: {
    backgroundColor: color.text.primary,
  },
  discThem: {
    backgroundColor: color.text.tertiary,
  },
  thinking: {
    alignItems: 'center',
    marginTop: space.lg,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  result: {
    marginTop: space.xl,
    gap: space.lg,
  },
  resultActions: {
    flexDirection: 'row',
    gap: space.sm,
  },
}));
