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
import { useRouter } from 'expo-router';
import ScreenHeader from '../../components/ScreenHeader';
import AuthInput from '../../components/AuthInput';
import PrimaryButton from '../../components/PrimaryButton';
import { Colors, Typography, Spacing } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpEmailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, updateData } = useOnboarding();

  const [email, setEmail] = useState(data.email || '');
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  const handleContinue = () => {
    Keyboard.dismiss();

    if (!email.trim()) {
      setError('Please enter your email address');
      return;
    }

    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Please enter a valid email address');
      return;
    }

    setError(undefined);
    setLoading(true);

    const cleanEmail = email.trim();
    updateData({ email: cleanEmail });

    setTimeout(() => {
      setLoading(false);
      router.push({
        pathname: '/auth/otp',
        params: { mode: 'signup', email: cleanEmail },
      });
    }, 350);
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
            <Text style={styles.stepIndicator}>STEP 1 OF 4</Text>
            <Text style={styles.heading}>What's your email?</Text>
            <Text style={styles.subheading}>
              We'll send you a quick 6-digit code to verify your circle identity.
            </Text>
          </View>

          <AuthInput
            label="Email Address"
            placeholder="you@example.com"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (error) setError(undefined);
            }}
            error={error}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            showClear
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleContinue}
          />

          <Text style={styles.disclaimer}>
            By continuing, you agree to discover and connect with local members respectfully.
          </Text>
        </ScrollView>

        <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.base }]}>
          <PrimaryButton
            title="Continue"
            onPress={handleContinue}
            disabled={!email.trim()}
            loading={loading}
            accessibilityLabel="Continue to verification code"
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
    marginBottom: Spacing['2xl'],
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
  disclaimer: {
    color: '#94A3B8',
    fontSize: Typography.size.xs,
    lineHeight: 18,
    marginTop: Spacing.sm,
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.base,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
});
