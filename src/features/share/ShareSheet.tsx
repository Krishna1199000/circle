import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Avatar, Divider, Sheet, Text, space, toast, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { useSignedUrl } from '@/lib/media';
import { friendlyError } from '@/lib/errors';
import { useUserId } from '@/features/auth/session';
import { circleKeys, useConversations } from '@/features/circle/api';
import type { ConversationSummary } from '@/types/models';

/** What can be shared into a chat: "vlog:<id>", "event:<id>", "venue:<id>", "party:<id>" */
export type SharePayload = `${'vlog' | 'event' | 'venue' | 'party' | 'meme' | 'circle-event' | 'fest'}:${string}`;

function Row({ item, onPress }: { item: ConversationSummary; onPress: () => void }) {
  const photo = useSignedUrl('profile-photos', item.photo_path);
  return (
    <Pressable onPress={onPress} style={styles.row} accessibilityRole="button" accessibilityLabel={`Send to ${item.first_name}`}>
      <Avatar size={40} uri={photo.data} initial={item.first_name} />
      <Text numberOfLines={1} variant="body">{item.first_name}</Text>
    </Pressable>
  );
}

/** Send something to someone in your Circle, as a chat message. */
export function ShareSheet({
  payload,
  visible,
  onClose,
  title = 'Send to',
}: {
  payload: SharePayload;
  visible: boolean;
  onClose: () => void;
  title?: string;
}) {
  const qc = useQueryClient();
  const me = useUserId();
  const conversations = useConversations();
  const send = useMutation({
    mutationFn: async (conversationId: string) => {
      const { error } = await supabase
        .from('messages')
        .insert({ conversation_id: conversationId, sender_id: me, type: 'share', body: payload });
      if (error) throw error;
    },
    onSuccess: (_d, conversationId) => {
      qc.invalidateQueries({ queryKey: ['chat', conversationId, 'messages'] });
      qc.invalidateQueries({ queryKey: circleKeys.conversations });
    },
  });

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {conversations.data?.length ? (
        <ScrollView style={styles.list}>
          {conversations.data.map((c, i) => (
            <View key={c.conversation_id}>
              <Row
                item={c}
                onPress={() =>
                  send.mutate(c.conversation_id, {
                    onSuccess: () => {
                      toast(`Sent to ${c.first_name}`);
                      onClose();
                    },
                    onError: (e) => toast(friendlyError(e), 'danger'),
                  })
                }
              />
              {i < (conversations.data?.length ?? 0) - 1 ? <Divider inset={56} /> : null}
            </View>
          ))}
        </ScrollView>
      ) : (
        <Text variant="secondary" tone="tertiary">
          Once you're connected with someone, you can send them plans here.
        </Text>
      )}
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  list: {
    maxHeight: 380,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
  },
}));
