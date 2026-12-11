import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Button,
  Divider,
  Header,
  Icon,
  Segmented,
  Sheet,
  Skeleton,
  StateView,
  Text,
  color,
  hairline,
  radius,
  screenPadding,
  space,
  themedStyles,
  toast,
} from '@/ui';
import { haptics } from '@/lib/haptics';
import { errorCode, friendlyError } from '@/lib/errors';
import { Stepper } from '@/features/explore/components';
import { price, timeLabel, whenLabel } from '@/features/explore/format';
import type { ClubBooking, NightEntry, NightTable, TableState } from '@/types/clubs';
import { useCancelBooking, useClubNight, useConfirmBooking, useHoldBooking } from './api';
import { FloorMap, TABLE_STATES } from './FloorMap';

type Tab = 'entry' | 'tables';

const KIND_LABEL: Record<NightTable['kind'], string> = { table: 'Table', booth: 'Booth', vip: 'VIP', bar: 'Bar seats' };

export function NightScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const q = useClubNight(id);
  const hold = useHoldBooking(id);
  const [tab, setTab] = useState<Tab>('entry');
  const [entryId, setEntryId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [tableId, setTableId] = useState<string | null>(null);
  const [guests, setGuests] = useState(2);
  const [held, setHeld] = useState<ClubBooking | null>(null);

  const d = q.data;
  const hasTables = !!d?.layout && d.tables.length > 0 && d.night.tables_open;
  const entry = d?.entries.find((e) => e.id === entryId) ?? null;
  const table = d?.tables.find((t) => t.id === tableId) ?? null;

  // Someone else booked the table you were looking at
  useEffect(() => {
    if (table && table.state === 'taken') {
      setTableId(null);
      toast('Someone just booked that table.', 'danger');
    }
  }, [table]);

  if (q.isError) {
    const gone = errorCode(q.error) === 'not_found';
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.padded}>
          <Header back />
          <StateView
            icon="calendar"
            title={gone ? "This night isn't on any more." : "Couldn't load this night."}
            body={gone ? 'The club may have changed its plans.' : 'Check your connection and try again.'}
            actionLabel={gone ? 'Go back' : 'Try again'}
            onAction={() => (gone ? router.back() : q.refetch())}
          />
        </View>
      </SafeAreaView>
    );
  }

  if (!d) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={[styles.padded, styles.loading]}>
          <Header back />
          <Skeleton height={28} width="70%" />
          <Skeleton height={16} width="45%" />
          <Skeleton height={220} corner={radius.lg} />
        </View>
      </SafeAreaView>
    );
  }

  const n = d.night;
  const over = Date.parse(n.ends_at) < Date.now();

  const pickTable = (tid: string) => {
    const t = d.tables.find((x) => x.id === tid);
    if (!t) return;
    if (t.state === 'taken') return toast('That table is booked. Pick another one?');
    if (t.state === 'closed') return toast("That table isn't open tonight.");
    if (t.state === 'yours') return toast("That one's already yours. It's in your plans.");
    haptics.selection();
    setTableId(t.id);
    setGuests(Math.max(t.seats_min, Math.min(t.seats_max, guests)));
  };

  const submit = () => {
    const args = tab === 'entry' && entry ? { kind: 'entry' as const, item: entry.id, qty } : table ? { kind: 'table' as const, item: table.id, guests } : null;
    if (!args) return;
    haptics.light();
    hold.mutate(args, {
      onSuccess: (b) => setHeld(b),
      onError: (e) => toast(friendlyError(e, "Couldn't hold that. Try again."), 'danger'),
    });
  };

  const entryTotal = entry ? entry.price * qty : 0;
  const footer =
    tab === 'entry'
      ? entry
        ? { title: entryTotal === 0 ? 'Hold my spot' : `Hold · ${price(entryTotal)}`, ok: entry.left > 0 }
        : null
      : table
        ? { title: `Hold ${KIND_LABEL[table.kind].toLowerCase()} ${table.label}`, ok: true }
        : null;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header back overline={d.venue.name} title={n.title || 'Club night'} />
        <Text variant="secondary" tone="secondary" style={styles.when}>
          {whenLabel(n.starts_at)} until {timeLabel(n.ends_at)}
        </Text>
        {n.image ? <Image source={{ uri: n.image }} style={styles.poster} contentFit="cover" transition={200} /> : null}
        {n.lineup ? (
          <View style={styles.line}>
            <Icon name="music" size={18} color={color.text.secondary} />
            <Text variant="secondary" style={styles.flex}>
              {n.lineup}
            </Text>
          </View>
        ) : null}
        {n.notes ? (
          <View style={styles.line}>
            <Icon name="info" size={18} color={color.text.secondary} />
            <Text variant="secondary" tone="secondary" style={styles.flex}>
              {n.notes}
            </Text>
          </View>
        ) : null}

        {over ? (
          <StateView icon="clock" title="This night is over." body="Check the club for its next one." />
        ) : (
          <>
            {hasTables ? (
              <View style={styles.tabs}>
                <Segmented
                  items={[
                    { value: 'entry', label: 'Entry' },
                    { value: 'tables', label: 'Tables', count: n.tables_left },
                  ]}
                  value={tab}
                  onChange={(t) => setTab(t)}
                />
              </View>
            ) : (
              <Text variant="overline" tone="tertiary" style={styles.section}>
                Entry
              </Text>
            )}

            {tab === 'entry' ? (
              d.entries.length > 0 ? (
                <View>
                  {d.entries.map((e, i) => (
                    <React.Fragment key={e.id}>
                      {i > 0 ? <Divider /> : null}
                      <EntryRow
                        entry={e}
                        selected={e.id === entryId}
                        onPress={() => {
                          if (e.left === 0) return;
                          haptics.selection();
                          setEntryId(e.id);
                          setQty(1);
                        }}
                      />
                      {e.id === entryId ? (
                        <View style={styles.stepper}>
                          <Stepper label={e.people > 1 ? `How many (${e.people} people each)` : 'How many people'} value={qty} min={1} max={Math.min(10, e.left)} onChange={setQty} />
                        </View>
                      ) : null}
                    </React.Fragment>
                  ))}
                </View>
              ) : (
                <StateView icon="ticket" title="Entry is at the door tonight." body={hasTables ? 'You can still book a table.' : undefined} />
              )
            ) : (
              <View style={styles.mapWrap}>
                <FloorMap layout={d.layout!} tables={d.tables} selectedId={tableId} onPressTable={pickTable} />
                <Legend />
                <Text variant="caption" tone="tertiary" align="center">
                  Pinch to zoom. Tap a table.
                </Text>
                {table ? (
                  <View style={styles.tableCard}>
                    <View style={styles.tableHead}>
                      <View style={styles.flex}>
                        <Text variant="title">
                          {KIND_LABEL[table.kind]} {table.label}
                        </Text>
                        <Text variant="caption" tone="secondary">
                          {[table.zone, `${table.seats_min}–${table.seats_max} people`].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <View style={styles.spend}>
                        <Text variant="bodyMedium">{table.min_spend > 0 ? price(table.min_spend) : 'No minimum'}</Text>
                        {table.min_spend > 0 ? (
                          <Text variant="caption" tone="tertiary">
                            minimum spend
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <Stepper label="People" value={guests} min={table.seats_min} max={table.seats_max} onChange={setGuests} />
                    {table.min_spend > 0 ? (
                      <Text variant="caption" tone="tertiary">
                        The minimum spend goes on food and drinks at the table.
                      </Text>
                    ) : null}
                  </View>
                ) : null}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {footer && !over ? (
        <SafeAreaView edges={['bottom']} style={styles.footer}>
          <Button title={footer.title} onPress={submit} loading={hold.isPending} disabled={!footer.ok} />
          <Text variant="caption" tone="tertiary" align="center">
            We hold it for 10 minutes while you confirm.
          </Text>
        </SafeAreaView>
      ) : null}

      <HoldSheet
        booking={held}
        depositPct={n.deposit_pct}
        onClose={() => setHeld(null)}
        onConfirmed={(b) => {
          setHeld(null);
          router.replace({ pathname: '/club/pass/[id]', params: { id: b.id } });
        }}
      />
    </SafeAreaView>
  );
}

function EntryRow({ entry, selected, onPress }: { entry: NightEntry; selected: boolean; onPress: () => void }) {
  const soldOut = entry.left === 0;
  const meta = [
    entry.people > 1 ? `${entry.people} people` : null,
    entry.valid_until ? `Before ${timeLabel(entry.valid_until)}` : null,
    entry.redeemable && entry.price > 0 ? 'Redeemable on drinks' : null,
  ].filter(Boolean);
  return (
    <Pressable
      onPress={onPress}
      disabled={soldOut}
      style={[styles.entry, soldOut && styles.dim]}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: soldOut }}
    >
      <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.radioDot} /> : null}</View>
      <View style={styles.flex}>
        <Text variant="bodyMedium">{entry.label}</Text>
        {meta.length ? (
          <Text variant="caption" tone="secondary">
            {meta.join(' · ')}
          </Text>
        ) : null}
      </View>
      <View style={styles.spend}>
        <Text variant="bodyMedium">{price(entry.price)}</Text>
        <Text variant="caption" tone={soldOut ? 'danger' : entry.left <= 10 ? 'primary' : 'tertiary'}>
          {soldOut ? 'Sold out' : entry.left <= 10 ? `${entry.left} left` : 'Available'}
        </Text>
      </View>
    </Pressable>
  );
}

function Legend() {
  const swatch = (s: TableState) => {
    switch (s) {
      case 'taken':
        return { backgroundColor: color.fill.secondary, borderColor: color.line.subtle };
      case 'yours':
        return { backgroundColor: color.accent.soft, borderColor: color.accent.text };
      default:
        return { backgroundColor: color.bg.elevated, borderColor: color.text.secondary };
    }
  };
  return (
    <View style={styles.legend}>
      {TABLE_STATES.map((s) => (
        <View key={s.state} style={styles.legendItem}>
          <View style={[styles.swatch, swatch(s.state)]} />
          <Text variant="caption" tone="secondary">
            {s.label}
          </Text>
        </View>
      ))}
      <View style={styles.legendItem}>
        <View style={[styles.swatch, { backgroundColor: color.accent.primary, borderColor: color.accent.primary }]} />
        <Text variant="caption" tone="secondary">
          Selected
        </Text>
      </View>
    </View>
  );
}

/** "Held for 9:41": review, then confirm. Pilot clubs take payment at the door. */
function HoldSheet({
  booking,
  depositPct,
  onClose,
  onConfirmed,
}: {
  booking: ClubBooking | null;
  depositPct: number;
  onClose: () => void;
  onConfirmed: (b: ClubBooking) => void;
}) {
  const confirm = useConfirmBooking();
  const cancel = useCancelBooking();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!booking) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [booking]);

  const left = useMemo(() => (booking?.hold_expires_at ? Math.max(0, Date.parse(booking.hold_expires_at) - now) : 0), [booking, now]);
  const expired = !!booking && left === 0;
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000)
    .toString()
    .padStart(2, '0');

  // Closing the sheet lets the table or spots go straight away
  const close = () => {
    if (booking && !expired && !confirm.isSuccess) cancel.mutate(booking.id);
    onClose();
  };

  const doConfirm = () => {
    if (!booking) return;
    confirm.mutate(booking.id, {
      onSuccess: (b) => {
        haptics.success();
        onConfirmed(b);
      },
      onError: (e) => toast(friendlyError(e, "Couldn't confirm. Try again."), 'danger'),
    });
  };

  if (!booking) return <Sheet visible={false} onClose={onClose}>{null}</Sheet>;

  const item = booking.item;
  const what =
    booking.kind === 'entry' && item
      ? `${booking.qty} × ${item.label}`
      : item
        ? `${KIND_LABEL[item.kind as NightTable['kind']] ?? 'Table'} ${item.label}`
        : 'Your booking';

  return (
    <Sheet visible onClose={close} title={expired ? 'Time ran out' : 'Almost there'}>
      <View style={styles.sheet}>
        <View style={styles.timer}>
          <Icon name="clock" size={18} color={expired ? color.state.danger : color.text.primary} />
          <Text variant="secondaryMedium" tone={expired ? 'danger' : 'primary'} numeric>
            {expired ? 'Released. Try again?' : `Held for ${mm}:${ss}`}
          </Text>
        </View>

        <View style={styles.summary}>
          <SummaryLine label={what} value={booking.amount > 0 ? price(booking.amount) : 'Free'} />
          <SummaryLine label="People" value={String(booking.guests)} />
          {booking.kind === 'table' && booking.amount > 0 ? <SummaryLine label="Minimum spend" value={price(booking.amount)} /> : null}
        </View>

        <View style={styles.payNote}>
          <Icon name="ticket" size={18} color={color.text.secondary} />
          <Text variant="caption" tone="secondary" style={styles.flex}>
            {booking.amount === 0
              ? 'Nothing to pay. Show your pass at the door.'
              : booking.kind === 'table'
                ? `No payment now. You spend the minimum at the club${depositPct > 0 ? `; the club may ask for ${depositPct}% up front at the door` : ''}.`
                : `No payment now. You pay ${price(booking.amount)} at the door with your pass.`}
          </Text>
        </View>

        {expired ? (
          <Button title="Close" variant="secondary" onPress={onClose} />
        ) : (
          <Button title="Confirm booking" onPress={doConfirm} loading={confirm.isPending} />
        )}
      </View>
    </Sheet>
  );
}

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryLine}>
      <Text variant="secondary" tone="secondary" style={styles.flex}>
        {label}
      </Text>
      <Text variant="secondaryMedium">{value}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.bg.canvas },
  padded: { paddingHorizontal: screenPadding },
  loading: { gap: space.md },
  content: { paddingHorizontal: screenPadding, paddingBottom: space.huge * 2 },
  when: { marginTop: -space.sm },
  poster: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg, marginTop: space.xl },
  line: { flexDirection: 'row', gap: space.md, marginTop: space.lg, alignItems: 'flex-start' },
  flex: { flex: 1 },
  tabs: { marginTop: space.xxl, marginBottom: space.lg },
  section: { marginTop: space.xxl, marginBottom: space.sm },
  entry: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingVertical: space.lg },
  dim: { opacity: 0.45 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: color.line.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: color.accent.text },
  radioDot: { width: 12, height: 12, borderRadius: radius.full, backgroundColor: color.accent.text },
  stepper: { paddingBottom: space.lg },
  spend: { alignItems: 'flex-end' },
  mapWrap: { gap: space.md },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 12, height: 12, borderRadius: 3, borderWidth: 1 },
  tableCard: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: hairline,
    borderColor: color.accent.line,
    backgroundColor: color.bg.raised,
  },
  tableHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: space.sm,
    paddingHorizontal: screenPadding,
    paddingTop: space.md,
    paddingBottom: space.sm,
    backgroundColor: color.glass,
    borderTopWidth: 1,
    borderTopColor: color.glassLine,
  },
  sheet: { gap: space.lg },
  timer: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  summary: {
    gap: space.sm,
    paddingVertical: space.md,
    borderTopWidth: hairline,
    borderBottomWidth: hairline,
    borderColor: color.line.subtle,
  },
  summaryLine: { flexDirection: 'row', alignItems: 'center' },
  payNote: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
}));
