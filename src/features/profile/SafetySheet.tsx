import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button, Chip, Divider, Input, Sheet, Text, space, toast, themedStyles } from '@/ui';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useBlockUser, useRemoveFromCircle, useReportUser } from './api';

const REASONS = ['Fake profile', 'Inappropriate photos', 'Harassment', 'Seems under 18', 'Something else'];

interface Props {
  visible: boolean;
  onClose: () => void;
  userId: string;
  name: string;
  connected: boolean;
}

type Mode = 'menu' | 'report' | 'confirm-block' | 'confirm-remove';

/** Block, Report, Remove from Circle — available on every profile and chat (§9). */
export function SafetySheet({ visible, onClose, userId, name, connected }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('menu');
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const block = useBlockUser();
  const remove = useRemoveFromCircle();
  const report = useReportUser();

  // Start fresh each time it opens. Resetting on open, not on a timer after closing, means a
  // quick close-and-reopen can't have a stale reset yank the menu back mid-report.
  useEffect(() => {
    if (!visible) return;
    setMode('menu');
    setReason(null);
    setDetails('');
  }, [visible]);

  const close = () => onClose();

  const leave = () => {
    close();
    if (router.canGoBack()) router.back();
  };

  const Row = ({ label, danger, onPress }: { label: string; danger?: boolean; onPress: () => void }) => (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.row}>
      <Text variant="body" tone={danger ? 'danger' : 'primary'}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={
        mode === 'report'
          ? `Report ${name}`
          : mode === 'confirm-block'
            ? `Block ${name}?`
            : mode === 'confirm-remove'
              ? `Remove ${name} from your Circle?`
              : undefined
      }
    >
      {mode === 'menu' ? (
        <View>
          {connected ? (
            <>
              <Row label="Remove from Circle" onPress={() => setMode('confirm-remove')} />
              <Divider />
            </>
          ) : null}
          <Row label="Report" onPress={() => setMode('report')} />
          <Divider />
          <Row label="Block" danger onPress={() => setMode('confirm-block')} />
        </View>
      ) : null}

      {mode === 'confirm-block' ? (
        <View style={styles.stack}>
          <Text variant="secondary" tone="secondary">
            You won't see each other anywhere on Circle, and any connection or chat between you ends. They won't be told.
          </Text>
          <Button
            title="Block"
            variant="secondary"
            loading={block.isPending}
            onPress={() =>
              block.mutate(userId, {
                onSuccess: () => {
                  toast(`${name} is blocked.`);
                  leave();
                },
                onError: (e) => toast(friendlyError(e), 'danger'),
              })
            }
          />
        </View>
      ) : null}

      {mode === 'confirm-remove' ? (
        <View style={styles.stack}>
          <Text variant="secondary" tone="secondary">
            Your chat ends and your profiles go back to limited view. They won't be told.
          </Text>
          <Button
            title="Remove"
            variant="secondary"
            loading={remove.isPending}
            onPress={() =>
              remove.mutate(userId, {
                onSuccess: leave,
                onError: (e) => toast(friendlyError(e), 'danger'),
              })
            }
          />
        </View>
      ) : null}

      {mode === 'report' ? (
        <View style={styles.stack}>
          <View style={styles.chips}>
            {REASONS.map((r) => (
              <Chip key={r} label={r} selected={reason === r} onPress={() => setReason(r)} />
            ))}
          </View>
          <Input
            value={details}
            onChangeText={setDetails}
            placeholder="Anything else we should know? (optional)"
            maxLength={400}
            multiline
          />
          <Button
            title="Send report"
            variant="secondary"
            disabled={!reason}
            loading={report.isPending}
            onPress={() =>
              report.mutate(
                { userId, reason: details.trim() ? `${reason}: ${details.trim()}` : (reason as string) },
                {
                  onSuccess: () => {
                    haptics.success();
                    toast('Thanks. Our team will review this.');
                    close();
                  },
                  onError: (e) => toast(friendlyError(e), 'danger'),
                },
              )
            }
          />
        </View>
      ) : null}
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  row: {
    minHeight: 56,
    justifyContent: 'center',
  },
  stack: {
    gap: space.lg,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
}));
