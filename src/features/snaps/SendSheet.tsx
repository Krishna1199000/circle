import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar, Button, Divider, Icon, Sheet, Text, ToggleRow, color, hairline, space, toast, themedStyles } from '@/ui';
import { useSignedUrl } from '@/lib/media';
import { friendlyError } from '@/lib/errors';
import { haptics } from '@/lib/haptics';
import { useCirclePeople } from '@/features/circle/api';
import { Capture, useSendSnap } from './api';
import type { CirclePerson } from '@/types/models';

function PersonOption({ person, selected, onToggle }: { person: CirclePerson; selected: boolean; onToggle: () => void }) {
  const photo = useSignedUrl('profile-photos', person.photo_path);
  return (
    <Pressable
      onPress={() => {
        haptics.selection();
        onToggle();
      }}
      style={styles.row}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={person.first_name}
    >
      <Avatar size={40} uri={photo.data} initial={person.first_name} />
      <Text numberOfLines={1} variant="body" style={styles.flex}>
        {person.first_name}
      </Text>
      <View style={[styles.check, selected && styles.checkOn]}>
        {selected ? <Icon name="check" size={14} color={color.accent.on} /> : null}
      </View>
    </Pressable>
  );
}

interface Props {
  capture: Capture | null;
  visible: boolean;
  onClose: () => void;
  onSent: () => void;
}

/** Send to people in your Circle and/or post as a 24-hour Story (claude.md §11.2). */
export function SendSheet({ capture, visible, onClose, onSent }: Props) {
  const people = useCirclePeople();
  const send = useSendSnap();
  const [selected, setSelected] = useState<string[]>([]);
  const [toStory, setToStory] = useState(false);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const submit = () => {
    if (!capture) return;
    send.mutate(
      { capture, recipients: selected, toStory },
      {
        onSuccess: () => {
          haptics.success();
          toast(selected.length && toStory ? 'Sent, and added to your Story.' : toStory ? 'Added to your Story.' : 'Sent.');
          setSelected([]);
          setToStory(false);
          onSent();
        },
        onError: (e) => toast(friendlyError(e, "That didn't send. Try again."), 'danger'),
      },
    );
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Send to">
      <ToggleRow
        title="Your Story"
        description="Everyone in your Circle, for 24 hours."
        value={toStory}
        onChange={setToStory}
      />
      <Divider />
      <ScrollView style={styles.list}>
        {people.data?.length ? (
          people.data.map((p) => (
            <PersonOption key={p.user_id} person={p} selected={selected.includes(p.user_id)} onToggle={() => toggle(p.user_id)} />
          ))
        ) : (
          <Text variant="secondary" tone="tertiary" style={styles.empty}>
            Snaps go to people in your Circle. Connect with someone first, or share to your Story.
          </Text>
        )}
      </ScrollView>
      <Button
        title={selected.length ? `Send to ${selected.length}` : 'Send'}
        onPress={submit}
        loading={send.isPending}
        disabled={selected.length === 0 && !toStory}
        style={styles.send}
      />
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  flex: {
    flex: 1,
  },
  list: {
    maxHeight: 300,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: hairline,
    borderColor: color.line.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    backgroundColor: color.accent.primary,
    borderColor: color.accent.primary,
  },
  empty: {
    paddingVertical: space.lg,
  },
  send: {
    marginTop: space.lg,
  },
}));
