import React, { useMemo } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { color, hairline, radius, screenPadding, themedStyles } from '@/ui';
import { DB_N, G5_N, RV_N, dbBox, dbH, dbV, rvMoves, type Cell } from './engine';

/** The three newer boards. Same idea as the first two: you are 1, they are 2, the board is the truth. */

// ─────────────────────────────────────────────────────────────
// Dots & Boxes
// ─────────────────────────────────────────────────────────────
export function DotsAndBoxes({ board, myTurn, onDraw }: { board: Cell[]; myTurn: boolean; onDraw: (i: number) => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min(width - screenPadding * 2, 340);
  const pad = 14;
  const s = (size - pad * 2) / DB_N;
  const hit = 30;
  const thick = 4;
  const dot = 10;
  const reduce = useReducedMotion();

  const lineStyle = (who: Cell) => (who === 1 ? styles.lineYou : who === 2 ? styles.lineThem : styles.lineEmpty);

  const lines: React.ReactNode[] = [];
  for (let r = 0; r <= DB_N; r++) {
    for (let c = 0; c < DB_N; c++) {
      const i = dbH(r, c);
      lines.push(
        <Pressable
          key={`h${i}`}
          onPress={() => onDraw(i)}
          disabled={!myTurn || !!board[i]}
          style={[styles.hitH, { left: pad + c * s + dot / 2, top: pad + r * s - hit / 2, width: s - dot, height: hit }]}
          accessibilityRole="button"
          accessibilityLabel={`Line across, row ${r + 1}, gap ${c + 1}${board[i] ? ', drawn' : ''}`}
        >
          <View style={[styles.barH, { height: board[i] ? thick : hairline * 2 }, lineStyle(board[i])]} />
        </Pressable>,
      );
    }
  }
  for (let r = 0; r < DB_N; r++) {
    for (let c = 0; c <= DB_N; c++) {
      const i = dbV(r, c);
      lines.push(
        <Pressable
          key={`v${i}`}
          onPress={() => onDraw(i)}
          disabled={!myTurn || !!board[i]}
          style={[styles.hitV, { left: pad + c * s - hit / 2, top: pad + r * s + dot / 2, width: hit, height: s - dot }]}
          accessibilityRole="button"
          accessibilityLabel={`Line down, column ${c + 1}, gap ${r + 1}${board[i] ? ', drawn' : ''}`}
        >
          <View style={[styles.barV, { width: board[i] ? thick : hairline * 2 }, lineStyle(board[i])]} />
        </Pressable>,
      );
    }
  }

  return (
    <View style={{ width: size, height: size }}>
      {/* Closed boxes, under the lines */}
      {Array.from({ length: DB_N * DB_N }, (_, k) => {
        const r = Math.floor(k / DB_N);
        const c = k % DB_N;
        const who = board[dbBox(r, c)];
        if (!who) return null;
        return (
          <Animated.View
            key={`b${k}`}
            entering={reduce ? undefined : FadeIn.duration(260)}
            style={[styles.box, who === 1 ? styles.boxYou : styles.boxThem, { left: pad + c * s + 3, top: pad + r * s + 3, width: s - 6, height: s - 6 }]}
          />
        );
      })}
      {lines}
      {Array.from({ length: (DB_N + 1) * (DB_N + 1) }, (_, k) => {
        const r = Math.floor(k / (DB_N + 1));
        const c = k % (DB_N + 1);
        return <View key={`d${k}`} pointerEvents="none" style={[styles.dot, { width: dot, height: dot, borderRadius: dot / 2, left: pad + c * s - dot / 2, top: pad + r * s - dot / 2 }]} />;
      })}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Reversi
// ─────────────────────────────────────────────────────────────
export function Reversi({ board, myTurn, onPlay }: { board: Cell[][]; myTurn: boolean; onPlay: (r: number, c: number) => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min(width - screenPadding * 2, 360);
  const cell = size / RV_N;
  const disc = cell * 0.78;
  const hints = useMemo(() => (myTurn ? new Set(rvMoves(board, 1).map(([r, c]) => r * RV_N + c)) : new Set<number>()), [board, myTurn]);

  return (
    <View style={[styles.grid, { width: size, height: size }]}>
      {board.map((row, r) =>
        row.map((who, c) => {
          const hint = hints.has(r * RV_N + c);
          return (
            <Pressable
              key={`${r}-${c}`}
              onPress={() => onPlay(r, c)}
              disabled={!hint}
              style={[styles.cell, { width: cell, height: cell }]}
              accessibilityRole="button"
              accessibilityLabel={`Row ${r + 1}, column ${c + 1}${who === 1 ? ', yours' : who === 2 ? ', theirs' : hint ? ', you can play here' : ''}`}
            >
              {who ? (
                <Animated.View
                  key={who}
                  entering={ZoomIn.duration(200)}
                  style={[{ width: disc, height: disc, borderRadius: disc / 2 }, who === 1 ? styles.discYou : styles.discThem]}
                />
              ) : hint ? (
                <View style={[styles.hint, { width: cell * 0.22, height: cell * 0.22, borderRadius: cell }]} />
              ) : null}
            </Pressable>
          );
        }),
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Five in a Row
// ─────────────────────────────────────────────────────────────
export function FiveInARow({ board, myTurn, win, onPlay }: { board: Cell[][]; myTurn: boolean; win: [number, number][] | null; onPlay: (r: number, c: number) => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min(width - screenPadding * 2, 380);
  const cell = size / G5_N;
  const stone = cell * 0.76;
  const isWin = (r: number, c: number) => !!win?.some(([wr, wc]) => wr === r && wc === c);

  return (
    <View style={[styles.grid, { width: size, height: size }]}>
      {board.map((row, r) =>
        row.map((who, c) => (
          <Pressable
            key={`${r}-${c}`}
            onPress={() => onPlay(r, c)}
            disabled={!myTurn || !!who}
            style={[styles.cell, { width: cell, height: cell }, isWin(r, c) && styles.winCell]}
            accessibilityRole="button"
            accessibilityLabel={`Row ${r + 1}, column ${c + 1}${who === 1 ? ', yours' : who === 2 ? ', theirs' : ''}`}
          >
            {who ? <Animated.View entering={ZoomIn.duration(180)} style={[{ width: stone, height: stone, borderRadius: stone / 2 }, who === 1 ? styles.discYou : styles.discThem]} /> : null}
          </Pressable>
        )),
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  hitH: {
    position: 'absolute',
    justifyContent: 'center',
  },
  hitV: {
    position: 'absolute',
    alignItems: 'center',
  },
  barH: {
    width: '100%',
    borderRadius: 2,
  },
  barV: {
    height: '100%',
    borderRadius: 2,
  },
  lineEmpty: {
    backgroundColor: color.line.strong,
  },
  lineYou: {
    backgroundColor: color.text.primary,
  },
  lineThem: {
    backgroundColor: color.text.tertiary,
  },
  dot: {
    position: 'absolute',
    backgroundColor: color.text.secondary,
  },
  box: {
    position: 'absolute',
    borderRadius: radius.xs,
  },
  boxYou: {
    backgroundColor: color.accent.primary,
    opacity: 0.35,
  },
  boxThem: {
    backgroundColor: color.fill.secondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: radius.lg,
    backgroundColor: color.bg.raised,
    borderWidth: hairline,
    borderColor: color.line.subtle,
    overflow: 'hidden',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: hairline / 2,
    borderColor: color.line.subtle,
  },
  winCell: {
    backgroundColor: color.fill.secondary,
  },
  discYou: {
    backgroundColor: color.text.primary,
  },
  discThem: {
    backgroundColor: color.text.tertiary,
  },
  hint: {
    backgroundColor: color.line.strong,
  },
}));
