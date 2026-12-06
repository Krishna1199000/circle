import React, { useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  ScrollView,
  Easing,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import ScreenHeader from './ScreenHeader';
import ProgressIndicator from './ProgressIndicator';
import PrimaryButton from './PrimaryButton';
import AmbientBackground from './AmbientBackground';
import ReactionPill from './ReactionPill';
import { Colors, Typography, Spacing } from '../constants/theme';

interface QuestionLayoutProps {
  step: number;
  totalSteps?: number;
  /** Small uppercase label above the title, e.g. "ABOUT YOU" */
  eyebrow?: string;
  title: string;
  subtitle?: string;
  /** Live feedback line that animates whenever its text changes */
  reaction?: string;
  children: React.ReactNode;
  onContinue: () => void;
  onBack?: () => void;
  isContinueDisabled?: boolean;
  continueTitle?: string;
  loading?: boolean;
  /** Set false for gesture-driven questions (swipe decks, sliders) so drags aren't stolen by scroll */
  scrollable?: boolean;
}

/**
 * QuestionLayout shell for all onboarding questionnaire screens.
 * Title reveals word by word, the body rises in after it, and the answer area
 * can report back to the user through the reaction pill.
 */
export default function QuestionLayout({
  step,
  totalSteps = 8,
  eyebrow,
  title,
  subtitle,
  reaction,
  children,
  onContinue,
  onBack,
  isContinueDisabled = false,
  continueTitle = 'Continue',
  loading = false,
  scrollable = true,
}: QuestionLayoutProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const words = useMemo(() => title.split(' '), [title]);
  const wordAnims = useRef(words.map(() => new Animated.Value(0))).current;
  const subtitleAnim = useRef(new Animated.Value(0)).current;
  const bodyAnim = useRef(new Animated.Value(0)).current;

  const opacity = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const wordStagger = Animated.stagger(
      55,
      wordAnims.map((anim) =>
        Animated.timing(anim, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.back(1.4)),
          useNativeDriver: true,
        })
      )
    );

    Animated.parallel([
      wordStagger,
      Animated.timing(subtitleAnim, {
        toValue: 1,
        duration: 400,
        delay: 180 + words.length * 40,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(bodyAnim, {
        toValue: 1,
        duration: 520,
        delay: 260 + words.length * 45,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [step]);

  const exitThen = (direction: 1 | -1, done: () => void) => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateX, {
        toValue: -24 * direction,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      done();
      // Restore so the screen is intact if the user navigates back to it
      opacity.setValue(1);
      translateX.setValue(0);
    });
  };

  const handleContinue = () => {
    if (isContinueDisabled || loading) return;
    exitThen(1, onContinue);
  };

  const handleBack = () => {
    exitThen(-1, () => (onBack ? onBack() : router.back()));
  };

  const header = (
    <View style={styles.headerSection}>
      {eyebrow ? (
        <Animated.Text style={[styles.eyebrow, { opacity: subtitleAnim }]}>{eyebrow}</Animated.Text>
      ) : null}
      <View style={styles.titleRow} accessible accessibilityRole="header" accessibilityLabel={title}>
        {words.map((word, i) => (
          <Animated.Text
            key={`${word}-${i}`}
            style={[
              styles.title,
              {
                opacity: wordAnims[i],
                transform: [
                  {
                    translateY: wordAnims[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            {word}
            {i < words.length - 1 ? ' ' : ''}
          </Animated.Text>
        ))}
      </View>
      {subtitle ? (
        <Animated.Text
          style={[
            styles.subtitle,
            {
              opacity: subtitleAnim,
              transform: [
                {
                  translateY: subtitleAnim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }),
                },
              ],
            },
          ]}
        >
          {subtitle}
        </Animated.Text>
      ) : null}
      {reaction ? <ReactionPill text={reaction} /> : null}
    </View>
  );

  const body = (
    <Animated.View
      style={[
        styles.bodySection,
        {
          opacity: bodyAnim,
          transform: [
            { translateY: bodyAnim.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );

  return (
    <View style={styles.container}>
      <AmbientBackground />

      <ScreenHeader
        showBack
        onBack={handleBack}
        rightContent={<ProgressIndicator currentStep={step} totalSteps={totalSteps} />}
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.flex, { opacity, transform: [{ translateX }] }]}>
          {scrollable ? (
            <ScrollView
              style={styles.flex}
              contentContainerStyle={[styles.scrollContent, { paddingBottom: Spacing['2xl'] }]}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {header}
              {body}
            </ScrollView>
          ) : (
            <View style={[styles.flex, styles.scrollContent]}>
              {header}
              {body}
            </View>
          )}

          {/* Bottom Pinned Continue Button */}
          <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.base }]}>
            <PrimaryButton
              title={continueTitle}
              onPress={handleContinue}
              disabled={isContinueDisabled}
              loading={loading}
              accessibilityLabel={continueTitle}
            />
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    flexGrow: 1,
  },
  headerSection: {
    marginBottom: Spacing.xl,
  },
  eyebrow: {
    color: Colors.accentDark,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.6,
    marginBottom: Spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  title: {
    fontSize: Typography.size['3xl'],
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.6,
    lineHeight: 38,
  },
  subtitle: {
    fontSize: Typography.size.base,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    lineHeight: 22,
    letterSpacing: 0.1,
  },
  bodySection: {
    flex: 1,
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
  },
});
