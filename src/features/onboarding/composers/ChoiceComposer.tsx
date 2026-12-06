import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Chip, space, themedStyles } from '@/ui';
import type { OnboardingQuestion } from '@/types/models';

interface Props {
  question: OnboardingQuestion;
  initial?: string | string[];
  onSubmit: (value: string | string[]) => void;
}

export function ChoiceComposer({ question, initial, onSubmit }: Props) {
  const multi = question.type === 'multi';
  const exclusive = question.meta.exclusive ?? [];
  const [single, setSingle] = useState<string | null>(typeof initial === 'string' ? initial : null);
  const [picked, setPicked] = useState<string[]>(Array.isArray(initial) ? initial : []);

  const toggle = (value: string) => {
    if (exclusive.includes(value)) {
      setPicked((prev) => (prev.includes(value) ? [] : [value]));
      return;
    }
    setPicked((prev) => {
      const withoutExclusive = prev.filter((v) => !exclusive.includes(v));
      return withoutExclusive.includes(value)
        ? withoutExclusive.filter((v) => v !== value)
        : [...withoutExclusive, value];
    });
  };

  const choose = (value: string) => {
    setSingle(value);
    // A beat so the chip visibly fills before the conversation moves on
    setTimeout(() => onSubmit(value), 180);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {question.options.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            kind={multi ? 'checkbox' : 'radio'}
            selected={multi ? picked.includes(o.value) : single === o.value}
            onPress={() => (multi ? toggle(o.value) : choose(o.value))}
          />
        ))}
      </View>
      {multi ? (
        <Button
          title="Done"
          variant="secondary"
          size="md"
          disabled={picked.length === 0}
          onPress={() => onSubmit(picked)}
        />
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.lg,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
}));
