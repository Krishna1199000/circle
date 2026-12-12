import React, { forwardRef, useState } from 'react';
import { StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { Text } from './Text';
import { color, font, hairline, radius, space, typeScale, themedStyles } from './tokens';

export interface InputProps extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  label?: string;
  error?: string;
  hint?: string;
  prefix?: string;
  trailing?: React.ReactNode;
  /**
   * The field shows errors: keep one line under it for the message even while there is none,
   * so an error appearing never pushes the button below it.
   */
  validates?: boolean;
}

export const Input = forwardRef<TextInput, InputProps>(function Input(
  { label, error, hint, prefix, trailing, validates = false, onFocus, onBlur, ...rest },
  ref,
) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="secondaryMedium" tone="secondary" style={styles.label}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.field,
          focused && styles.fieldFocused,
          error ? styles.fieldError : null,
        ]}
      >
        {prefix ? (
          <Text variant="body" tone="tertiary" style={styles.prefix}>
            {prefix}
          </Text>
        ) : null}
        <TextInput
          ref={ref}
          maxFontSizeMultiplier={1.15}
          {...rest}
          style={styles.input}
          placeholderTextColor={color.text.tertiary}
          selectionColor={color.accent.text}
          cursorColor={color.accent.text}
          keyboardAppearance={color.blur}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
        />
        {trailing}
      </View>
      {error ? (
        <Text variant="caption" tone="danger" style={styles.message}>
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="tertiary" style={styles.message}>
          {hint}
        </Text>
      ) : validates ? (
        <Text variant="caption" style={styles.message} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {' '}
        </Text>
      ) : null}
    </View>
  );
});

const styles = themedStyles(() => ({
  wrap: {
    gap: space.sm,
  },
  label: {
    marginLeft: space.xs,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    paddingHorizontal: space.lg,
    borderRadius: radius.sm,
    backgroundColor: color.glassCard,
    borderWidth: 1.5,
    borderColor: color.line.subtle,
    gap: space.sm,
  },
  fieldFocused: {
    borderColor: color.accent.text,
  },
  fieldError: {
    borderColor: color.state.danger,
  },
  prefix: {
    fontFamily: font.sans,
  },
  input: {
    flex: 1,
    ...typeScale.body,
    color: color.text.primary,
    paddingVertical: space.md,
    outlineWidth: 0,
  },
  message: {
    marginLeft: space.xs,
  },
}));
