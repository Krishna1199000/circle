import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import ScreenHeader from '../../components/ScreenHeader';
import AuthInput from '../../components/AuthInput';
import PrimaryButton from '../../components/PrimaryButton';
import { Typography, Spacing, Radii } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const COUNTRY_CODES = [
  { code: '+1', label: 'US/CA (+1)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+91', label: 'IN (+91)' },
  { code: '+61', label: 'AU (+61)' },
];

export default function PhoneScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data, updateData } = useOnboarding();

  const [countryCode, setCountryCode] = useState(data.countryCode || '+1');
  const [showPicker, setShowPicker] = useState(false);
  const [phone, setPhone] = useState(data.phone || '');
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);

  const handleContinue = () => {
    Keyboard.dismiss();
    const cleanPhone = phone.replace(/[^0-9]/g, '');

    if (!cleanPhone) {
      setError('Please enter your phone number');
      return;
    }
    if (cleanPhone.length < 8) {
      setError('Please enter a valid phone number (at least 8 digits)');
      return;
    }

    setError(undefined);
    setLoading(true);

    updateData({ countryCode, phone: cleanPhone });

    setTimeout(() => {
      setLoading(false);
      router.push('/auth/name');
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
            <Text style={styles.stepIndicator}>STEP 3 OF 4</Text>
            <Text style={styles.heading}>What's your phone number?</Text>
            <Text style={styles.subheading}>
              We use phone verification to ensure everyone in your circle is authentic and real.
            </Text>
          </View>

          {/* Country code pills */}
          <View style={styles.codesRow}>
            {COUNTRY_CODES.map((item) => {
              const isSelected = countryCode === item.code;
              return (
                <TouchableOpacity
                  key={item.code}
                  onPress={() => setCountryCode(item.code)}
                  style={[styles.codePill, isSelected && styles.codePillSelected]}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.codePillText, isSelected && styles.codePillTextSelected]}>
                    {item.code}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <AuthInput
            label="Mobile Number"
            prefix={countryCode}
            placeholder="(555) 000-0000"
            value={phone}
            onChangeText={(text) => {
              setPhone(text);
              if (error) setError(undefined);
            }}
            error={error}
            keyboardType="phone-pad"
            autoComplete="tel"
            showClear
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleContinue}
          />

          <View style={styles.privacyBox}>
            <Text style={styles.privacyIcon}>🔒</Text>
            <Text style={styles.disclaimer}>
              Your phone number is strictly kept private and is never shown to others in your circle.
            </Text>
          </View>
        </ScrollView>

        <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.base }]}>
          <PrimaryButton
            title="Continue"
            onPress={handleContinue}
            disabled={!phone.trim()}
            loading={loading}
            accessibilityLabel="Continue to name step"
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
  codesRow: {
    flexDirection: 'row',
    marginBottom: Spacing.base,
    gap: Spacing.sm,
  },
  codePill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: Radii.full,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  codePillSelected: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  codePillText: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: '#64748B',
  },
  codePillTextSelected: {
    color: '#FFFFFF',
  },
  privacyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: Radii.md,
    padding: Spacing.md,
    marginTop: Spacing.xs,
  },
  privacyIcon: {
    fontSize: 14,
    marginRight: Spacing.sm,
  },
  disclaimer: {
    flex: 1,
    color: '#64748B',
    fontSize: Typography.size.xs,
    lineHeight: 17,
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.base,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
});
