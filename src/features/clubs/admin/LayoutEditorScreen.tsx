import { scheduleOnRN } from 'react-native-worklets';
import React, { useCallback, useRef, useState } from 'react';
import { LayoutChangeEvent, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Image as SvgImage, Rect } from 'react-native-svg';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Button,
  Chip,
  Header,
  Icon,
  IconButton,
  Input,
  Skeleton,
  StateView,
  Text,
  ToggleRow,
  color,
  hairline,
  radius,
  screenPadding,
  space,
  themedStyles,
  toast,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { Stepper } from '@/features/explore/components';
import type { ClubAdminHome, FloorShape, LayoutDraft, ShapeKind, TableKind } from '@/types/clubs';
import { DraftUnavailable, draftLayoutFromPhoto, uploadClubImage, useClubAdmin, useSaveLayout } from '../api';
import { FloorShapeView, FloorTableView } from '../FloorMap';
import { CANVAS, TEMPLATES, makeShape, makeTable } from './templates';

type ETable = LayoutDraft['tables'][number] & { key: string };
type Sel = { type: 'table' | 'shape'; key: string } | null;

const GRID = 5;
const snap = (v: number) => Math.round(v / GRID) * GRID;
let seq = 0;
const nextKey = (p: string) => `${p}${Date.now().toString(36)}${++seq}`;

const TABLE_KINDS: { kind: TableKind; label: string }[] = [
  { kind: 'table', label: 'Table' },
  { kind: 'booth', label: 'Booth' },
  { kind: 'vip', label: 'VIP' },
  { kind: 'bar', label: 'Bar seats' },
];
const AREAS: { kind: ShapeKind; label: string }[] = [
  { kind: 'stage', label: 'Stage' },
  { kind: 'dj', label: 'DJ' },
  { kind: 'dancefloor', label: 'Dance floor' },
  { kind: 'bar', label: 'Bar' },
  { kind: 'entry', label: 'Entry' },
  { kind: 'lounge', label: 'Lounge' },
  { kind: 'wall', label: 'Wall' },
  { kind: 'label', label: 'Text' },
];

export function LayoutEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const admin = useClubAdmin(id);
  if (!admin.data) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.pad}>
          <Header back />
          {admin.isError ? (
            <StateView title={friendlyError(admin.error, "Couldn't load this club.")} actionLabel="Try again" onAction={() => admin.refetch()} />
          ) : (
            <Skeleton height={260} corner={radius.lg} />
          )}
        </View>
      </SafeAreaView>
    );
  }
  return <Editor venue={id} home={admin.data} />;
}

function Editor({ venue, home }: { venue: string; home: ClubAdminHome }) {
  const router = useRouter();
  const save = useSaveLayout(venue);
  const [shapes, setShapes] = useState<FloorShape[]>(home.layout?.shapes ?? []);
  const [tables, setTables] = useState<ETable[]>(() => home.tables.map((t) => ({ ...t, key: t.id })));
  const [background, setBackground] = useState<string | null>(home.layout?.background ?? null);
  const [showPhoto, setShowPhoto] = useState(true);
  const [sel, setSel] = useState<Sel>(null);
  const [busy, setBusy] = useState<null | 'upload' | 'draft'>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const dragFrom = useRef<{ type: 'table' | 'shape'; key: string; x: number; y: number } | null>(null);

  const k = box.w > 0 ? CANVAS.width / box.w : 1;
  const table = sel?.type === 'table' ? tables.find((t) => t.key === sel.key) ?? null : null;
  const shape = sel?.type === 'shape' ? shapes.find((s) => s.id === sel.key) ?? null : null;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setBox({ w, h: (w * CANVAS.height) / CANVAS.width });
  };

  // ── hit testing in canvas units ──
  const hitAt = useCallback(
    (sx: number, sy: number): Sel => {
      const x = sx * k;
      const y = sy * k;
      const pad = 8;
      const inside = (b: { x: number; y: number; w: number; h: number }) => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
      const t = tables.filter(inside).sort((a, b) => a.w * a.h - b.w * b.h)[0];
      if (t) return { type: 'table', key: t.key };
      const s = shapes.filter(inside).sort((a, b) => a.w * a.h - b.w * b.h)[0];
      return s ? { type: 'shape', key: s.id } : null;
    },
    [k, shapes, tables],
  );

  const onTap = (sx: number, sy: number) => {
    const hit = hitAt(sx, sy);
    if (hit) haptics.selection();
    setSel(hit);
  };

  const onDragStart = (sx: number, sy: number) => {
    const hit = hitAt(sx, sy);
    if (!hit) {
      dragFrom.current = null;
      return;
    }
    const item = hit.type === 'table' ? tables.find((t) => t.key === hit.key) : shapes.find((s) => s.id === hit.key);
    if (!item) return;
    setSel(hit);
    dragFrom.current = { ...hit, x: item.x, y: item.y };
  };

  const onDrag = (dx: number, dy: number) => {
    const from = dragFrom.current;
    if (!from) return;
    const move = <T extends { x: number; y: number; w: number; h: number }>(it: T): T => ({
      ...it,
      x: Math.max(0, Math.min(CANVAS.width - it.w, snap(from.x + dx * k))),
      y: Math.max(0, Math.min(CANVAS.height - it.h, snap(from.y + dy * k))),
    });
    if (from.type === 'table') setTables((l) => l.map((t) => (t.key === from.key ? move(t) : t)));
    else setShapes((l) => l.map((s) => (s.id === from.key ? move(s) : s)));
  };

  const tap = Gesture.Tap()
    .maxDuration(350)
    .onEnd((e, ok) => {
      if (ok) scheduleOnRN(onTap, e.x, e.y);
    });
  const pan = Gesture.Pan()
    .minDistance(4)
    .onStart((e) => scheduleOnRN(onDragStart, e.x, e.y))
    .onUpdate((e) => scheduleOnRN(onDrag, e.translationX, e.translationY))
    .onEnd(() => scheduleOnRN(haptics.selection));
  const gesture = Gesture.Exclusive(pan, tap);

  // ── editing ──
  const patchTable = (p: Partial<ETable>) => table && setTables((l) => l.map((t) => (t.key === table.key ? { ...t, ...p } : t)));
  const patchShape = (p: Partial<FloorShape>) => shape && setShapes((l) => l.map((s) => (s.id === shape.id ? { ...s, ...p } : s)));

  const nextLabel = (prefix: string) => {
    const used = new Set(tables.map((t) => t.label.toUpperCase()));
    let i = 1;
    while (used.has(`${prefix}${i}`)) i++;
    return `${prefix}${i}`;
  };
  const freeSpot = (w: number, h: number) => {
    // Centre, nudged down-right until it doesn't sit exactly on something else
    let x = snap((CANVAS.width - w) / 2);
    let y = snap((CANVAS.height - h) / 2);
    while ([...tables, ...shapes].some((o) => o.x === x && o.y === y) && y < CANVAS.height - h - 20) {
      x += 20;
      y += 20;
    }
    return { x, y };
  };

  const addTable = (kind: TableKind, round = false) => {
    const prefix = kind === 'vip' ? 'V' : kind === 'booth' ? 'B' : kind === 'bar' ? 'S' : 'T';
    const base = makeTable({ label: nextLabel(prefix), kind, shape: round ? 'round' : 'rect', x: 0, y: 0 });
    const t: ETable = { ...base, ...freeSpot(base.w, base.h), key: nextKey('n') };
    setTables((l) => [...l, t]);
    setSel({ type: 'table', key: t.key });
    haptics.light();
  };
  const addArea = (kind: ShapeKind) => {
    const base = makeShape(kind, nextKey('s'));
    const s = { ...base, ...freeSpot(base.w, base.h) };
    setShapes((l) => [...l, s]);
    setSel({ type: 'shape', key: s.id });
    haptics.light();
  };
  const duplicate = () => {
    if (!table) return;
    const prefix = table.label.replace(/\d+$/, '') || 'T';
    const t: ETable = { ...table, id: undefined, key: nextKey('n'), label: nextLabel(prefix), x: Math.min(CANVAS.width - table.w, table.x + table.w + 15), y: table.y };
    setTables((l) => [...l, t]);
    setSel({ type: 'table', key: t.key });
  };
  const remove = () => {
    if (table) setTables((l) => l.filter((t) => t.key !== table.key));
    if (shape) setShapes((l) => l.filter((s) => s.id !== shape.id));
    setSel(null);
  };
  const nudge = (dx: number, dy: number) => {
    const move = <T extends { x: number; y: number; w: number; h: number }>(it: T): T => ({
      ...it,
      x: Math.max(0, Math.min(CANVAS.width - it.w, it.x + dx)),
      y: Math.max(0, Math.min(CANVAS.height - it.h, it.y + dy)),
    });
    if (table) setTables((l) => l.map((t) => (t.key === table.key ? move(t) : t)));
    if (shape) setShapes((l) => l.map((s) => (s.id === shape.id ? move(s) : s)));
  };

  const replaceAll = async (next: Pick<LayoutDraft, 'shapes' | 'tables'>, what: string) => {
    if ((tables.length || shapes.length) && !(await confirm(`Replace the map with ${what}?`, 'What you have now goes. Nothing is saved until you tap Save.', 'Replace'))) {
      return;
    }
    setShapes(next.shapes.map((s, i) => ({ ...s, id: s.id || `s${i}` })));
    setTables(next.tables.map((t) => ({ ...t, id: undefined, key: nextKey('n') })));
    setSel(null);
    haptics.success();
  };

  const pickPhoto = async (draft: boolean) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (res.canceled || !res.assets[0]) return;
    setBusy('upload');
    try {
      const url = await uploadClubImage(venue, res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg');
      setBackground(url);
      setShowPhoto(true);
      if (!draft) return;
      setBusy('draft');
      const out = await draftLayoutFromPhoto(venue, url);
      if (out.tables.length === 0 && out.shapes.length === 0) {
        toast("Couldn't find tables in that photo. Trace over it instead.");
        return;
      }
      await replaceAll(out, `the draft (${out.tables.length} tables)`);
      toast('Draft ready. Check every table: labels, seats and minimum spend.');
    } catch (e) {
      if (e instanceof DraftUnavailable) toast("Drafting from a photo isn't on yet. The photo is behind the map, so you can trace over it.");
      else if (e instanceof Error && /unreadable/.test(e.message)) toast("That doesn't look like a floor plan. Try a clearer photo, or trace over it.", 'danger');
      else if (e instanceof Error && /rate_limited/.test(e.message)) toast("That's a lot of drafts today. Try again tomorrow, or trace over the photo.", 'danger');
      else toast(friendlyError(e, "Couldn't use that photo."), 'danger');
    } finally {
      setBusy(null);
    }
  };

  const onSave = () => {
    const labels = new Set<string>();
    for (const t of tables) {
      const l = t.label.trim().toUpperCase();
      if (!l) return toast('Every table needs a label.', 'danger');
      if (labels.has(l)) return toast(`Two tables are called ${t.label}. Give each its own label.`, 'danger');
      labels.add(l);
    }
    save.mutate(
      {
        width: CANVAS.width,
        height: CANVAS.height,
        background,
        shapes,
        tables: tables.map(({ key: _key, ...t }) => ({
          ...t,
          label: t.label.trim(),
          seats_min: Math.min(t.seats_min, t.seats_max),
          x: Math.round(t.x),
          y: Math.round(t.y),
          w: Math.round(t.w),
          h: Math.round(t.h),
        })),
      },
      {
        onSuccess: () => {
          haptics.success();
          toast('Floor map saved.');
          router.back();
        },
        onError: (e) => toast(friendlyError(e, "Couldn't save the map."), 'danger'),
      },
    );
  };

  const empty = tables.length === 0 && shapes.length === 0;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.pad}>
        <Header back overline={home.venue.name} title="Floor map" right={<Button title="Save" size="sm" onPress={onSave} loading={save.isPending} />} />
      </View>

      <View style={styles.canvasWrap} onLayout={onLayout}>
        <GestureDetector gesture={gesture}>
          <View style={[styles.canvas, { height: box.h || undefined }]}>
            {box.w > 0 ? (
              <Svg width={box.w} height={box.h} viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}>
                <Rect width={CANVAS.width} height={CANVAS.height} fill={color.bg.raised} />
                {background && showPhoto ? (
                  <SvgImage href={{ uri: background }} width={CANVAS.width} height={CANVAS.height} opacity={0.35} preserveAspectRatio="xMidYMid meet" />
                ) : null}
                {shapes.map((s) => (
                  <FloorShapeView key={s.id} s={s} outline={sel?.type === 'shape' && sel.key === s.id} />
                ))}
                {tables.map((t) => (
                  <FloorTableView key={t.key} t={t} outline={sel?.type === 'table' && sel.key === t.key} />
                ))}
              </Svg>
            ) : null}
          </View>
        </GestureDetector>
        {busy ? (
          <View style={styles.busy}>
            <Text variant="secondaryMedium">{busy === 'draft' ? 'Reading your floor plan… (about a minute)' : 'Uploading…'}</Text>
          </View>
        ) : null}
      </View>
      <Text variant="caption" tone="tertiary" align="center" style={styles.hint}>
        Tap to select. Drag to move. {tables.length} tables · {tables.reduce((n, t) => n + t.seats_max, 0)} seats
      </Text>

      <ScrollView contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled">
        {table ? (
          <View style={styles.gap}>
            <View style={styles.headRow}>
              <Text variant="title" style={styles.flex}>
                {table.label || 'Table'}
              </Text>
              <IconButton name="copy" size={18} onPress={duplicate} accessibilityLabel="Duplicate table" />
              <IconButton name="trash" size={18} onPress={remove} accessibilityLabel="Delete table" />
            </View>
            <View style={styles.pair}>
              <View style={styles.flex}>
                <Input label="Label" value={table.label} maxLength={12} autoCapitalize="characters" onChangeText={(v) => patchTable({ label: v })} />
              </View>
              <View style={styles.flex}>
                <Input label="Area" value={table.zone} maxLength={30} placeholder="e.g. Mezzanine" onChangeText={(v) => patchTable({ zone: v })} />
              </View>
            </View>
            <View style={styles.chips}>
              {TABLE_KINDS.map((o) => (
                <Chip key={o.kind} label={o.label} selected={table.kind === o.kind} onPress={() => patchTable({ kind: o.kind })} />
              ))}
              <Chip label={table.shape === 'round' ? 'Round' : 'Square'} onPress={() => patchTable({ shape: table.shape === 'round' ? 'rect' : 'round' })} />
            </View>
            <Stepper label="Fewest people" value={table.seats_min} min={1} max={table.seats_max} onChange={(v) => patchTable({ seats_min: v })} />
            <Stepper label="Most people" value={table.seats_max} min={Math.max(1, table.seats_min)} max={50} onChange={(v) => patchTable({ seats_max: v })} />
            <Input
              label="Minimum spend"
              prefix="₹"
              keyboardType="number-pad"
              value={String(table.min_spend)}
              onChangeText={(v) => patchTable({ min_spend: Math.min(10_000_000, Number(v.replace(/\D/g, '')) || 0) })}
              hint="What the group spends on food and drinks. You can change it per night."
            />
            <SizeControls item={table} onChange={(p) => patchTable(p)} onNudge={nudge} />
          </View>
        ) : shape ? (
          <View style={styles.gap}>
            <View style={styles.headRow}>
              <Text variant="title" style={styles.flex}>
                {shape.label || AREAS.find((a) => a.kind === shape.kind)?.label}
              </Text>
              <IconButton name="trash" size={18} onPress={remove} accessibilityLabel="Delete area" />
            </View>
            <View style={styles.chips}>
              {AREAS.map((o) => (
                <Chip key={o.kind} label={o.label} selected={shape.kind === o.kind} onPress={() => patchShape({ kind: o.kind })} />
              ))}
            </View>
            {shape.kind !== 'wall' ? <Input label="Label" value={shape.label} maxLength={30} onChangeText={(v) => patchShape({ label: v })} /> : null}
            <SizeControls item={shape} onChange={(p) => patchShape(p)} onNudge={nudge} />
          </View>
        ) : (
          <View style={styles.gap}>
            {empty ? (
              <>
                <Text variant="overline" tone="tertiary">
                  Start from
                </Text>
                {TEMPLATES.map((t) => (
                  <Button key={t.key} title={t.name} variant="secondary" onPress={() => replaceAll(t.build(), t.name)} />
                ))}
              </>
            ) : null}

            <Text variant="overline" tone="tertiary" style={styles.section}>
              From a photo
            </Text>
            <Text variant="caption" tone="secondary">
              The fire-exit plan on the wall works well: it's drawn to scale.
            </Text>
            <Button title="Draft the map from a photo" icon={<Icon name="image" size={18} color={color.accent.on} />} onPress={() => pickPhoto(true)} disabled={!!busy} />
            <Button title="Just trace over a photo" variant="ghost" onPress={() => pickPhoto(false)} disabled={!!busy} />
            {background ? <ToggleRow title="Show the photo behind the map" value={showPhoto} onChange={setShowPhoto} /> : null}

            <Text variant="overline" tone="tertiary" style={styles.section}>
              Add a table
            </Text>
            <View style={styles.chips}>
              <Chip label="+ Table" onPress={() => addTable('table')} />
              <Chip label="+ Round table" onPress={() => addTable('table', true)} />
              <Chip label="+ Booth" onPress={() => addTable('booth')} />
              <Chip label="+ VIP" onPress={() => addTable('vip')} />
              <Chip label="+ Bar seats" onPress={() => addTable('bar')} />
            </View>
            <Text variant="overline" tone="tertiary" style={styles.section}>
              Add part of the room
            </Text>
            <View style={styles.chips}>
              {AREAS.map((a) => (
                <Chip key={a.kind} label={`+ ${a.label}`} onPress={() => addArea(a.kind)} />
              ))}
            </View>
            {!empty ? <Button title="Start over" variant="ghost" onPress={() => replaceAll({ shapes: [], tables: [] }, 'an empty floor')} /> : null}
          </View>
        )}
      </ScrollView>
      {sel ? (
        <View style={styles.pad}>
          <Button title="Done" variant="secondary" onPress={() => setSel(null)} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function SizeControls({
  item,
  onChange,
  onNudge,
}: {
  item: { w: number; h: number };
  onChange: (p: { w?: number; h?: number }) => void;
  onNudge: (dx: number, dy: number) => void;
}) {
  return (
    <View style={styles.gap}>
      <Stepper label="Width" value={Math.round(item.w)} min={10} max={CANVAS.width} increment={10} onChange={(w) => onChange({ w })} />
      <Stepper label="Height" value={Math.round(item.h)} min={10} max={CANVAS.height} increment={10} onChange={(h) => onChange({ h })} />
      <View style={styles.nudge}>
        <Text variant="body" style={styles.flex}>
          Nudge
        </Text>
        <IconButton name="prev" size={18} outlined onPress={() => onNudge(-GRID, 0)} accessibilityLabel="Move left" />
        <IconButton name="down" size={18} outlined onPress={() => onNudge(0, GRID)} accessibilityLabel="Move down" />
        <IconButton name="send" size={18} outlined onPress={() => onNudge(0, -GRID)} accessibilityLabel="Move up" />
        <IconButton name="chevron" size={18} outlined onPress={() => onNudge(GRID, 0)} accessibilityLabel="Move right" />
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.bg.canvas },
  pad: { paddingHorizontal: screenPadding },
  canvasWrap: { marginHorizontal: screenPadding, borderRadius: radius.lg, overflow: 'hidden', borderWidth: hairline, borderColor: color.line.subtle },
  canvas: { width: '100%', aspectRatio: CANVAS.width / CANVAS.height },
  busy: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.scrim,
  },
  hint: { marginTop: space.sm },
  panel: { paddingHorizontal: screenPadding, paddingTop: space.lg, paddingBottom: space.xxxl },
  gap: { gap: space.md },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pair: { flexDirection: 'row', gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  section: { marginTop: space.lg },
  nudge: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
}));
