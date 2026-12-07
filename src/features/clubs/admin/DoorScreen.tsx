import React, { useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Avatar, Button, Icon, IconButton, OnMedia, Sheet, StateView, Text, color, radius, screenPadding, space, themedStyles, toast } from '@/ui';
import { haptics } from '@/lib/haptics';
import { friendlyError } from '@/lib/errors';
import { Stepper } from '@/features/explore/components';
import { price } from '@/features/explore/format';
import type { ClubBooking } from '@/types/clubs';
import { doorScan, useAdmit } from '../api';

/**
 * The door: scan a guest's pass, see who they are and what they booked, let the group in.
 * The code on a pass changes every 30 s, so a screenshot or a forwarded photo is refused here.
 */
export function DoorScreen() {
  const { night } = useLocalSearchParams<{ venue: string; night: string }>();
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const admit = useAdmit(night);
  const [result, setResult] = useState<ClubBooking | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [count, setCount] = useState(1);
  const busy = useRef(false);
  const last = useRef<{ data: string; at: number } | null>(null);

  const onScan = async ({ data }: BarcodeScanningResult) => {
    // The camera fires many times a second: one scan at a time, and not the same code twice in a row
    if (busy.current || result || problem) return;
    if (last.current && last.current.data === data && Date.now() - last.current.at < 4000) return;
    busy.current = true;
    last.current = { data, at: Date.now() };
    try {
      const b = await doorScan(data);
      if (b.night?.id && b.night.id !== night) {
        haptics.warning();
        setProblem(`This pass is for ${b.night.title || 'another night'}${b.night.starts_at ? `, ${new Date(b.night.starts_at).toDateString()}` : ''}.`);
        return;
      }
      if (b.status !== 'confirmed') {
        haptics.warning();
        setProblem(b.status === 'cancelled' ? 'This booking was cancelled.' : "This booking isn't confirmed.");
        return;
      }
      haptics.success();
      setCount(Math.max(1, b.guests - b.admitted));
      setResult(b);
    } catch (e) {
      haptics.warning();
      setProblem(friendlyError(e, "Couldn't check that pass."));
    } finally {
      busy.current = false;
    }
  };

  const letIn = () => {
    if (!result) return;
    admit.mutate(
      { booking: result.id, count },
      {
        onSuccess: (b) => {
          haptics.success();
          toast(`${count} in. ${b.guests - b.admitted > 0 ? `${b.guests - b.admitted} still to come.` : 'Everyone is in.'}`);
          setResult(null);
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );
  };

  if (!permission) return <View style={styles.full} />;
  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.pad}>
          <IconButton name="back" onPress={() => router.back()} accessibilityLabel="Back" />
          <StateView
            icon="camera"
            title="The door needs the camera."
            body="It's only used to read Circle passes."
            actionLabel={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
            actionVariant="primary"
            onAction={() => (permission.canAskAgain ? requestPermission() : Linking.openSettings())}
          />
        </View>
      </SafeAreaView>
    );
  }

  const left = result ? result.guests - result.admitted : 0;
  const item = result?.item;

  return (
    <View style={styles.full}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
      <OnMedia>
        <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
          <View style={styles.bar}>
            <IconButton name="close" onPress={() => router.back()} accessibilityLabel="Close scanner" />
            <Text variant="secondaryMedium" tone="media">
              Scan a Circle pass
            </Text>
            <View style={styles.spacer} />
          </View>
          <View style={styles.frame} pointerEvents="none" />
          <Text variant="caption" tone="media" align="center">
            Ask guests to open the pass in the app. Screenshots won't scan.
          </Text>
        </SafeAreaView>
      </OnMedia>

      <Sheet visible={!!result} onClose={() => setResult(null)} title={left > 0 ? 'Valid pass' : 'Already in'}>
        {result ? (
          <View style={styles.sheet}>
            <View style={styles.guest}>
              <Avatar size={56} initial={result.guest?.name?.[0] ?? '?'} />
              <View style={styles.flex}>
                <Text variant="title">{result.guest?.name ?? 'Guest'}</Text>
                <Text variant="caption" tone="secondary">
                  {[result.guest?.age ? `${result.guest.age}` : null, result.kind === 'table' ? `Table ${item?.label ?? ''}` : `${result.qty} × ${item?.label ?? 'Entry'}`]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Icon name={left > 0 ? 'checkCircle' : 'info'} size={28} color={left > 0 ? color.state.live : color.state.warning} />
            </View>
            <View style={styles.facts}>
              <Fact label="Group" value={`${result.guests} ${result.guests === 1 ? 'person' : 'people'}`} />
              <Fact label="Already in" value={String(result.admitted)} />
              {result.amount > 0 ? <Fact label={result.kind === 'table' ? 'Min. spend' : 'To pay'} value={price(result.amount)} /> : null}
            </View>
            {left > 0 ? (
              <>
                <Stepper label="Walking in now" value={count} min={1} max={left} onChange={setCount} />
                <Button title={`Let ${count} in`} onPress={letIn} loading={admit.isPending} />
              </>
            ) : (
              <Button title="Scan next" variant="secondary" onPress={() => setResult(null)} />
            )}
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={!!problem} onClose={() => setProblem(null)} title="Can't let them in">
        <View style={styles.sheet}>
          <Text variant="body">{problem}</Text>
          <Button title="Scan again" variant="secondary" onPress={() => setProblem(null)} />
        </View>
      </Sheet>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" tone="tertiary">
        {label}
      </Text>
      <Text variant="bodyMedium">{value}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  root: { flex: 1, backgroundColor: color.bg.canvas },
  pad: { paddingHorizontal: screenPadding },
  full: { flex: 1, backgroundColor: color.media.bg },
  overlay: { flex: 1, justifyContent: 'space-between', paddingHorizontal: screenPadding, paddingBottom: space.xl },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  spacer: { width: 44 },
  frame: {
    alignSelf: 'center',
    width: 240,
    height: 240,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: color.accent.primary,
  },
  sheet: { gap: space.lg },
  guest: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1, gap: 2 },
  facts: { flexDirection: 'row', gap: space.xl },
  fact: { gap: 2 },
}));
