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
