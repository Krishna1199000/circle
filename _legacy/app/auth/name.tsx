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
import { Typography, Spacing } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

export default function NameScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, updateData } = useOnboarding();

  const [name, setName] = useState(data.name || '');
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  const handleContinue = () => {
    Keyboard.dismiss();
    const cleanName = name.trim();

    if (!cleanName) {
      setError('Please enter your name');
      return;
    }
    if (cleanName.length < 2) {
      setError('Name must be at least 2 characters');
      return;
    }

    setError(undefined);
    setLoading(true);

    updateData({ name: cleanName });

    setTimeout(() => {
      setLoading(false);
      // Route to Question 1 of 8: Gender
      router.push('/onboarding/gender');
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
            <Text style={styles.stepIndicator}>STEP 4 OF 4</Text>
            <Text style={styles.heading}>What should people call you?</Text>
            <Text style={styles.subheading}>
              This is how you will be seen by people around you in your circle.
            </Text>
          </View>

          <AuthInput
            label="First Name"
            placeholder="e.g. Maya"
            value={name}
            onChangeText={(text) => {
              setName(text);
              if (error) setError(undefined);
            }}
            error={error}
            autoCapitalize="words"
            autoComplete="given-name"
            showClear
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleContinue}
          />

          <Text style={styles.disclaimer}>
            You can add photos, interests, and proximity bio details once your circle is active.
          </Text>
        </ScrollView>

        <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.base }]}>
          <PrimaryButton
            title="Continue to Questions"
            onPress={handleContinue}
            disabled={!name.trim()}
            loading={loading}
            accessibilityLabel="Continue to onboarding questions"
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
