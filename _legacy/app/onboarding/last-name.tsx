import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Keyboard, Easing } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import QuestionLayout from '../../components/QuestionLayout';
import NameInput from '../../components/NameInput';
import { Colors, Gradients, Typography, Spacing, Radii, Shadows } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

export default function LastNameScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();

  const [lastName, setLastName] = useState(data.lastName || '');
  const clean = lastName.trim();
  const isValid = clean.length >= 1;

  const firstName = data.firstName || 'You';
  const lastInitial = clean.charAt(0).toUpperCase();
  const publicName = lastInitial ? `${firstName} ${lastInitial}.` : firstName;

  const previewAnim = useRef(new Animated.Value(isValid ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(previewAnim, {
      toValue: isValid ? 1 : 0,
      friction: 7,
      tension: 70,
      useNativeDriver: true,
    }).start();
  }, [isValid]);

  const handleContinue = () => {
    if (!isValid) return;
    Keyboard.dismiss();
    updateData({ lastName: clean });
    router.push('/onboarding/gender');
  };

  return (
    <QuestionLayout
      step={2}
      totalSteps={10}
      eyebrow="STILL ABOUT YOU"
      title={`And your last name, ${firstName}?`}
      subtitle="Only your last initial is ever shown to people nearby."
      onContinue={handleContinue}
      isContinueDisabled={!isValid}
    >
      <NameInput
        value={lastName}
        onChangeText={setLastName}
        placeholder="Your last name"
        avatarText={`${firstName.charAt(0)}${lastInitial}`}
        avatarGradient={Gradients.violet}
        autoCapitalize="words"
        autoComplete="family-name"
        autoFocus
        returnKeyType="next"
        onSubmitEditing={handleContinue}
        accessibilityLabel="Last name"
      />

      {/* Live preview of how the user appears to others */}
      <Animated.View
        style={[
          styles.previewCard,
          {
            opacity: previewAnim,
            transform: [
              { translateY: previewAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) },
              { scale: previewAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
            ],
          },
        ]}
      >
        <Text style={styles.previewLabel}>HOW YOU'LL APPEAR NEARBY</Text>
        <View style={styles.previewRow}>
          <View style={styles.previewAvatar}>
            <LinearGradient
              colors={Gradients.violet}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <Text style={styles.previewAvatarText}>{firstName.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={styles.previewText}>
            <Text style={styles.previewName}>{publicName}</Text>
            <Text style={styles.previewMeta}>📍 0.4 mi away · just joined</Text>
          </View>
          <PrivacyBadge />
        </View>
      </Animated.View>
    </QuestionLayout>
  );
}

function PrivacyBadge() {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.View
      style={[
        styles.lockBadge,
        { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] }) }] },
      ]}
      accessibilityLabel="Last name is private"
    >
      <Text style={styles.lockIcon}>🔒</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    marginTop: Spacing.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    padding: Spacing.base,
    ...Shadows.md,
  },
  previewLabel: {
    color: Colors.textTertiary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: Spacing.md,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  previewAvatarText: {
    color: Colors.white,
    fontSize: Typography.size.lg,
    fontWeight: '800',
  },
  previewText: {
    flex: 1,
  },
  previewName: {
    color: Colors.textPrimary,
    fontSize: Typography.size.lg,
    fontWeight: '800',
  },
  previewMeta: {
    color: Colors.textSecondary,
    fontSize: Typography.size.xs,
    marginTop: 2,
  },
  lockBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.successMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockIcon: {
    fontSize: 15,
  },
});
