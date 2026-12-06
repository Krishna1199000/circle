import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import ScreenHeader from '../../components/ScreenHeader';
import PrimaryButton from '../../components/PrimaryButton';
import SecondaryButton from '../../components/SecondaryButton';
import AmbientBackground from '../../components/AmbientBackground';
import { haptics } from '../../utils/haptics';
import { Typography, Spacing, Radii } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const NEARBY_PINS = [
  { id: '1', x: -65, y: -45, label: '0.4 mi' },
  { id: '2', x: 75, y: -30, label: '0.8 mi' },
  { id: '3', x: -45, y: 55, label: '1.2 mi' },
  { id: '4', x: 60, y: 65, label: '1.5 mi' },
];

export default function LocationIntroScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { updateData } = useOnboarding();
  const [loading, setLoading] = useState(false);

  // Entrance animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;

  // Radar sweep animation
  const radarSweep = useRef(new Animated.Value(0)).current;

  // Pulse rings
  const pulseRing1 = useRef(new Animated.Value(0)).current;
  const pulseRing2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 350,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // Radar sweep
    Animated.loop(
      Animated.timing(radarSweep, {
        toValue: 1,
        duration: 3500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // Concentric pulses
    const createPulse = (anim: Animated.Value, delay: number) => {
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: 2200,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: 0,
            useNativeDriver: true,
          }),
        ])
      ).start();
    };

    createPulse(pulseRing1, 0);
    createPulse(pulseRing2, 1100);
  }, []);

  const handleEnableLocation = () => {
    setLoading(true);
    haptics.success();
    updateData({ locationEnabled: true });
    setTimeout(() => {
      setLoading(false);
      router.push('/onboarding/completion');
    }, 450);
  };

  const handleSkipLocation = () => {
    updateData({ locationEnabled: false });
    router.push('/onboarding/completion');
  };

  const radarRotation = radarSweep.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const ring1Scale = pulseRing1.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 1.4],
  });
  const ring1Opacity = pulseRing1.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0.6, 0.3, 0],
  });

  const ring2Scale = pulseRing2.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 1.4],
  });
  const ring2Opacity = pulseRing2.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0.6, 0.3, 0],
  });

  return (
    <View style={styles.container}>
      <AmbientBackground />
      <ScreenHeader showBack />

      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        {/* Animated Radar Visual Stage */}
        <View style={styles.visualStage}>
          {/* Static Concentric Circles */}
          <View style={[styles.staticRing, { width: 90, height: 90, borderRadius: 45 }]} />
          <View style={[styles.staticRing, { width: 170, height: 170, borderRadius: 85 }]} />
          <View style={[styles.staticRing, { width: 250, height: 250, borderRadius: 125 }]} />

          {/* Dynamic Expanding Waves */}
          <Animated.View
            style={[
              styles.pulseWave,
              {
                width: 170,
                height: 170,
                borderRadius: 85,
                transform: [{ scale: ring1Scale }],
                opacity: ring1Opacity,
              },
            ]}
          />
          <Animated.View
            style={[
              styles.pulseWave,
              {
                width: 170,
                height: 170,
                borderRadius: 85,
                transform: [{ scale: ring2Scale }],
                opacity: ring2Opacity,
              },
            ]}
          />

          {/* Sweeping Radar Scanner */}
          <Animated.View
            style={[
              styles.sweepContainer,
              { transform: [{ rotate: radarRotation }] },
            ]}
          >
            <View style={styles.sweepLine} />
          </Animated.View>

          {/* Nearby Member Nodes */}
          {NEARBY_PINS.map((pin) => (
            <View
              key={pin.id}
              style={[
                styles.pinContainer,
                { transform: [{ translateX: pin.x }, { translateY: pin.y }] },
              ]}
            >
              <View style={styles.pinAura} />
              <View style={styles.pinDot} />
            </View>
          ))}

          {/* Center Point: "YOU" */}
          <View style={styles.userPin}>
            <View style={styles.userPinCore} />
          </View>
        </View>

        {/* Text Section */}
        <View style={styles.textContainer}>
          <Text style={styles.title}>Your circle starts around you</Text>
          <Text style={styles.description}>
            Circle One connects you with genuine people who share your wavelength in your immediate neighborhood.
          </Text>

          <View style={styles.privacyCard}>
            <Text style={styles.shieldIcon}>🛡️</Text>
            <View style={styles.privacyTextWrap}>
              <Text style={styles.privacyTitle}>Approximate location only</Text>
              <Text style={styles.privacyBody}>
                We only ever use your general neighborhood radius. Your exact address, live GPS coordinates, and real-time movement are never shared.
              </Text>
            </View>
          </View>
        </View>

        {/* Bottom Actions */}
        <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.lg }]}>
          <PrimaryButton
            title="Enable location"
            onPress={handleEnableLocation}
            loading={loading}
            accessibilityLabel="Enable location for Circle One"
          />

          <SecondaryButton
            title="Not now"
            onPress={handleSkipLocation}
            accessibilityLabel="Skip location for now"
            style={styles.skipButton}
          />
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
  },
  visualStage: {
    height: 250,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
    position: 'relative',
  },
  staticRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(37, 99, 235, 0.15)',
    backgroundColor: 'rgba(37, 99, 235, 0.02)',
  },
  pulseWave: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#3B82F6',
    backgroundColor: 'rgba(59, 130, 246, 0.06)',
  },
  sweepContainer: {
    position: 'absolute',
    width: 250,
    height: 250,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sweepLine: {
    position: 'absolute',
    width: 125,
    height: 2,
    backgroundColor: 'rgba(37, 99, 235, 0.4)',
    right: 0,
    top: 124,
  },
  pinContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: 24,
    height: 24,
  },
  pinAura: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(37, 99, 235, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.35)',
  },
  pinDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#2563EB',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  userPin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 3,
    borderColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  userPinCore: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#2563EB',
  },
  textContainer: {
    paddingHorizontal: Spacing['2xl'],
    alignItems: 'center',
  },
  title: {
    fontSize: Typography.size['2xl'],
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: Spacing.sm,
    lineHeight: 32,
  },
  description: {
    fontSize: Typography.size.sm,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: Spacing.xl,
  },
  privacyCard: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'flex-start',
  },
  shieldIcon: {
    fontSize: 20,
    marginRight: Spacing.md,
    marginTop: 2,
  },
  privacyTextWrap: {
    flex: 1,
  },
  privacyTitle: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 2,
  },
  privacyBody: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16,
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.xs,
  },
  skipButton: {
    marginTop: Spacing.xs,
  },
});
