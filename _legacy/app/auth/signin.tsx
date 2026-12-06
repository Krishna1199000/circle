import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Keyboard,
  TouchableOpacity,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import ScreenHeader from '../../components/ScreenHeader';
import TextInput from '../../components/TextInput';
import PrimaryButton from '../../components/PrimaryButton';
import CircleLogo from '../../components/CircleLogo';
import { Colors, Typography, Spacing, Radii, Shadows } from '../../constants/theme';

interface FormErrors {
  identifier?: string;
  password?: string;
}

// Generate random dating app demo credentials
const generateDemoCredentials = () => {
  const names = ['alex', 'jordan', 'taylor', 'sam', 'morgan', 'riley', 'casey', 'charlie'];
  const randomName = names[Math.floor(Math.random() * names.length)];
  const randomNum = Math.floor(100 + Math.random() * 900);
  return {
    id: `${randomName}_${randomNum}@circle.app`,
    password: `circle${randomNum}!`,
    displayName: randomName.charAt(0).toUpperCase() + randomName.slice(1),
  };
};

export default function SignInScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Generated random demo credentials
  const [demoCreds, setDemoCreds] = useState(generateDemoCredentials);
  const [showPassword, setShowPassword] = useState(false);

  // Form state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  // Entrance animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;
  const cardScale = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 45,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.spring(cardScale, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleGenerateNewCreds = () => {
    const newCreds = generateDemoCredentials();
    setDemoCreds(newCreds);
    setCopiedNotice(true);
    setTimeout(() => setCopiedNotice(false), 2000);
  };

  const handleAutoFillAndSignIn = () => {
    setIdentifier(demoCreds.id);
    setPassword(demoCreds.password);
    setTouched({ identifier: true, password: true });
    setErrors({});

    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      // Navigate directly to the next step: Discover screen!
      router.replace('/discover');
    }, 700);
  };

  const validate = (): boolean => {
    const newErrors: FormErrors = {};

    if (!identifier.trim()) {
      newErrors.identifier = 'Please enter your Circle ID or email';
    } else if (identifier.trim().length < 3) {
      newErrors.identifier = 'ID must be at least 3 characters';
    }

    if (!password.trim()) {
      newErrors.password = 'Please enter your password';
    } else if (password.trim().length < 4) {
      newErrors.password = 'Password must be at least 4 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleBlur = (field: string) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const newErrors = { ...errors };

    if (field === 'identifier') {
      if (!identifier.trim()) newErrors.identifier = 'Please enter your Circle ID or email';
      else delete newErrors.identifier;
    }
    if (field === 'password') {
      if (!password.trim()) newErrors.password = 'Please enter your password';
      else delete newErrors.password;
    }
    setErrors(newErrors);
  };

  const handleSignIn = () => {
    Keyboard.dismiss();
    setTouched({ identifier: true, password: true });

    if (!validate()) return;

    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      // Proceed to the next step (discover screen)
      router.replace('/discover');
    }, 800);
  };

  const isFormFilled = identifier.trim().length > 0 && password.trim().length > 0;

  return (
    <View style={styles.container}>
      <ScreenHeader
        showBack
        rightContent={
          <View style={styles.headerRight}>
            <CircleLogo size={28} />
          </View>
        }
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: insets.bottom + Spacing['3xl'] },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <Animated.View
            style={[
              styles.headerSection,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            <Text style={styles.heading}>Welcome back.</Text>
            <Text style={styles.subheading}>
              Step back into your circle to see your matches.
            </Text>
          </Animated.View>

          {/* Random Demo ID & Password Card */}
          <Animated.View
            style={[
              styles.demoCard,
              {
                opacity: fadeAnim,
                transform: [{ scale: cardScale }],
              },
            ]}
          >
            <View style={styles.demoCardHeader}>
              <View style={styles.demoBadge}>
                <Text style={styles.demoBadgeDot}>●</Text>
                <Text style={styles.demoBadgeText}>INSTANT DEMO CREDENTIALS</Text>
              </View>
              <TouchableOpacity
                onPress={handleGenerateNewCreds}
                style={styles.refreshButton}
                activeOpacity={0.7}
                accessibilityLabel="Generate new random credentials"
              >
                <Text style={styles.refreshIcon}>🎲</Text>
                <Text style={styles.refreshText}>Generate New</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.credentialsRow}>
              <View style={styles.credField}>
                <Text style={styles.credLabel}>Random ID</Text>
                <Text style={styles.credValue} numberOfLines={1}>
                  {demoCreds.id}
                </Text>
              </View>
              <View style={styles.credDivider} />
              <View style={styles.credField}>
                <Text style={styles.credLabel}>Password</Text>
                <Text style={styles.credValue}>{demoCreds.password}</Text>
              </View>
            </View>

            {copiedNotice && (
              <Text style={styles.copiedText}>✨ Generated fresh credentials!</Text>
            )}

            <TouchableOpacity
              onPress={handleAutoFillAndSignIn}
              style={styles.quickFillButton}
              activeOpacity={0.85}
              accessibilityLabel="Auto-fill credentials and enter app"
            >
              <Text style={styles.quickFillIcon}>⚡</Text>
              <Text style={styles.quickFillText}>One-Tap Fill & Sign In</Text>
            </TouchableOpacity>
          </Animated.View>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or sign in manually</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Form */}
          <Animated.View style={{ opacity: fadeAnim }}>
            <TextInput
              label="Circle ID or Email"
              placeholder="e.g. alex@circle.app"
              value={identifier}
              onChangeText={(text) => {
                setIdentifier(text);
                if (touched.identifier) {
                  const newErrors = { ...errors };
                  if (!text.trim()) newErrors.identifier = 'Required';
                  else delete newErrors.identifier;
                  setErrors(newErrors);
                }
              }}
              onBlur={() => handleBlur('identifier')}
              error={touched.identifier ? errors.identifier : undefined}
              autoCapitalize="none"
              keyboardType="email-address"
              returnKeyType="next"
            />

            <View style={styles.passwordContainer}>
              <TextInput
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (touched.password) {
                    const newErrors = { ...errors };
                    if (!text.trim()) newErrors.password = 'Required';
                    else delete newErrors.password;
                    setErrors(newErrors);
                  }
                }}
                onBlur={() => handleBlur('password')}
                error={touched.password ? errors.password : undefined}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleSignIn}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeToggle}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Text style={styles.eyeToggleText}>{showPassword ? 'Hide' : 'Show'}</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.forgotPassButton} activeOpacity={0.7}>
              <Text style={styles.forgotPassText}>Forgot password?</Text>
            </TouchableOpacity>
          </Animated.View>
        </ScrollView>

        {/* Bottom CTA */}
        <View style={[styles.bottomSection, { paddingBottom: insets.bottom + Spacing.base }]}>
          <PrimaryButton
            title="Sign in"
            onPress={handleSignIn}
            disabled={!isFormFilled}
            loading={loading}
            accessibilityLabel="Sign in to your account"
          />

          <TouchableOpacity
            onPress={() => router.push({ pathname: '/auth/otp', params: { mode: 'signin', email: identifier.trim() || 'demo@circle.app' } })}
            style={{ alignItems: 'center', marginTop: Spacing.sm, paddingVertical: 4 }}
          >
            <Text style={{ color: Colors.accent, fontSize: Typography.size.sm, fontWeight: '600' }}>
              Sign in with one-time code (OTP)
            </Text>
          </TouchableOpacity>

          <View style={styles.signUpPrompt}>
            <Text style={styles.signUpPromptText}>Don't have an account?</Text>
            <TouchableOpacity onPress={() => router.push('/auth/signup')}>
              <Text style={styles.signUpLink}> Create one</Text>
            </TouchableOpacity>
          </View>
        </View>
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
  headerRight: {
    paddingRight: Spacing.sm,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    flexGrow: 1,
  },
  headerSection: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  heading: {
    color: Colors.textPrimary,
    fontSize: Typography.size['3xl'],
    fontWeight: '700',
    letterSpacing: Typography.letterSpacing.tight,
    lineHeight: Typography.size['3xl'] * Typography.lineHeight.snug,
  },
  subheading: {
    color: Colors.textSecondary,
    fontSize: Typography.size.base,
    fontWeight: '400',
    marginTop: Spacing.sm,
    letterSpacing: Typography.letterSpacing.wide,
  },
  // Random credentials card
  demoCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    borderWidth: 1.5,
    borderColor: Colors.accentLight,
    marginBottom: Spacing.xl,
    ...Shadows.sm,
  },
  demoCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  demoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.accentMuted,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radii.full,
  },
  demoBadgeDot: {
    color: Colors.accent,
    fontSize: 8,
    marginRight: 4,
  },
  demoBadgeText: {
    color: Colors.accentDark,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: Spacing.xs,
  },
  refreshIcon: {
    fontSize: 13,
    marginRight: 4,
  },
  refreshText: {
    color: Colors.accent,
    fontSize: Typography.size.xs,
    fontWeight: '600',
  },
  credentialsRow: {
    backgroundColor: Colors.white,
    borderRadius: Radii.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    marginBottom: Spacing.md,
  },
  credField: {
    marginVertical: 2,
  },
  credLabel: {
    color: Colors.textTertiary,
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  credValue: {
    color: Colors.textPrimary,
    fontSize: Typography.size.sm,
    fontWeight: '600',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  credDivider: {
    height: 1,
    backgroundColor: Colors.surfaceBorder,
    marginVertical: Spacing.sm,
  },
  copiedText: {
    color: Colors.accent,
    fontSize: Typography.size.xs,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  quickFillButton: {
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    borderRadius: Radii.md,
    ...Shadows.sm,
  },
  quickFillIcon: {
    color: Colors.white,
    fontSize: 15,
    marginRight: 6,
  },
  quickFillText: {
    color: Colors.white,
    fontSize: Typography.size.sm,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.surfaceBorder,
  },
  dividerText: {
    color: Colors.textTertiary,
    fontSize: Typography.size.xs,
    marginHorizontal: Spacing.md,
    fontWeight: '500',
  },
  passwordContainer: {
    position: 'relative',
  },
  eyeToggle: {
    position: 'absolute',
    right: Spacing.base,
    top: 38,
  },
  eyeToggleText: {
    color: Colors.accent,
    fontSize: Typography.size.sm,
    fontWeight: '600',
  },
  forgotPassButton: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.sm,
    marginBottom: Spacing.lg,
  },
  forgotPassText: {
    color: Colors.textSecondary,
    fontSize: Typography.size.xs,
    fontWeight: '500',
  },
  bottomSection: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.base,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: Colors.surfaceBorder,
    backgroundColor: Colors.background,
  },
  signUpPrompt: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  signUpPromptText: {
    color: Colors.textSecondary,
    fontSize: Typography.size.sm,
  },
  signUpLink: {
    color: Colors.accent,
    fontSize: Typography.size.sm,
    fontWeight: '600',
  },
});
