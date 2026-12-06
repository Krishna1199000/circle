import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import CircleLogo from '../../components/CircleLogo';
import PrimaryButton from '../../components/PrimaryButton';
import AmbientBackground from '../../components/AmbientBackground';
import ConfettiBurst from '../../components/ConfettiBurst';
import { INTERESTS_DATA, VIBE_WORDS } from '../../constants/onboarding';
import { Colors, Gradients, Typography, Spacing, Radii } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';
import { haptics } from '../../utils/haptics';

const NEARBY_COUNT = 14;

export default function OnboardingCompletionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { data } = useOnboarding();

  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const logoIn = useRef(new Animated.Value(0)).current;
  const textIn = useRef(new Animated.Value(0)).current;
  const cardFlip = useRef(new Animated.Value(0)).current;
  const badgeIn = useRef(new Animated.Value(0)).current;
  const counter = useRef(new Animated.Value(0)).current;

  const [count, setCount] = useState(0);
  const [confetti, setConfetti] = useState(0);

  useEffect(() => {
    const makeRipple = (anim: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(anim, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      );
    const loops = [makeRipple(ripple1, 0), makeRipple(ripple2, 1200)];
    loops.forEach((l) => l.start());

    const id = counter.addListener(({ value }) => setCount(Math.round(value)));

    // Fixed delays rather than a chained sequence, so slow-settling springs never hold up later beats
    Animated.parallel([
      Animated.spring(logoIn, { toValue: 1, friction: 5, tension: 60, useNativeDriver: true }),
      Animated.timing(textIn, { toValue: 1, duration: 450, delay: 350, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(cardFlip, { toValue: 1, duration: 700, delay: 750, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }),
      Animated.spring(badgeIn, { toValue: 1, delay: 1500, friction: 6, tension: 80, useNativeDriver: true }),
      Animated.timing(counter, { toValue: NEARBY_COUNT, duration: 1200, delay: 1500, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
    ]).start();

    const celebrate = setTimeout(() => {
      haptics.success();
      setConfetti((c) => c + 1);
    }, 1350);

    return () => {
      loops.forEach((l) => l.stop());
      counter.removeListener(id);
      clearTimeout(celebrate);
    };
  }, []);

  const displayName = data.firstName || data.name || 'You';
  const lastInitial = data.lastName ? ` ${data.lastName.charAt(0).toUpperCase()}.` : '';
  const vibes = VIBE_WORDS.filter((v) => data.vibe.includes(v.id));
  const interests = INTERESTS_DATA.filter((i) => data.interests.includes(i.id)).slice(0, 5);

  const rippleStyle = (anim: Animated.Value) => ({
    opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.7, 2.1] }) }],
  });

  return (
    <View style={styles.container}>
      <AmbientBackground intensity={0.5} />

      <View style={[styles.content, { paddingTop: insets.top + Spacing.xl }]}>
        {/* Logo with ripples */}
        <View style={styles.rippleCenter}>
          <Animated.View style={[styles.rippleRing, rippleStyle(ripple1)]} />
          <Animated.View style={[styles.rippleRing, rippleStyle(ripple2)]} />
          <Animated.View style={[styles.logoBadge, { transform: [{ scale: logoIn }] }]}>
            <CircleLogo size={62} />
          </Animated.View>
        </View>

        <Animated.View
          style={{
            opacity: textIn,
            transform: [{ translateY: textIn.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
          }}
        >
          <Text style={styles.headline}>
            {data.firstName ? `You're in, ${data.firstName}.` : "You're in."}
          </Text>
          <Text style={styles.subheadline}>Here's the you your circle will meet.</Text>
        </Animated.View>

        {/* Profile card flips up into place */}
        <View style={styles.cardStage}>
          <Animated.View
            style={[
              styles.cardShadow,
              {
                opacity: cardFlip.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                transform: [
                  { perspective: 900 },
                  { rotateX: cardFlip.interpolate({ inputRange: [0, 1], outputRange: ['75deg', '0deg'] }) },
                  { translateY: cardFlip.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
                ],
              },
            ]}
          >
            <LinearGradient colors={Gradients.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
              <View style={styles.cardDecoA} />
              <View style={styles.cardDecoB} />

              <View style={styles.cardHeader}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardName}>
                    {displayName}
                    {lastInitial}
                  </Text>
                  <Text style={styles.cardMeta}>📍 New in your neighbourhood</Text>
                </View>
              </View>

              {vibes.length > 0 ? (
                <View style={styles.vibeRow}>
                  {vibes.map((v) => (
                    <View key={v.id} style={styles.vibePill}>
                      <Text style={styles.vibeText}>
                        {v.icon} {v.label}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {interests.length > 0 ? (
                <View style={styles.interestRow}>
                  {interests.map((i) => (
                    <View key={i.id} style={styles.interestBubble}>
                      <Text style={styles.interestIcon}>{i.icon}</Text>
                    </View>
                  ))}
                  {data.interests.length > interests.length ? (
                    <Text style={styles.moreText}>+{data.interests.length - interests.length}</Text>
                  ) : null}
                </View>
              ) : null}
            </LinearGradient>
          </Animated.View>

          <View style={styles.confettiOrigin}>
            <ConfettiBurst trigger={confetti} count={44} spread={260} />
          </View>
        </View>

        <Animated.View
          style={[
            styles.badge,
            { opacity: badgeIn, transform: [{ scale: badgeIn }] },
          ]}
        >
          <View style={styles.liveDot} />
          <Text style={styles.badgeText}>
            <Text style={styles.badgeCount}>{count} people</Text> in your circle right now
          </Text>
        </Animated.View>
      </View>

      <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.xl }]}>
        <PrimaryButton
          title="Enter your circle"
          onPress={() => router.replace('/discover')}
          accessibilityLabel="Enter your circle and view matches"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'space-between',
  },
  flex: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  rippleCenter: {
    width: 120,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  rippleRing: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: Colors.accent,
  },
  logoBadge: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 6,
  },
  headline: {
    fontSize: Typography.size['3xl'],
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.6,
  },
  subheadline: {
    fontSize: Typography.size.base,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  cardStage: {
    width: '100%',
    marginTop: Spacing.xl,
    alignItems: 'center',
  },
  cardShadow: {
    width: '100%',
    borderRadius: Radii['2xl'],
    shadowColor: '#1D4ED8',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.3,
    shadowRadius: 24,
    elevation: 12,
  },
  card: {
    borderRadius: Radii['2xl'],
    padding: Spacing.xl,
    overflow: 'hidden',
  },
  cardDecoA: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    top: -90,
    right: -70,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  cardDecoB: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    bottom: -50,
    left: -30,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  avatarText: {
    color: Colors.white,
    fontSize: Typography.size['2xl'],
    fontWeight: '800',
  },
  cardName: {
    color: Colors.white,
    fontSize: Typography.size['2xl'],
    fontWeight: '800',
  },
  cardMeta: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: Typography.size.xs,
    marginTop: 2,
  },
  vibeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginTop: Spacing.base,
  },
  vibePill: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: Radii.full,
    paddingVertical: 5,
    paddingHorizontal: Spacing.md,
  },
  vibeText: {
    color: Colors.white,
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  interestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.base,
  },
  interestBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -6,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  interestIcon: {
    fontSize: 17,
  },
  moreText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: Typography.size.sm,
    marginLeft: Spacing.md,
  },
  confettiOrigin: {
    position: 'absolute',
    top: 20,
    alignSelf: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.xl,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.25)',
    borderRadius: Radii.full,
    paddingVertical: 10,
    paddingHorizontal: Spacing.lg,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
    marginRight: 8,
  },
  badgeText: {
    color: Colors.textPrimary,
    fontSize: Typography.size.sm,
    fontWeight: '500',
  },
  badgeCount: {
    fontWeight: '800',
    color: Colors.accentDark,
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
  },
});
