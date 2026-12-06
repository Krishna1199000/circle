import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, space, themedStyles } from '@/ui';
import { PhotoGridEditor } from '@/features/profile/PhotoGridEditor';
import { usePhotos } from '../api';
import type { OnboardingQuestion } from '@/types/models';

interface Props {
  question: OnboardingQuestion;
  onSubmit: (count: number) => void;
}

export function PhotosComposer({ question, onSubmit }: Props) {
  const minCount = question.meta.min_count ?? 2;
  const maxCount = question.meta.max_count ?? 6;
  const photos = usePhotos();
  const count = photos.data?.length ?? 0;

  return (
    <View style={styles.wrap}>
      <PhotoGridEditor minCount={0} maxCount={maxCount} />
      <Text variant="caption" tone="tertiary">
        {count < minCount
          ? `${count} of ${minCount} minimum · these are what people see first`
          : 'Your photos are what people see first. Your full name stays private until you connect.'}
      </Text>
      <Button title="Done" variant="secondary" size="md" disabled={count < minCount} onPress={() => onSubmit(count)} />
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.lg,
  },
}));
