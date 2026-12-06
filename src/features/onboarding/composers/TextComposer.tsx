import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, IconButton, Input, color, space, themedStyles } from '@/ui';
import type { OnboardingQuestion } from '@/types/models';

interface Props {
  question: OnboardingQuestion;
  initial?: string;
  onSubmit: (value: string) => void;
}

export function TextComposer({ question, initial = '', onSubmit }: Props) {
  const [value, setValue] = useState(initial);
  const clean = value.trim();
  const canSend = clean.length > 0;
  const optional = question.meta.optional === true;

  const submit = () => {
    if (canSend) onSubmit(clean);
  };

  return (
    <View style={styles.wrap}>
      <Input
        value={value}
        onChangeText={(v) => setValue(question.meta.prefix ? v.replace(/^@/, '').replace(/\s/g, '') : v)}
        prefix={question.meta.prefix}
        placeholder={question.meta.placeholder}
        maxLength={question.meta.max_length ?? 80}
        autoCapitalize={question.meta.autocapitalize ?? 'sentences'}
        autoCorrect={false}
        autoFocus
        returnKeyType="send"
        onSubmitEditing={submit}
        accessibilityLabel={question.meta.placeholder}
        trailing={
          <IconButton
            name="send"
            onPress={submit}
            disabled={!canSend}
            accessibilityLabel="Send answer"
            tint={canSend ? color.text.primary : color.text.tertiary}
          />
        }
      />
      {optional ? (
        <Button
          title={question.meta.skip_label ?? 'Skip'}
          variant="ghost"
          size="md"
          onPress={() => onSubmit('')}
          style={styles.skip}
        />
      ) : null}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.xs,
  },
  skip: {
    alignSelf: 'flex-start',
    marginLeft: -space.xl,
  },
}));
