import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Divider, Sheet, Text, space, toast, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { DateChips, PackageOption, SlotChips, Stepper } from './components';
import { nextDays, price, whenLabel, withSlot } from './format';
import { useCreateBooking } from './api';
import type { BookingKind, Package } from '@/types/explore';

interface Props {
  visible: boolean;
  onClose: () => void;
  kind: BookingKind;
  refId: string;
  /** Sheet title */
  title: string;
  /** What the plan is called, its line under the title and its picture. Live places and events aren't stored by Circle, so the plan keeps a copy. */
  planTitle?: string;
  subtitle?: string;
  image?: string;
  packages: Package[];
  slots?: string[];
  discountPct?: number;
  /** Events have a fixed date */
  fixedWhen?: string;
  guestsLabel?: string;
  maxGuests?: number;
  cta?: string;
}

/** One booking flow for clubs, concerts, tables, courts and celebrations. */
export function BookingSheet({
  visible,
  onClose,
  kind,
  refId,
  title,
  planTitle,
  subtitle,
  image,
  packages,
  slots = [],
  discountPct = 0,
  fixedWhen,
  guestsLabel = 'Guests',
  maxGuests = 10,
  cta = 'Add to my plans',
}: Props) {
  const router = useRouter();
  const book = useCreateBooking();
  const days = useMemo(() => nextDays(7), []);
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<string | null>(slots[0] ?? null);
  const [guests, setGuests] = useState(2);
  const [pkgId, setPkgId] = useState<string | null>(packages[0]?.id ?? null);

  useEffect(() => {
    if (visible) {
      setPkgId(packages[0]?.id ?? null);
      setSlot(slots[0] ?? null);
    }
  }, [visible, packages, slots]);

  const pkg = packages.find((p) => p.id === pkgId) ?? null;
  const units = pkg && (pkg.per === 'person' || pkg.per === 'ticket') ? guests : 1;
  const subtotal = pkg ? pkg.price * units : 0;
  const saving = Math.round((subtotal * discountPct) / 100);
  const total = subtotal - saving;

  const confirm = () => {
    const when = fixedWhen ?? withSlot(days[day], slot);
    book.mutate(
      { kind, ref_id: refId, package_id: pkgId, when, guests, slot: fixedWhen ? null : slot, title: planTitle ?? title, subtitle, image },
      {
        onSuccess: (booking) => {
          haptics.success();
          onClose();
          router.push({ pathname: '/plans/[id]', params: { id: booking.id, fresh: '1' } });
        },
        onError: (e) => toast(friendlyError(e, "That didn't go through. Try again."), 'danger'),
      },
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {fixedWhen ? (
          <Text variant="secondary" tone="secondary">
            {whenLabel(fixedWhen)}
          </Text>
        ) : (
          <View style={styles.block}>
            <Text variant="overline" tone="tertiary">
              Date
            </Text>
            <DateChips days={days} value={day} onChange={setDay} />
          </View>
        )}

        {!fixedWhen && slots.length > 0 ? (
          <View style={styles.block}>
            <Text variant="overline" tone="tertiary">
              Time
            </Text>
            <SlotChips slots={slots} value={slot} onChange={setSlot} />
          </View>
        ) : null}

        {packages.length > 0 ? (
          <View style={styles.block}>
            <Text variant="overline" tone="tertiary">
              {kind === 'event' ? 'Tickets' : 'Options'}
            </Text>
            {packages.map((p) => (
              <PackageOption key={p.id} pkg={p} selected={p.id === pkgId} onPress={() => setPkgId(p.id)} />
            ))}
          </View>
        ) : null}

        <Stepper label={guestsLabel} value={guests} max={maxGuests} onChange={setGuests} />

        <Divider />

        <View style={styles.summary}>
          {pkg ? (
            <>
              <View style={styles.line}>
                <Text variant="secondary" tone="secondary">
                  {pkg.name}
                  {units > 1 ? ` × ${units}` : ''}
                </Text>
                <Text variant="secondary">{price(subtotal)}</Text>
              </View>
              {saving > 0 ? (
                <View style={styles.line}>
                  <Text variant="secondary" tone="secondary">
                    Circle discount ({discountPct}%)
                  </Text>
                  <Text variant="secondary">−{price(saving)}</Text>
                </View>
              ) : null}
              <View style={styles.line}>
                <Text variant="bodyMedium">Total</Text>
                <Text variant="h2">{price(total)}</Text>
              </View>
            </>
          ) : (
            <Text variant="secondary" tone="secondary">
              {discountPct > 0
                ? `No payment now. ${discountPct}% off is applied to your bill when you dine.`
                : "No payment in Circle. This saves the plan for you and your guests; reserve or pay with the place directly."}
            </Text>
          )}
        </View>

        <Button title={cta} variant="brand" onPress={confirm} loading={book.isPending} />
      </ScrollView>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  scroll: {
    maxHeight: 560,
  },
  body: {
    gap: space.xl,
    paddingBottom: space.sm,
  },
  block: {
    gap: space.md,
  },
  summary: {
    gap: space.sm,
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
}));
