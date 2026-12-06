import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Input, Sheet, Text, space, toast, themedStyles } from '@/ui';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useSendRequest } from './api';

const MAX_NOTE = 140;

interface Props {
  visible: boolean;
  onClose: () => void;
  userId: string;
  name: string;
}

export function RequestSheet({ visible, onClose, userId, name }: Props) {
  const [note, setNote] = useState('');
  const send = useSendRequest();

  const submit = () =>
    send.mutate(
      { userId, note: note.trim() || undefined },
      {
        onSuccess: (result) => {
          if (result === 'connected') {
            haptics.success();
            toast(`You and ${name} are now in each other's Circle.`, 'success');
          } else {
            toast('Request sent.');
          }
          setNote('');
          onClose();
        },
        onError: (e) => toast(friendlyError(e), 'danger'),
      },
    );

  return (
    <Sheet visible={visible} onClose={onClose} title="Send a request">
      <View style={styles.stack}>
        <Text variant="secondary" tone="secondary">
          If they accept, you'll both see full profiles and can start talking.
        </Text>
        <Input
          value={note}
          onChangeText={setNote}
          placeholder="Add a short note (optional)"
          maxLength={MAX_NOTE}
          multiline
          hint={`${note.length}/${MAX_NOTE}`}
        />
        <Button title="Send request" variant="brand" onPress={submit} loading={send.isPending} />
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  stack: {
    gap: space.lg,
  },
}));
