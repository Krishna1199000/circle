import React, { useRef, useState } from 'react';
import {
  TextInput as RNTextInput,
  View,
  Text,
  StyleSheet,
  Animated,
  TextInputProps as RNTextInputProps,
} from 'react-native';
import { Colors, Typography, Spacing, Radii } from '../constants/theme';

interface TextInputProps extends Omit<RNTextInputProps, 'style'> {
  label?: string;
  error?: string;
  containerStyle?: object;
}

export default function TextInput({
  label,
  error,
  containerStyle,
  onFocus,
  onBlur,
  ...props
}: TextInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const borderAnim = useRef(new Animated.Value(0)).current;

  const handleFocus = (e: any) => {
    setIsFocused(true);
    Animated.timing(borderAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: false,
    }).start();
    onFocus?.(e);
  };

  const handleBlur = (e: any) => {
    setIsFocused(false);
    Animated.timing(borderAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
    onBlur?.(e);
  };

  const borderColor = borderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [
      error ? Colors.error : Colors.surfaceBorder,
      error ? Colors.error : Colors.accent,
    ],
  });

  return (
    <View style={[styles.container, containerStyle]}>
      {label && (
        <Text style={[styles.label, isFocused && styles.labelFocused, error && styles.labelError]}>
          {label}
        </Text>
      )}
      <Animated.View style={[styles.inputWrapper, { borderColor }]}>
        <RNTextInput
          style={styles.input}
          placeholderTextColor={Colors.textTertiary}
          onFocus={handleFocus}
          onBlur={handleBlur}
          selectionColor={Colors.accent}
          {...props}
        />
      </Animated.View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.lg,
  },
  label: {
    color: Colors.textSecondary,
    fontSize: Typography.size.sm,
    fontWeight: '500',
    marginBottom: Spacing.sm,
    letterSpacing: Typography.letterSpacing.wide,
  },
  labelFocused: {
    color: Colors.accent,
  },
  labelError: {
    color: Colors.error,
  },
  inputWrapper: {
    borderWidth: 1.5,
    borderRadius: Radii.md,
    backgroundColor: Colors.surface,
  },
  input: {
    color: Colors.textPrimary,
    fontSize: Typography.size.base,
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.base,
    minHeight: 52,
  },
  error: {
    color: Colors.error,
    fontSize: Typography.size.xs,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
  },
});
