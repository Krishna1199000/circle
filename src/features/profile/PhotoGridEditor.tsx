import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Icon, Sheet, Skeleton, Text, color, hairline, radius, space, toast, themedStyles } from '@/ui';
import { supabase } from '@/lib/supabase';
import { friendlyError } from '@/lib/errors';
import { SignedImage } from '@/features/media/SignedImage';
import { photosKey, useAddPhoto, usePhotos, useRemovePhoto } from '@/features/onboarding/api';
import type { ProfilePhoto } from '@/types/models';

const COLUMNS = 3;

interface Props {
  maxCount?: number;
  minCount?: number;
}

/** Add, remove and pick the main photo. The first photo is the one people see first. */
export function PhotoGridEditor({ maxCount = 6, minCount = 2 }: Props) {
  const qc = useQueryClient();
  const photos = usePhotos();
  const add = useAddPhoto();
  const remove = useRemovePhoto();
  const [selected, setSelected] = useState<ProfilePhoto | null>(null);
  const list = photos.data ?? [];

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [4, 5],
      quality: 0.85,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const next = list.length ? Math.max(...list.map((p) => p.position)) + 1 : 0;
    add.mutate(
      { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg', position: next },
      {
        onError: (e) =>
          toast(
            e instanceof Error && e.message === 'ai_photo'
              ? 'That photo looks AI-generated. Add a real photo of you.'
              : friendlyError(e, "That photo didn't upload. Try another?"),
            'danger',
          ),
      },
    );
  };

  const makeMain = async (photo: ProfilePhoto) => {
    const min = Math.min(...list.map((p) => p.position));
    const { error } = await supabase.from('profile_photos').update({ position: min - 1 }).eq('id', photo.id);
    if (error) toast(friendlyError(error), 'danger');
    qc.invalidateQueries({ queryKey: photosKey });
    setSelected(null);
  };

  const slots = Array.from({ length: maxCount }, (_, i) => list[i] ?? null);
  const nextEmpty = list.length + (add.isPending ? 1 : 0);

  return (
    <View style={styles.wrap}>
      <View style={styles.grid}>
        {slots.map((photo, i) => {
          if (photo) {
            return (
              <Pressable
                key={photo.id}
                onPress={() => setSelected(photo)}
                style={styles.slot}
                accessibilityRole="button"
                accessibilityLabel={i === 0 ? 'Main photo, options' : 'Photo options'}
              >
                <SignedImage bucket="profile-photos" path={photo.storage_path} style={StyleSheet.absoluteFill} />
                {i === 0 ? (
                  <View style={styles.mainTag}>
                    <Text variant="overline">Main</Text>
                  </View>
                ) : null}
              </Pressable>
            );
          }
          if (add.isPending && i === list.length) {
            return (
              <View key={`uploading-${i}`} style={styles.slot}>
                <Skeleton fill />
              </View>
            );
          }
          const isNext = i === nextEmpty;
          return (
            <Pressable
              key={`empty-${i}`}
              onPress={pick}
              disabled={!isNext || add.isPending}
              accessibilityRole="button"
              accessibilityLabel="Add a photo"
              style={[styles.slot, styles.empty, !isNext && styles.emptyIdle]}
            >
              {isNext ? <Icon name="plus" size={20} color={color.text.secondary} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title="Photo">
        <View style={styles.sheet}>
          {selected && list[0]?.id !== selected.id ? (
            <Button title="Make main photo" variant="secondary" onPress={() => makeMain(selected)} />
          ) : null}
          <Button
            title="Remove"
            variant="ghost"
            disabled={list.length <= minCount}
            onPress={() => {
              if (!selected) return;
              remove.mutate(selected);
              setSelected(null);
            }}
          />
          {list.length <= minCount ? (
            <Text variant="caption" tone="tertiary">
              {`Keep at least ${minCount} photos.`}
            </Text>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.lg,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  slot: {
    width: `${(100 - (COLUMNS - 1) * 3) / COLUMNS}%`,
    aspectRatio: 4 / 5,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: color.bg.raised,
  },
  empty: {
    borderWidth: hairline,
    borderColor: color.line.strong,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIdle: {
    borderColor: color.line.subtle,
  },
  mainTag: {
    position: 'absolute',
    left: space.sm,
    bottom: space.sm,
  },
  sheet: {
    gap: space.sm,
  },
}));
