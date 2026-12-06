import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Chip, Icon, IconButton, Input, Text, color, space, Spinner, themedStyles } from '@/ui';
import { haptics } from '@/lib/haptics';
import { normaliseUsername, useUsernameCheck } from '@/features/username/api';
import type { OnboardingQuestion } from '@/types/models';

interface Props {
  question: OnboardingQuestion;
  initial?: string;
  onSubmit: (value: string) => void;
}

/** Unique @username with a live availability check and suggestions when it's taken. */
export function UsernameComposer({ question, initial = '', onSubmit }: Props) {
  const [value, setValue] = useState(normaliseUsername(initial));
  const check = useUsernameCheck(value);
  const ready = check.settled && !check.isFetching && !!check.data;
  const available = ready && check.data?.available === true;

  const submit = () => {
    if (!available) return;
    haptics.light();
    onSubmit(value);
  };

  return (
    <View style={styles.wrap}>
      <Input
        value={value}
        onChangeText={(v) => setValue(normaliseUsername(v))}
        prefix="@"
        placeholder={question.meta.placeholder ?? 'username'}
        maxLength={question.meta.max_length ?? 24}
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
        returnKeyType="send"
        onSubmitEditing={submit}
        accessibilityLabel="Username"
        trailing={
          <IconButton
            name="send"
            onPress={submit}
            disabled={!available}
            accessibilityLabel="Use this username"
            tint={available ? color.text.primary : color.text.tertiary}
          />
        }
      />

      <View style={styles.status} accessibilityLiveRegion="polite">
        {!value ? (
          <Text variant="caption" tone="tertiary">
            Letters, numbers, dots and underscores.
          </Text>
        ) : !ready ? (
          <Spinner size={16} />
        ) : available ? (
          <Animated.View entering={FadeIn.duration(200)} style={styles.row}>
            <Icon name="check" size={14} color={color.state.live} />
            <Text variant="caption" tone="secondary">
              @{value} is yours if you want it.
            </Text>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeIn.duration(200)} style={styles.taken}>
            <Text variant="caption" tone="secondary">
              {check.data?.reason}
            </Text>
            {check.data?.suggestions.length ? (
              <View style={styles.suggestions}>
                {check.data.suggestions.map((s) => (
                  <Chip key={s} label={`@${s}`} onPress={() => setValue(s)} />
                ))}
              </View>
            ) : null}
          </Animated.View>
        )}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    gap: space.md,
  },
  status: {
    minHeight: 24,
    paddingHorizontal: space.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  taken: {
    gap: space.md,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
}));
