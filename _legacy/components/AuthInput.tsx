import React, { useRef, useState } from 'react';
import {
  TextInput as RNTextInput,
  View,
  Text,
  StyleSheet,
  Animated,
  TextInputProps as RNTextInputProps,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Colors, Typography, Spacing, Radii } from '../constants/theme';

export interface AuthInputProps extends Omit<RNTextInputProps, 'style'> {
  label?: string;
  error?: string;
  prefix?: string;
  showClear?: boolean;
  containerStyle?: object;
  onClear?: () => void;
}

export default function AuthInput({
  label,
  error,
  prefix,
  showClear = false,
  containerStyle,
  value,
  onChangeText,
  onClear,
  onFocus,
  onBlur,
  ...props
}: AuthInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const borderAnim = useRef(new Animated.Value(0)).current;

  const handleFocus = (e: any) => {
    setIsFocused(true);
    Animated.timing(borderAnim, {
      toValue: 1,
      duration: 180,
      useNativeDriver: false,
    }).start();
    onFocus?.(e);
  };

  const handleBlur = (e: any) => {
    setIsFocused(false);
    Animated.timing(borderAnim, {
      toValue: 0,
      duration: 180,
      useNativeDriver: false,
    }).start();
    onBlur?.(e);
  };

  const borderColor = borderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [
      error ? '#EF4444' : '#E2E8F0',
      error ? '#EF4444' : '#2563EB',
    ],
  });

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? (
        <Text style={[styles.label, isFocused && styles.labelFocused, error ? styles.labelError : null]}>
          {label}
        </Text>
      ) : null}

      <Animated.View
        style={[
          styles.inputWrapper,
          { borderColor },
          isFocused && styles.inputWrapperFocused,
        ]}
      >
        {prefix ? (
          <View style={styles.prefixContainer}>
            <Text style={styles.prefixText}>{prefix}</Text>
          </View>
        ) : null}

        <RNTextInput
          style={styles.input}
          placeholderTextColor="#94A3B8"
          onFocus={handleFocus}
          onBlur={handleBlur}
          selectionColor="#2563EB"
          value={value}
          onChangeText={onChangeText}
          {...props}
        />

        {showClear && value && value.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              onChangeText?.('');
              onClear?.();
            }}
            style={styles.clearBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityLabel="Clear input"
          >
            <View style={styles.clearCircle}>
              <Text style={styles.clearText}>✕</Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </Animated.View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.lg,
  },
  label: {
    color: '#475569',
    fontSize: Typography.size.sm,
    fontWeight: '600',
    marginBottom: Spacing.xs + 2,
    letterSpacing: 0.2,
  },
  labelFocused: {
    color: '#2563EB',
  },
  labelError: {
    color: '#EF4444',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: Radii.lg,
    backgroundColor: '#F8FAFC',
    minHeight: 54,
    paddingHorizontal: Spacing.base,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.03,
        shadowRadius: 2,
      },
      android: {
        elevation: 0.5,
      },
    }),
  },
  inputWrapperFocused: {
    backgroundColor: '#FFFFFF',
  },
  prefixContainer: {
    paddingRight: Spacing.sm,
    borderRightWidth: 1,
    borderRightColor: '#E2E8F0',
    marginRight: Spacing.sm,
  },
  prefixText: {
    fontSize: Typography.size.base,
    fontWeight: '700',
    color: '#1E293B',
  },
  input: {
    flex: 1,
    color: '#1E293B',
    fontSize: Typography.size.base,
    fontWeight: '500',
    paddingVertical: Spacing.base,
  },
  clearBtn: {
    paddingLeft: Spacing.xs,
  },
  clearCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  error: {
    color: '#EF4444',
    fontSize: Typography.size.xs,
    marginTop: Spacing.xs,
    marginLeft: Spacing.xs,
    fontWeight: '500',
  },
});
