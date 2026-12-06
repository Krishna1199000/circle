import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
  Easing,
} from 'react-native';
import { Colors, Typography, Spacing } from '../constants/theme';
import LocationPulse from './LocationPulse';
import CircleRadius from './CircleRadius';
import NearbyPersonDot, { NearbyPersonData } from './NearbyPersonDot';
import ConnectionLine from './ConnectionLine';
import CircleLogo from './CircleLogo';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * Mock coordinates for nearby people around the user.
 * Positioned around the location radius (~105px) so they remain
 * prominently visible and float beautifully around the center logo.
 */
export const DEFAULT_NEARBY_PEOPLE: NearbyPersonData[] = [
  { id: 'p1', targetX: 75, targetY: -75, startOffsetX: 24, startOffsetY: -16 },
  { id: 'p2', targetX: -75, targetY: -75, startOffsetX: -22, startOffsetY: -20 },
  { id: 'p3', targetX: 104, targetY: 24, startOffsetX: 26, startOffsetY: 12 },
  { id: 'p4', targetX: -86, targetY: 62, startOffsetX: -24, startOffsetY: 22 },
  { id: 'p5', targetX: 42, targetY: 96, startOffsetX: 18, startOffsetY: 26 },
];

interface CircleSplashProps {
  onAnimationComplete?: () => void;
  nearbyPeople?: NearbyPersonData[];
}

/**
 * Circle One Master Splash Motion
 *
 * Sequence:
 * 1. Center Point ("YOU") appears (0–280ms)
 * 2. Location Ring / Radius expands (260–800ms)
 * 3. Nearby People appear sequentially (700–1050ms)
 * 4. Subtle connection lines form (1050–1380ms)
 * 5. Circle One logo reveals in center (1380–1780ms)
 * 6. Brand tagline reveals (1640–1940ms)
 * 7. Pulse & smooth transition to auth (1880–2350ms)
 */
export default function CircleSplash({
  onAnimationComplete,
  nearbyPeople = DEFAULT_NEARBY_PEOPLE,
}: CircleSplashProps) {
  // 1. Center Point ("YOU")
  const centerDotOpacity = useRef(new Animated.Value(0)).current;
  const centerDotScale = useRef(new Animated.Value(0.5)).current;
  const centerPulseScale = useRef(new Animated.Value(1)).current;
  const centerPulseOpacity = useRef(new Animated.Value(0)).current;

  // 2. Location Ring / Radius
  const radiusScale = useRef(new Animated.Value(0.12)).current;
  const radiusOpacity = useRef(new Animated.Value(0)).current;

  // 3. Nearby People (5 dots)
  const dotProgressList = useRef(
    nearbyPeople.map(() => new Animated.Value(0))
  ).current;

  // 4. Connection Lines
  const lineProgressList = useRef(
    nearbyPeople.map(() => new Animated.Value(0))
  ).current;
  const linesMasterOpacity = useRef(new Animated.Value(1)).current;

  // 5. Circle One Logo
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.94)).current;
  const logoTranslateY = useRef(new Animated.Value(8)).current;

  // 6. Brand Tagline
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(6)).current;

  // 7. Transition Out
  const screenScale = useRef(new Animated.Value(1)).current;
  const screenOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // --------------------------------------------------
    // STEP 1: Center Point ("YOU") (0–280ms)
    // --------------------------------------------------
    const step1Center = Animated.parallel([
      Animated.timing(centerDotOpacity, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(centerDotScale, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    // --------------------------------------------------
    // STEP 2: Location Radius Expands (260–800ms)
    // --------------------------------------------------
    const step2Radius = Animated.parallel([
      Animated.timing(radiusScale, {
        toValue: 1,
        duration: 540,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(radiusOpacity, {
        toValue: 0.65,
        duration: 480,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]);

    // --------------------------------------------------
    // STEP 3: Nearby People Appear (staggered 80ms)
    // --------------------------------------------------
    const step3Dots = Animated.stagger(
      80,
      dotProgressList.map((dotAnim) =>
        Animated.timing(dotAnim, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        })
      )
    );

    // --------------------------------------------------
    // STEP 4: Connections Form
    // --------------------------------------------------
    const step4Lines = Animated.stagger(
      60,
      lineProgressList.map((lineAnim) =>
        Animated.timing(lineAnim, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        })
      )
    );

    // --------------------------------------------------
    // STEP 5: Circle One Logo Appears (subtle settle)
    // --------------------------------------------------
    const step5Logo = Animated.parallel([
      Animated.timing(logoOpacity, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoScale, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(logoTranslateY, {
        toValue: 0,
        duration: 400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(linesMasterOpacity, {
        toValue: 0.5,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(radiusOpacity, {
        toValue: 0.35,
        duration: 400,
        useNativeDriver: true,
      }),
    ]);

    // --------------------------------------------------
    // STEP 6: Brand Message ("Your circle starts nearby.")
    // --------------------------------------------------
    const step6Text = Animated.parallel([
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(textTranslateY, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    // --------------------------------------------------
    // STEP 7: Subtle Center Location Pulse
    // --------------------------------------------------
    const step7CenterPulse = Animated.sequence([
      Animated.parallel([
        Animated.timing(centerPulseScale, {
          toValue: 2.2,
          duration: 450,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(centerPulseOpacity, {
            toValue: 0.45,
            duration: 100,
            useNativeDriver: true,
          }),
          Animated.timing(centerPulseOpacity, {
            toValue: 0,
            duration: 350,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);

    // --------------------------------------------------
    // STEP 8: Transition to Authentication Screen
    // --------------------------------------------------
    const step8Transition = Animated.parallel([
      Animated.timing(screenScale, {
        toValue: 1.03,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(screenOpacity, {
        toValue: 0,
        duration: 300,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    ]);

    // Orchestration Timeline:
    step1Center.start();

    const t1 = setTimeout(() => step2Radius.start(), 260);
    const t2 = setTimeout(() => step3Dots.start(), 700);
    const t3 = setTimeout(() => step4Lines.start(), 1050);
    const t4 = setTimeout(() => step5Logo.start(), 1380);
    const t5 = setTimeout(() => step6Text.start(), 1640);
    const t6 = setTimeout(() => step7CenterPulse.start(), 1880);

    const t7 = setTimeout(() => {
      step8Transition.start(() => {
        onAnimationComplete?.();
      });
    }, 2250);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(t5);
      clearTimeout(t6);
      clearTimeout(t7);
    };
  }, []);

  return (
    <Animated.View
      style={[
        styles.screen,
        {
          opacity: screenOpacity,
          transform: [{ scale: screenScale }],
        },
      ]}
    >
      {/* Motion Stage Area */}
      <View style={styles.stage}>
        {/* Exact Center Anchor Point (0, 0) */}
        <View style={styles.centerAnchor}>
          {/* Step 2: Location Ring / Radius */}
          <CircleRadius
            scale={radiusScale}
            opacity={radiusOpacity}
            radius={105}
          />

          {/* Step 4: Visible Connection Lines */}
          {nearbyPeople.map((person, index) => (
            <ConnectionLine
              key={`line-${person.id}`}
              targetX={person.targetX}
              targetY={person.targetY}
              progress={lineProgressList[index]}
              masterOpacity={linesMasterOpacity}
            />
          ))}

          {/* Step 1: Center Point ("YOU") */}
          <LocationPulse
            opacity={centerDotOpacity}
            scale={centerDotScale}
            pulseScale={centerPulseScale}
            pulseOpacity={centerPulseOpacity}
            size={12}
          />

          {/* Step 3: Nearby People Dots (High Visibility) */}
          {nearbyPeople.map((person, index) => (
            <NearbyPersonDot
              key={`dot-${person.id}`}
              person={person}
              progress={dotProgressList[index]}
              size={10}
            />
          ))}

          {/* Step 5: Circle One Logo Reveal (Symbol without redundant external text) */}
          <Animated.View
            style={[
              styles.logoWrapper,
              {
                opacity: logoOpacity,
                transform: [
                  { translateY: logoTranslateY },
                  { scale: logoScale },
                ],
              },
            ]}
          >
            <CircleLogo size={120} symbolOnly={true} />
          </Animated.View>
        </View>
      </View>

      {/* Step 6: Location Tagline (no redundant "Circle" text) */}
      <Animated.View
        style={[
          styles.textContainer,
          {
            opacity: textOpacity,
            transform: [{ translateY: textTranslateY }],
          },
        ]}
      >
        <Text style={styles.tagline}>Your circle starts nearby.</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background, // clean white
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: {
    width: Math.min(SCREEN_WIDTH * 0.88, 340),
    height: Math.min(SCREEN_WIDTH * 0.88, 340),
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerAnchor: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrapper: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  textContainer: {
    marginTop: Spacing['3xl'],
    alignItems: 'center',
  },
  tagline: {
    color: '#334155', // dark blue-gray typography
    fontSize: Typography.size.base,
    fontWeight: '500',
    letterSpacing: 0.6,
  },
});
