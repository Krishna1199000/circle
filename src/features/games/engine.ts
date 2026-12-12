/** Game rules. Both players run them on their own board; moves travel over Realtime (see api.ts). */
export type Cell = 0 | 1 | 2; // 0 empty, 1 you, 2 opponent

// ─────────────────────────────────────────────────────────────
// Noughts & Crosses
// ─────────────────────────────────────────────────────────────
export const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export function tttWinner(b: Cell[]): { winner: Cell; line: number[] | null } {
  for (const line of TTT_LINES) {
    const [a, c, d] = line;
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return { winner: b[a], line };
  }
  return { winner: 0, line: null };
}

export const tttFull = (b: Cell[]) => b.every((c) => c !== 0);

// ─────────────────────────────────────────────────────────────
// Four in a Row (7 × 6)
// ─────────────────────────────────────────────────────────────
export const C4_COLS = 7;
export const C4_ROWS = 6;

export const c4Empty = (): Cell[][] => Array.from({ length: C4_ROWS }, () => Array<Cell>(C4_COLS).fill(0));

/** Row a disc would land in, or -1 if the column is full. Row 0 is the top. */
export function c4LandingRow(b: Cell[][], col: number) {
  for (let r = C4_ROWS - 1; r >= 0; r--) if (b[r][col] === 0) return r;
  return -1;
}

export function c4Drop(b: Cell[][], col: number, who: Cell): Cell[][] | null {
  const r = c4LandingRow(b, col);
  if (r < 0) return null;
  const next = b.map((row) => [...row]);
  next[r][col] = who;
  return next;
}

const DIRS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

export function c4Winner(b: Cell[][]): { winner: Cell; cells: [number, number][] | null } {
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      const who = b[r][c];
      if (!who) continue;
      for (const [dr, dc] of DIRS) {
        const cells: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= C4_ROWS || cc < 0 || cc >= C4_COLS || b[rr][cc] !== who) break;
          cells.push([rr, cc]);
        }
        if (cells.length === 4) return { winner: who, cells };
      }
    }
  }
  return { winner: 0, cells: null };
}

export const c4Full = (b: Cell[][]) => b[0].every((c) => c !== 0);

// ─────────────────────────────────────────────────────────────
// Dots & Boxes (5 × 5 dots, 4 × 4 boxes). Close a box, go again.
// One flat array so it travels and flips like the others:
//   [0, 20)  horizontal lines, row r (0–4), col c (0–3): r * 4 + c
//   [20, 40) vertical lines, row r (0–3), col c (0–4): 20 + r * 5 + c
//   [40, 56) boxes, row r, col c: 40 + r * 4 + c (who closed it)
// Lines hold who drew them, so the last few moves can be told apart.
// ─────────────────────────────────────────────────────────────
export const DB_N = 4;
export const DB_H = 0;
export const DB_V = 20;
export const DB_BOX = 40;
export const dbEmpty = (): Cell[] => Array<Cell>(56).fill(0);
export const dbH = (r: number, c: number) => DB_H + r * DB_N + c;
export const dbV = (r: number, c: number) => DB_V + r * (DB_N + 1) + c;
export const dbBox = (r: number, c: number) => DB_BOX + r * DB_N + c;

/** Draws line `i` for `who`; boxes it closes become theirs. `again` = they closed one and move again. */
export function dbDraw(b: Cell[], i: number, who: Cell): { board: Cell[]; again: boolean } | null {
  if (i < 0 || i >= DB_BOX || b[i]) return null;
  const next = [...b];
  next[i] = who;
  let again = false;
  for (let r = 0; r < DB_N; r++) {
    for (let c = 0; c < DB_N; c++) {
      const box = dbBox(r, c);
      if (next[box]) continue;
      if (next[dbH(r, c)] && next[dbH(r + 1, c)] && next[dbV(r, c)] && next[dbV(r, c + 1)]) {
        next[box] = who;
        again = true;
      }
    }
  }
  return { board: next, again };
}

export function dbScore(b: Cell[]) {
  let you = 0;
  let them = 0;
  for (let i = DB_BOX; i < DB_BOX + DB_N * DB_N; i++) {
    if (b[i] === 1) you++;
    else if (b[i] === 2) them++;
  }
  return { you, them, done: you + them === DB_N * DB_N };
}

// ─────────────────────────────────────────────────────────────
// Reversi (8 × 8). Each side starts on its own diagonal, so both players' starting boards agree
// once one of them is flipped: whoever is player "a" holds d5/e4.
// ─────────────────────────────────────────────────────────────
export const RV_N = 8;

export function rvEmpty(role: 'a' | 'b'): Cell[][] {
  const b = Array.from({ length: RV_N }, () => Array<Cell>(RV_N).fill(0));
  const mine: Cell = role === 'a' ? 1 : 2;
  const theirs: Cell = role === 'a' ? 2 : 1;
  b[3][4] = mine;
  b[4][3] = mine;
  b[3][3] = theirs;
  b[4][4] = theirs;
  return b;
}

const ALL_DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1], [0, 1],
  [1, -1], [1, 0], [1, 1],
];

/** Discs `who` would turn over by playing (r, c); empty when the move isn't allowed. */
export function rvFlips(b: Cell[][], r: number, c: number, who: Cell): [number, number][] {
  if (b[r][c]) return [];
  const other: Cell = who === 1 ? 2 : 1;
  const out: [number, number][] = [];
  for (const [dr, dc] of ALL_DIRS) {
    const run: [number, number][] = [];
    let rr = r + dr;
    let cc = c + dc;
    while (rr >= 0 && rr < RV_N && cc >= 0 && cc < RV_N && b[rr][cc] === other) {
      run.push([rr, cc]);
      rr += dr;
      cc += dc;
    }
    if (run.length && rr >= 0 && rr < RV_N && cc >= 0 && cc < RV_N && b[rr][cc] === who) out.push(...run);
  }
  return out;
}

export function rvMoves(b: Cell[][], who: Cell): [number, number][] {
  const moves: [number, number][] = [];
  for (let r = 0; r < RV_N; r++) for (let c = 0; c < RV_N; c++) if (rvFlips(b, r, c, who).length) moves.push([r, c]);
  return moves;
}

/** Plays (r, c) for `who`. `again` = the other side has no move, so `who` plays on. */
export function rvPlay(b: Cell[][], r: number, c: number, who: Cell): { board: Cell[][]; again: boolean } | null {
  const flips = rvFlips(b, r, c, who);
  if (!flips.length) return null;
  const next = b.map((row) => [...row]);
  next[r][c] = who;
  for (const [fr, fc] of flips) next[fr][fc] = who;
  const other: Cell = who === 1 ? 2 : 1;
  const again = rvMoves(next, other).length === 0 && rvMoves(next, who).length > 0;
  return { board: next, again };
}

export function rvScore(b: Cell[][]) {
  let you = 0;
  let them = 0;
  for (const row of b) for (const c of row) if (c === 1) you++;
  else if (c === 2) them++;
  const done = rvMoves(b, 1).length === 0 && rvMoves(b, 2).length === 0;
  return { you, them, done };
}

// ─────────────────────────────────────────────────────────────
// Five in a Row (11 × 11)
// ─────────────────────────────────────────────────────────────
export const G5_N = 11;
export const g5Empty = (): Cell[][] => Array.from({ length: G5_N }, () => Array<Cell>(G5_N).fill(0));

export function g5Winner(b: Cell[][]): { winner: Cell; cells: [number, number][] | null } {
  for (let r = 0; r < G5_N; r++) {
    for (let c = 0; c < G5_N; c++) {
      const who = b[r][c];
      if (!who) continue;
      for (const [dr, dc] of DIRS) {
        const cells: [number, number][] = [[r, c]];
        for (let k = 1; k < 5; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= G5_N || cc < 0 || cc >= G5_N || b[rr][cc] !== who) break;
          cells.push([rr, cc]);
        }
        if (cells.length === 5) return { winner: who, cells };
      }
    }
  }
  return { winner: 0, cells: null };
}

export const g5Full = (b: Cell[][]) => b.every((row) => row.every((c) => c !== 0));

// ─────────────────────────────────────────────────────────────
// Names
// ─────────────────────────────────────────────────────────────
export const GAME_NAMES = {
  tictactoe: 'Noughts & Crosses',
  connect4: 'Four in a Row',
  dots: 'Dots & Boxes',
  reversi: 'Reversi',
  gomoku: 'Five in a Row',
} as const;

/** What each side plays as: [you, them] */
export const GAME_PIECES = {
  tictactoe: ['Cross', 'Nought'],
  connect4: ['Solid', 'Grey'],
  dots: ['Solid lines', 'Grey lines'],
  reversi: ['Solid', 'Grey'],
  gomoku: ['Solid', 'Grey'],
} as const;
