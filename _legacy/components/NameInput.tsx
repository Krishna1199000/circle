import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Animated,
  Easing,
  TextInputProps,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, GradientStops, Typography, Spacing } from '../constants/theme';
import { haptics } from '../utils/haptics';

interface NameInputProps extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  value: string;
  onChangeText: (text: string) => void;
  /** Letter(s) shown in the avatar. Defaults to the first letter of value. */
  avatarText?: string;
  avatarGradient?: GradientStops;
  /** Shown under the input once the name looks complete */
  greeting?: string;
}

/**
 * Large, borderless name entry. The avatar above it fills with the user's initial
 * as they type, the underline grows with the name, and a greeting fades in.
 */
export default function NameInput({
  value,
  onChangeText,
  avatarText,
  avatarGradient = Gradients.primary,
  greeting,
  placeholder,
  ...props
}: NameInputProps) {
  const [focused, setFocused] = useState(false);
  const initial = (avatarText ?? value.trim().charAt(0)).toUpperCase();

  const avatarPop = useRef(new Animated.Value(1)).current;
  const avatarFill = useRef(new Animated.Value(initial ? 1 : 0)).current;
  const underline = useRef(new Animated.Value(0)).current;
  const greetingAnim = useRef(new Animated.Value(greeting ? 1 : 0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const lastInitial = useRef(initial);

  // Idle breathing ring around the avatar
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(breathe, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  // Pop the avatar when the initial changes
  useEffect(() => {
    if (initial !== lastInitial.current) {
      lastInitial.current = initial;
      if (initial) haptics.light();
      avatarPop.setValue(0.82);
      Animated.spring(avatarPop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
    }
    Animated.timing(avatarFill, {
      toValue: initial ? 1 : 0,
      duration: 260,
      useNativeDriver: true,
    }).start();
  }, [initial]);

  // Underline grows with the length of the name
  useEffect(() => {
    const progress = Math.min(1, 0.18 + value.trim().length * 0.09);
    Animated.spring(underline, {
      toValue: value.length ? progress : focused ? 0.18 : 0.1,
      friction: 7,
      tension: 80,
      useNativeDriver: false,
    }).start();
  }, [value, focused]);

  useEffect(() => {
    Animated.timing(greetingAnim, {
      toValue: greeting ? 1 : 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [greeting]);

  const ringScale = breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const ringOpacity = breathe.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0.15] });

  return (
    <View style={styles.container}>
      <View style={styles.avatarStage}>
        <Animated.View
          style={[styles.avatarRing, { opacity: ringOpacity, transform: [{ scale: ringScale }] }]}
        />
        <Animated.View style={[styles.avatar, { transform: [{ scale: avatarPop }] }]}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: avatarFill }]}>
            <LinearGradient
              colors={avatarGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <Text style={[styles.avatarText, !initial && styles.avatarPlaceholder]}>
            {initial || '👋'}
          </Text>
        </Animated.View>
      </View>

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Colors.textTertiary}
        selectionColor={Colors.accentDark}
        style={styles.input}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
      />

      <View style={styles.underlineTrack}>
        <Animated.View
          style={[
            styles.underlineFill,
            {
              width: underline.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
            },
          ]}
        >
          <LinearGradient
            colors={Gradients.primary}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>

      <Animated.Text
        style={[
          styles.greeting,
          {
            opacity: greetingAnim,
            transform: [
              { translateY: greetingAnim.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
            ],
          },
        ]}
      >
        {greeting ?? ' '}
      </Animated.Text>
    </View>
  );
}

const AVATAR = 104;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingTop: Spacing.sm,
  },
  avatarStage: {
    width: AVATAR + 40,
    height: AVATAR + 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xl,
  },
  avatarRing: {
    position: 'absolute',
    width: AVATAR + 28,
    height: AVATAR + 28,
    borderRadius: (AVATAR + 28) / 2,
    borderWidth: 2,
    borderColor: Colors.accentLight,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 3,
    borderColor: Colors.white,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 8,
  },
  avatarText: {
    color: Colors.white,
    fontSize: 44,
    fontWeight: '800',
  },
  avatarPlaceholder: {
    fontSize: 38,
  },
  input: {
    width: '100%',
    textAlign: 'center',
    color: Colors.textPrimary,
    fontSize: Typography.size['4xl'],
    fontWeight: '800',
    letterSpacing: -0.8,
    paddingVertical: Spacing.sm,
    // The underline is the focus indicator; drop the browser's box outline on web
    outlineWidth: 0,
    outlineColor: 'transparent',
  },
  underlineTrack: {
    width: '80%',
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceBorder,
    overflow: 'hidden',
    alignItems: 'center',
  },
  underlineFill: {
    height: '100%',
    borderRadius: 2,
    overflow: 'hidden',
  },
  greeting: {
    marginTop: Spacing.lg,
    color: Colors.textSecondary,
    fontSize: Typography.size.base,
    fontWeight: '600',
    textAlign: 'center',
  },
});
