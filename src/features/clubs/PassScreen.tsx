import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import * as ScreenCapture from 'expo-screen-capture';
import { Button, Divider, Header, Icon, Skeleton, StateView, Text, color, radius, screenPadding, space, themedStyles, toast } from '@/ui';
import { haptics } from '@/lib/haptics';
import { confirm } from '@/lib/confirm';
import { friendlyError } from '@/lib/errors';
import { price, timeLabel, whenLabel } from '@/features/explore/format';
import { useCancelBooking, useClubPass, usePassCode } from './api';

const QR_SIZE = 216;

/**
 * Your way in. The code changes every 30 seconds and the door checks it against the server, so a
 * screenshot or a forwarded photo stops working within a minute.
 */
export function PassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const pass = useClubPass(id);
  const cancel = useCancelBooking();
  const b = pass.data;
  const code = usePassCode(id, b?.status === 'confirmed' ? b.secret : null);
  const admitted = (b?.admitted ?? 0) > 0;

  useEffect(() => {
    ScreenCapture.preventScreenCaptureAsync('club-pass').catch(() => undefined);
    return () => {
      ScreenCapture.allowScreenCaptureAsync('club-pass').catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    if (admitted) haptics.success();
  }, [admitted]);

  if (pass.isError || (pass.isSuccess && !b)) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.padded}>
          <Header back />
          <StateView icon="ticket" title="Couldn't find this pass." actionLabel="Try again" onAction={() => pass.refetch()} />
        </View>
      </SafeAreaView>
    );
  }

  if (!b) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={[styles.padded, styles.gap]}>
          <Header back />
          <Skeleton height={28} width="60%" />
          <Skeleton height={QR_SIZE + space.xxl * 2} corner={radius.xl} />
        </View>
      </SafeAreaView>
    );
  }

  const n = b.night;
  const started = n ? Date.parse(n.starts_at) < Date.now() : true;
  const item = b.item;
  const what = b.kind === 'entry' && item ? `${b.qty} × ${item.label}` : item ? `Table ${item.label}` : 'Booking';

  const onCancel = async () => {
    const ok = await confirm('Cancel this booking?', b.kind === 'table' ? 'The table goes back to the club for someone else.' : 'Your spots go back to the club.', 'Cancel booking');
    if (!ok) return;
    cancel.mutate(b.id, {
      onSuccess: () => {
        toast('Cancelled.');
        router.back();
      },
      onError: (e) => toast(friendlyError(e), 'danger'),
    });
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header back overline={b.venue?.name ?? 'Club'} title={n?.title || 'Club night'} />
        {n ? (
          <Text variant="secondary" tone="secondary" style={styles.when}>
            {whenLabel(n.starts_at)} until {timeLabel(n.ends_at)}
          </Text>
        ) : null}

        <View style={styles.card}>
          {b.status === 'cancelled' || b.status === 'expired' ? (
            <StateView icon="close" title={b.status === 'cancelled' ? 'This booking was cancelled.' : 'This hold ran out.'} />
          ) : admitted ? (
            <View style={styles.inside}>
              <View style={styles.inBadge}>
                <Icon name="check" size={32} color={color.sticker.mint} />
              </View>
              <Text variant="h1">You're in.</Text>
              <Text variant="secondary" tone="secondary" align="center">
                {b.admitted} of {b.guests} {b.guests === 1 ? 'person' : 'people'} checked in. Have a great night.
              </Text>
            </View>
          ) : (
            <>
              <View style={styles.qr} accessibilityLabel="Your entry code">
                {code.payload ? (
                  <QRCode value={code.payload} size={QR_SIZE} color={color.media.bg} backgroundColor={color.media.text} ecl="M" />
                ) : (
                  <Skeleton width={QR_SIZE} height={QR_SIZE} corner={radius.xs} />
                )}
              </View>
              <View style={styles.refresh}>
                <View style={[styles.refreshBar, { width: `${(code.secondsLeft / 30) * 100}%` }]} />
              </View>
              <Text variant="caption" tone="tertiary" align="center">
                Show this at the door. It refreshes every 30 seconds, so screenshots won't work.
              </Text>
            </>
          )}
        </View>

        <View style={styles.details}>
          <Row label={what} value={b.amount > 0 ? price(b.amount) : 'Free'} />
          <Divider />
          <Row label="People" value={String(b.guests)} />
          {b.amount > 0 ? (
            <>
              <Divider />
              <Row label={b.kind === 'table' ? 'Minimum spend at the table' : 'Pay at the door'} value={price(b.amount)} />
            </>
          ) : null}
          {b.note ? (
            <>
              <Divider />
              <Row label="Note" value={b.note} />
            </>
          ) : null}
        </View>

        {b.status === 'confirmed' && !admitted && !started ? (
          <Button title="Cancel booking" variant="ghost" onPress={onCancel} loading={cancel.isPending} />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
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
  gap: { gap: space.md },
  content: { paddingHorizontal: screenPadding, paddingBottom: space.xxxl, gap: space.xl },
  when: { marginTop: -space.xl },
  card: {
    alignItems: 'center',
    gap: space.md,
    padding: space.xl,
    borderRadius: radius.xl,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.line.subtle,
  },
  qr: {
    padding: space.md,
    borderRadius: radius.sm,
    backgroundColor: color.media.text,
  },
  refresh: {
    width: QR_SIZE,
    height: 3,
    borderRadius: radius.full,
    backgroundColor: color.fill.secondary,
    overflow: 'hidden',
  },
  refreshBar: { height: 3, backgroundColor: color.accent.primary },
  inside: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  inBadge: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: color.sticker.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  details: { gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
}));
