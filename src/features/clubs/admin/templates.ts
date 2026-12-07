import type { FloorShape, LayoutDraft, ShapeKind, TableKind } from '@/types/clubs';

type DraftTable = LayoutDraft['tables'][number];

export const CANVAS = { width: 1000, height: 700 };

export function makeTable(p: Partial<DraftTable> & { label: string; x: number; y: number }): DraftTable {
  const kind: TableKind = p.kind ?? 'table';
  const round = p.shape === 'round';
  const size = kind === 'vip' ? { w: 130, h: 95 } : kind === 'booth' ? { w: 110, h: 80 } : kind === 'bar' ? { w: 120, h: 40 } : round ? { w: 75, h: 75 } : { w: 85, h: 65 };
  const seats = kind === 'vip' ? [8, 12] : kind === 'booth' ? [5, 8] : kind === 'bar' ? [2, 4] : [2, 6];
  return {
    kind,
    shape: p.shape ?? 'rect',
    zone: p.zone ?? '',
    seats_min: p.seats_min ?? seats[0],
    seats_max: p.seats_max ?? seats[1],
    min_spend: p.min_spend ?? (kind === 'vip' ? 40000 : kind === 'booth' ? 15000 : kind === 'bar' ? 3000 : 8000),
    rotation: 0,
    w: p.w ?? size.w,
    h: p.h ?? size.h,
    ...p,
  };
}

const AREA_SIZE: Record<ShapeKind, { w: number; h: number; label: string }> = {
  stage: { w: 300, h: 90, label: 'Stage' },
  dj: { w: 120, h: 50, label: 'DJ' },
  dancefloor: { w: 320, h: 220, label: 'Dance floor' },
  bar: { w: 300, h: 60, label: 'Bar' },
  entry: { w: 130, h: 55, label: 'Entry' },
  lounge: { w: 260, h: 140, label: 'Lounge' },
  wall: { w: 200, h: 12, label: '' },
  label: { w: 160, h: 40, label: 'Zone' },
};

export function makeShape(kind: ShapeKind, id: string, at?: { x: number; y: number }, label?: string): FloorShape {
  const a = AREA_SIZE[kind];
  return {
    id,
    kind,
    label: label ?? a.label,
    w: a.w,
    h: a.h,
    x: at?.x ?? Math.round((CANVAS.width - a.w) / 2),
    y: at?.y ?? Math.round((CANVAS.height - a.h) / 2),
  };
}

const s = (kind: ShapeKind, i: number, x: number, y: number, w: number, h: number, label?: string): FloorShape => ({
  id: `t${i}`,
  kind,
  label: label ?? AREA_SIZE[kind].label,
  x,
  y,
  w,
  h,
});

export interface Template {
  key: string;
  name: string;
  hint: string;
  build: () => Pick<LayoutDraft, 'shapes' | 'tables'>;
}

export const TEMPLATES: Template[] = [
  {
    key: 'club',
    name: 'Club with a stage',
    hint: 'Stage, dance floor, booths down the sides, two VIP sections',
    build: () => ({
      shapes: [
        s('stage', 1, 350, 20, 300, 80),
        s('dj', 2, 440, 105, 120, 45),
        s('dancefloor', 3, 300, 170, 400, 260),
        s('bar', 4, 20, 580, 380, 70, 'Main bar'),
        s('entry', 5, 840, 625, 140, 55),
      ],
      tables: [
        makeTable({ label: 'V1', kind: 'vip', x: 175, y: 25, zone: 'VIP' }),
        makeTable({ label: 'V2', kind: 'vip', x: 695, y: 25, zone: 'VIP' }),
        ...[0, 1, 2, 3].map((i) => makeTable({ label: `B${i + 1}`, kind: 'booth', x: 30, y: 150 + i * 105, zone: 'Booths' })),
        ...[0, 1, 2, 3].map((i) => makeTable({ label: `T${i + 1}`, shape: 'round', x: 870, y: 150 + i * 105 })),
        ...[0, 1, 2].map((i) => makeTable({ label: `T${i + 5}`, shape: 'round', x: 430 + i * 110, y: 470 })),
      ],
    }),
  },
  {
    key: 'lounge',
    name: 'Bar & lounge',
    hint: 'Long bar, a grid of tables, a lounge corner',
    build: () => ({
      shapes: [s('bar', 1, 100, 20, 800, 65, 'Bar'), s('lounge', 2, 700, 430, 270, 170, 'Lounge'), s('entry', 3, 430, 630, 140, 55)],
      tables: [
        ...[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => makeTable({ label: `T${r * 4 + c + 1}`, x: 60 + c * 150, y: 140 + r * 140 }))),
        makeTable({ label: 'L1', kind: 'booth', x: 720, y: 460 }),
        makeTable({ label: 'L2', kind: 'booth', x: 845, y: 460 }),
        ...[0, 1, 2].map((i) => makeTable({ label: `S${i + 1}`, kind: 'bar', x: 150 + i * 250, y: 95, zone: 'Bar' })),
      ],
    }),
  },
  {
    key: 'rooftop',
    name: 'Rooftop',
    hint: 'DJ deck, cabanas along the edge, high tables in the middle',
    build: () => ({
      shapes: [
        s('dj', 1, 430, 20, 140, 55, 'DJ deck'),
        s('bar', 2, 20, 200, 80, 300, 'Bar'),
        s('dancefloor', 3, 330, 100, 340, 170, 'Floor'),
        s('entry', 4, 860, 20, 120, 55),
      ],
      tables: [
        ...[0, 1, 2, 3, 4].map((i) => makeTable({ label: `C${i + 1}`, kind: 'vip', x: 150 + i * 160, y: 580, w: 140, h: 95, zone: 'Cabanas', seats_min: 6, seats_max: 10, min_spend: 30000 })),
        ...[0, 1, 2, 3, 4].map((i) => makeTable({ label: `H${i + 1}`, shape: 'round', x: 170 + i * 150, y: 330, w: 65, h: 65, seats_min: 2, seats_max: 4, min_spend: 5000 })),
        ...[0, 1, 2, 3].map((i) => makeTable({ label: `H${i + 6}`, shape: 'round', x: 245 + i * 150, y: 450, w: 65, h: 65, seats_min: 2, seats_max: 4, min_spend: 5000 })),
      ],
    }),
  },
];
