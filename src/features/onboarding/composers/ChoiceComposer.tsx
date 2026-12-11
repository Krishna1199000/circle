import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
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

  // The selection changes on the tap; the hand-off waits a beat so the chip visibly fills first.
  // A second tap inside that beat replaces the first instead of sending two answers.
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (pending.current) clearTimeout(pending.current);
  }, []);

  const choose = (value: string) => {
    setSingle(value);
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      pending.current = null;
      onSubmit(value);
    }, 180);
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
