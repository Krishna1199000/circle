import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
  Platform,
  Easing,
  GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import CircleLogo from '../../components/CircleLogo';
import PrimaryButton from '../../components/PrimaryButton';
import SecondaryButton from '../../components/SecondaryButton';
import AnimatedPressable from '../../components/AnimatedPressable';
import AmbientBackground from '../../components/AmbientBackground';
import { haptics } from '../../utils/haptics';
import { Colors, Typography, Spacing, Radii, Shadows } from '../../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface InteractiveNode {
  id: string;
  name: string;
  interest: string;
  icon: string;
  distance: string;
  x: number;
  y: number;
}

const DISCOVERY_NODES: InteractiveNode[] = [
  { id: '1', name: 'Elena', interest: 'Specialty Coffee', icon: '☕', distance: '0.3 mi', x: -68, y: -45 },
  { id: '2', name: 'Marcus', interest: 'Urban Design', icon: '🎨', distance: '0.7 mi', x: 72, y: -30 },
  { id: '3', name: 'Sara', interest: 'Morning Runner', icon: '🏃', distance: '1.2 mi', x: -40, y: 55 },
  { id: '4', name: 'Leo', interest: 'Live Music', icon: '🎸', distance: '1.4 mi', x: 65, y: 60 },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  // Screen entrance animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(14)).current;

  // Selected interactive node
  const [activeNode, setActiveNode] = useState<InteractiveNode | null>(null);
  const [tapRipples, setTapRipples] = useState<{ id: number; x: number; y: number }[]>([]);
  const rippleCounter = useRef(0);

  // Pulse animations for radar rings
  const pulseScale = useRef(new Animated.Value(0.8)).current;
  const pulseOpacity = useRef(new Animated.Value(0.6)).current;

  // Interactive interaction count
  const [interactions, setInteractions] = useState(0);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }),
    ]).start();

    // Constant gentle radar pulse
    Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseScale, {
            toValue: 1.4,
            duration: 2600,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(pulseOpacity, {
            toValue: 0,
            duration: 2600,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseScale, {
            toValue: 0.8,
            duration: 0,
            useNativeDriver: true,
          }),
          Animated.timing(pulseOpacity, {
            toValue: 0.6,
            duration: 0,
            useNativeDriver: true,
          }),
        ]),
      ])
    ).start();
  }, []);

  const handleCanvasTouch = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    haptics.light();
    const newId = ++rippleCounter.current;
    setTapRipples((prev) => [...prev.slice(-3), { id: newId, x: locationX, y: locationY }]);
    setInteractions((prev) => prev + 1);

    setTimeout(() => {
      setTapRipples((prev) => prev.filter((r) => r.id !== newId));
    }, 1200);
  };

  const handleNodePress = (node: InteractiveNode) => {
    setActiveNode(node);
    setInteractions((prev) => prev + 1);
  };

  const handleEnterExperience = () => {
    // Moves to First Name step
    router.push('/onboarding/first-name');
  };

  return (
    <Animated.View
      style={[
        styles.container,
        {
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        },
      ]}
    >
      <AmbientBackground />

      {/* Top Bar with Brand Emblem & Sign In */}
      <View style={[styles.topBar, { paddingTop: insets.top + Spacing.sm }]}>
        <CircleLogo size={42} symbolOnly />
        <TouchableOpacity
          onPress={() => router.push('/auth/signin')}
          style={styles.signInLink}
          activeOpacity={0.7}
          accessibilityLabel="Sign in to existing account"
        >
          <Text style={styles.signInLinkText}>Sign In</Text>
        </TouchableOpacity>
      </View>

      {/* Main Narrative Area */}
      <View style={styles.headerSection}>
        <Text style={styles.heading}>Let's find your circle.</Text>
        <Text style={styles.subheading}>
          Tap around you to feel who's nearby.
        </Text>
      </View>

      {/* Tiny Interactive Moments: Tactile Proximity Canvas */}
      <View
        style={styles.canvasContainer}
        onStartShouldSetResponder={() => true}
        onResponderRelease={handleCanvasTouch}
      >
        {/* Subtle Background Concentric Rings */}
        <View style={[styles.canvasRing, { width: 100, height: 100, borderRadius: 50 }]} />
        <View style={[styles.canvasRing, { width: 180, height: 180, borderRadius: 90 }]} />
        <View style={[styles.canvasRing, { width: 260, height: 260, borderRadius: 130 }]} />

        {/* Ambient Animated Radar Pulse */}
        <Animated.View
          style={[
            styles.animatedPulseRing,
            {
              transform: [{ scale: pulseScale }],
              opacity: pulseOpacity,
            },
          ]}
        />

        {/* User Tap Ripples */}
        {tapRipples.map((ripple) => (
          <View
            key={ripple.id}
            style={[
              styles.touchRipple,
              { left: ripple.x - 25, top: ripple.y - 25 },
            ]}
          />
        ))}

        {/* Center Anchor: "YOU" */}
        <View style={styles.centerYou}>
          <View style={styles.youPulseAura} />
          <View style={styles.youCore} />
          <Text style={styles.youLabel}>YOU</Text>
        </View>

        {/* Interactive Floating Nearby People Nodes */}
        {DISCOVERY_NODES.map((node) => {
          const isSelected = activeNode?.id === node.id;
          return (
            <AnimatedPressable
              key={node.id}
              onPress={() => handleNodePress(node)}
              style={[
                styles.nodeWrapper,
                {
                  transform: [
                    { translateX: node.x },
                    { translateY: node.y },
                  ],
                },
              ]}
              accessibilityLabel={`${node.name}, ${node.interest}, ${node.distance}`}
            >
              <View style={[styles.nodeCircle, isSelected && styles.nodeCircleActive]}>
                <Text style={styles.nodeIcon}>{node.icon}</Text>
              </View>
              <View style={[styles.nodeBadge, isSelected && styles.nodeBadgeActive]}>
                <Text style={[styles.nodeDistance, isSelected && styles.nodeDistanceActive]}>
                  {node.distance}
                </Text>
              </View>
            </AnimatedPressable>
          );
        })}

        {/* Interactive Micro Moment Callout Card */}
        {activeNode ? (
          <View style={styles.momentCallout}>
            <View style={styles.momentCalloutHeader}>
              <Text style={styles.momentIcon}>{activeNode.icon}</Text>
              <View style={styles.momentTextCol}>
                <Text style={styles.momentTitle}>
                  {activeNode.name} · <Text style={styles.momentDist}>{activeNode.distance} away</Text>
                </Text>
                <Text style={styles.momentSubtitle}>Loves {activeNode.interest}</Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.hintPill}>
            <Text style={styles.hintPillDot}>✨</Text>
            <Text style={styles.hintPillText}>
              {interactions > 0 ? `${interactions} connection moments explored` : 'Tap on people around you'}
            </Text>
          </View>
        )}
      </View>

      {/* Bottom Transition Card: "Ready?" -> Enter the experience */}
      <View style={[styles.bottomCard, { paddingBottom: insets.bottom + Spacing.lg }]}>
        <View style={styles.readyRow}>
          <View>
            <Text style={styles.readyTitle}>Ready?</Text>
            <Text style={styles.readySubtitle}>
              Introduce yourself to step into your circle.
            </Text>
          </View>
        </View>

        <PrimaryButton
          title="Enter the experience"
          onPress={handleEnterExperience}
          accessibilityLabel="Enter the experience"
        />

        <SecondaryButton
          title="I already have an account"
          onPress={() => router.push('/auth/signin')}
          accessibilityLabel="Sign in to existing account"
          style={styles.existingAccountBtn}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xs,
  },
  signInLink: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: Radii.full,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  signInLinkText: {
    color: '#2563EB',
    fontSize: Typography.size.xs,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  headerSection: {
    paddingHorizontal: Spacing['2xl'],
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  heading: {
    fontSize: Typography.size['3xl'],
    fontWeight: '800',
    color: '#1E293B',
    textAlign: 'center',
    letterSpacing: -0.6,
    lineHeight: 38,
  },
  subheading: {
    fontSize: Typography.size.sm,
    color: '#64748B',
    textAlign: 'center',
    marginTop: Spacing.xs,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  // Tactile canvas
  canvasContainer: {
    height: 270,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginVertical: Spacing.xs,
  },
  canvasRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(37, 99, 235, 0.12)',
    backgroundColor: 'rgba(37, 99, 235, 0.015)',
  },
  animatedPulseRing: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    borderWidth: 2,
    borderColor: 'rgba(37, 99, 235, 0.35)',
    backgroundColor: 'rgba(37, 99, 235, 0.04)',
  },
  touchRipple: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(37, 99, 235, 0.25)',
    borderWidth: 1.5,
    borderColor: '#2563EB',
  },
  centerYou: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'absolute',
    zIndex: 10,
  },
  youPulseAura: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(37, 99, 235, 0.2)',
  },
  youCore: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#2563EB',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    ...Platform.select({
      ios: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 3,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  youLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#2563EB',
    marginTop: 22,
    letterSpacing: 0.8,
  },
  // Floating nodes
  nodeWrapper: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  nodeCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  nodeCircleActive: {
    borderColor: '#2563EB',
    backgroundColor: '#EFF6FF',
    transform: [{ scale: 1.12 }],
  },
  nodeIcon: {
    fontSize: 20,
  },
  nodeBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: Radii.full,
    marginTop: 3,
  },
  nodeBadgeActive: {
    backgroundColor: '#2563EB',
  },
  nodeDistance: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
  },
  nodeDistanceActive: {
    color: '#FFFFFF',
  },
  momentCallout: {
    position: 'absolute',
    bottom: 2,
    backgroundColor: '#FFFFFF',
    borderRadius: Radii.xl,
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
    borderWidth: 1.5,
    borderColor: '#2563EB',
    ...Shadows.sm,
    maxWidth: 280,
  },
  momentCalloutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  momentIcon: {
    fontSize: 20,
    marginRight: Spacing.sm,
  },
  momentTextCol: {
    flex: 1,
  },
  momentTitle: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: '#1E293B',
  },
  momentDist: {
    color: '#2563EB',
    fontWeight: '600',
  },
  momentSubtitle: {
    fontSize: 11,
    color: '#64748B',
  },
  hintPill: {
    position: 'absolute',
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: Radii.full,
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  hintPillDot: {
    fontSize: 11,
    marginRight: 5,
  },
  hintPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  // Bottom action card
  bottomCard: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    gap: Spacing.xs,
  },
  readyRow: {
    marginBottom: Spacing.sm,
    alignItems: 'center',
  },
  readyTitle: {
    fontSize: Typography.size.xl,
    fontWeight: '700',
    color: '#1E293B',
    textAlign: 'center',
  },
  readySubtitle: {
    fontSize: Typography.size.xs,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 2,
  },
  existingAccountBtn: {
    marginTop: Spacing.xs,
  },
});
