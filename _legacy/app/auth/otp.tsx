import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import ScreenHeader from '../../components/ScreenHeader';
import PrimaryButton from '../../components/PrimaryButton';
import OTPInput from '../../components/OTPInput';
import { Typography, Spacing } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

export default function OTPScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; email?: string }>();
  const { data } = useOnboarding();

  const isSignIn = params.mode === 'signin';
  const displayEmail = params.email || data.email || 'your email';

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  const handleVerify = (otpCode?: string) => {
    Keyboard.dismiss();
    const finalCode = otpCode || code;

    if (finalCode.length < 6) {
      setError('Please enter the 6-digit code');
      return;
    }

    setError(undefined);
    setLoading(true);

    setTimeout(() => {
      setLoading(false);
      // For prototype, any 6-digit code or 123456 succeeds
      if (isSignIn) {
        router.replace('/discover');
      } else {
        router.push({
          pathname: '/auth/phone',
          params: { email: displayEmail },
        });
      }
    }, 450);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader showBack />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + Spacing.xl },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.headingSection}>
            <Text style={styles.stepIndicator}>
              {isSignIn ? 'VERIFICATION' : 'STEP 2 OF 4'}
            </Text>
            <Text style={styles.heading}>Check your email</Text>
            <Text style={styles.subheading}>
              We sent a 6-digit verification code to{' '}
              <Text style={styles.emailHighlight}>{displayEmail}</Text>.
            </Text>
          </View>

          {/* 6-Digit OTP Input with Timer & Demo Auto-fill */}
          <OTPInput
            digits={6}
            onCodeChange={(val) => {
              setCode(val);
              if (error) setError(undefined);
            }}
            onCodeComplete={(completedCode) => {
              setCode(completedCode);
              handleVerify(completedCode);
            }}
            error={error}
            resendCountdown={45}
            onResend={() => {
              setError(undefined);
            }}
          />
        </ScrollView>

        <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.base }]}>
          <PrimaryButton
            title="Verify & Continue"
            onPress={() => handleVerify()}
            disabled={code.length < 6}
            loading={loading}
            accessibilityLabel="Verify code"
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    flexGrow: 1,
  },
  headingSection: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  stepIndicator: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: Spacing.xs,
  },
  heading: {
    color: '#1E293B',
    fontSize: Typography.size['3xl'],
    fontWeight: '700',
    letterSpacing: -0.5,
    lineHeight: 38,
  },
  subheading: {
    color: '#64748B',
    fontSize: Typography.size.base,
    marginTop: Spacing.sm,
    lineHeight: 22,
  },
  emailHighlight: {
    color: '#1E293B',
    fontWeight: '600',
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.base,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
});
