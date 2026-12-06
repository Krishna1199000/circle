import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput as RNTextInput,
  Platform,
} from 'react-native';
import { Colors, Typography, Spacing, Radii } from '../constants/theme';

interface OTPInputProps {
  digits?: number;
  onCodeComplete?: (code: string) => void;
  onCodeChange?: (code: string) => void;
  error?: string;
  resendCountdown?: number;
  onResend?: () => void;
  autoFocus?: boolean;
}

export default function OTPInput({
  digits = 6,
  onCodeComplete,
  onCodeChange,
  error,
  resendCountdown = 45,
  onResend,
  autoFocus = true,
}: OTPInputProps) {
  const [code, setCode] = useState<string[]>(Array(digits).fill(''));
  const [secondsLeft, setSecondsLeft] = useState(resendCountdown);
  const inputRefs = useRef<(RNTextInput | null)[]>([]);

  // Timer countdown
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [secondsLeft]);

  const handleDigitChange = (index: number, val: string) => {
    // If user pasted multi-character string
    if (val.length > 1) {
      const sanitized = val.replace(/[^0-9]/g, '').slice(0, digits);
      const newCode = [...code];
      for (let i = 0; i < sanitized.length; i++) {
        newCode[i] = sanitized[i];
      }
      setCode(newCode);
      const full = newCode.join('');
      onCodeChange?.(full);
      if (full.length === digits) {
        onCodeComplete?.(full);
      }
      const focusIndex = Math.min(sanitized.length, digits - 1);
      inputRefs.current[focusIndex]?.focus();
      return;
    }

    const cleaned = val.replace(/[^0-9]/g, '');
    const newCode = [...code];
    newCode[index] = cleaned;
    setCode(newCode);

    const full = newCode.join('');
    onCodeChange?.(full);

    if (cleaned && index < digits - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (full.length === digits && !newCode.includes('')) {
      onCodeComplete?.(full);
    }
  };

  const handleKeyPress = (index: number, key: string) => {
    if (key === 'Backspace') {
      if (!code[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
        const newCode = [...code];
        newCode[index - 1] = '';
        setCode(newCode);
        onCodeChange?.(newCode.join(''));
      }
    }
  };

  const handleAutoFill = () => {
    const demo = ['1', '2', '3', '4', '5', '6'].slice(0, digits);
    setCode(demo);
    const full = demo.join('');
    onCodeChange?.(full);
    onCodeComplete?.(full);
  };

  const handleResendPress = () => {
    if (secondsLeft === 0) {
      setSecondsLeft(resendCountdown);
      onResend?.();
    }
  };

  return (
    <View style={styles.container}>
      {/* Demo helper */}
      <TouchableOpacity
        onPress={handleAutoFill}
        style={styles.demoBanner}
        activeOpacity={0.8}
        accessibilityLabel="Auto-fill demo verification code"
      >
        <Text style={styles.demoBannerTitle}>✨ Demo Access</Text>
        <Text style={styles.demoBannerText}>
          Tap to autofill demo code: <Text style={styles.demoCodeBold}>123456</Text> (or enter any 6 digits)
        </Text>
      </TouchableOpacity>

      {/* Input boxes */}
      <View style={styles.row}>
        {code.map((digit, index) => {
          const isFocused = false; // We can style based on value or focus
          const isFilled = digit.length > 0;
          return (
            <RNTextInput
              key={index}
              ref={(ref) => {
                inputRefs.current[index] = ref;
              }}
              style={[
                styles.box,
                isFilled && styles.boxFilled,
                error ? styles.boxError : null,
              ]}
              keyboardType="number-pad"
              maxLength={1}
              value={digit}
              onChangeText={(val) => handleDigitChange(index, val)}
              onKeyPress={({ nativeEvent }) => handleKeyPress(index, nativeEvent.key)}
              selectTextOnFocus
              autoFocus={autoFocus && index === 0}
              accessible
              accessibilityLabel={`Digit ${index + 1} of ${digits}`}
            />
          );
        })}
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      {/* Resend with countdown */}
      <View style={styles.resendContainer}>
        {secondsLeft > 0 ? (
          <Text style={styles.countdownText}>
            Resend code in <Text style={styles.countdownHighlight}>{secondsLeft}s</Text>
          </Text>
        ) : (
          <TouchableOpacity
            onPress={handleResendPress}
            style={styles.resendButton}
            activeOpacity={0.7}
          >
            <Text style={styles.resendText}>Didn't receive code? Resend</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  demoBanner: {
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.22)',
    borderRadius: Radii.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.xl,
  },
  demoBannerTitle: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  demoBannerText: {
    color: '#334155',
    fontSize: Typography.size.xs,
    lineHeight: 18,
  },
  demoCodeBold: {
    color: '#1D4ED8',
    fontWeight: '800',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  box: {
    width: 48,
    height: 58,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    color: '#1E293B',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  boxFilled: {
    borderColor: '#2563EB',
    backgroundColor: '#FFFFFF',
    color: '#1D4ED8',
  },
  boxError: {
    borderColor: '#EF4444',
  },
  errorText: {
    color: '#EF4444',
    fontSize: Typography.size.xs,
    textAlign: 'center',
    marginBottom: Spacing.md,
    fontWeight: '500',
  },
  resendContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xs,
    minHeight: 32,
  },
  countdownText: {
    color: '#94A3B8',
    fontSize: Typography.size.sm,
    fontWeight: '500',
  },
  countdownHighlight: {
    color: '#2563EB',
    fontWeight: '700',
  },
  resendButton: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  resendText: {
    color: '#2563EB',
    fontSize: Typography.size.sm,
    fontWeight: '600',
  },
});
