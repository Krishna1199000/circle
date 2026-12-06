import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import BubbleChoice, { BubbleOption } from '../../components/BubbleChoice';
import { Colors, Gradients, Typography, Spacing, Radii, Shadows } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const PREFERENCE_OPTIONS: BubbleOption[] = [
  { id: 'Women', label: 'Women', icon: '👩', gradient: Gradients.rose },
  { id: 'Men', label: 'Men', icon: '👨', gradient: Gradients.ocean },
  { id: 'Everyone', label: 'Everyone', icon: '🌍', gradient: Gradients.candy },
];

// People orbiting the user in the live preview
const PREVIEW_FACES = [
  { face: '👩🏽', group: 'Women' },
  { face: '👨🏻', group: 'Men' },
  { face: '👩🏻‍🦰', group: 'Women' },
  { face: '🧔🏾', group: 'Men' },
  { face: '👱‍♀️', group: 'Women' },
  { face: '👨🏽‍🦱', group: 'Men' },
  { face: '👩🏿', group: 'Women' },
  { face: '👱‍♂️', group: 'Men' },
];

const RING_RADIUS = 78;

export default function PreferencesQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [selected, setSelected] = useState<string[]>(data.interestedIn);

  const toggleOption = (id: string) => {
    if (id === 'Everyone') {
      setSelected(selected.includes('Everyone') ? [] : ['Everyone']);
      return;
    }
    const withoutEveryone = selected.filter((item) => item !== 'Everyone');
    setSelected(
      withoutEveryone.includes(id)
        ? withoutEveryone.filter((item) => item !== id)
        : [...withoutEveryone, id]
    );
  };

  const handleContinue = () => {
    updateData({ interestedIn: selected });
    router.push('/onboarding/connection');
  };

  const isVisible = (group: string) =>
    selected.includes('Everyone') || selected.includes(group);
  const visibleCount = PREVIEW_FACES.filter((p) => isVisible(p.group)).length;

  return (
    <QuestionLayout
      step={4}
      totalSteps={10}
      eyebrow="YOUR CIRCLE"
      title="Who are you open to meeting?"
      subtitle="Pick one or more. Watch your circle fill up below."
      reaction={visibleCount > 0 ? `${visibleCount * 3} people like this nearby right now` : undefined}
      onContinue={handleContinue}
      isContinueDisabled={selected.length === 0}
    >
      <BubbleChoice
        options={PREFERENCE_OPTIONS}
        selectedIds={selected}
        onToggle={toggleOption}
        columns={3}
      />

      <View style={styles.previewCard}>
        <View style={styles.previewStage}>
          <View style={[styles.ring, { width: RING_RADIUS * 2, height: RING_RADIUS * 2, borderRadius: RING_RADIUS }]} />
          <View style={[styles.ring, { width: RING_RADIUS, height: RING_RADIUS, borderRadius: RING_RADIUS / 2 }]} />
          <View style={styles.youDot}>
            <Text style={styles.youText}>YOU</Text>
          </View>
          {PREVIEW_FACES.map((p, i) => (
            <OrbitFace key={i} face={p.face} index={i} visible={isVisible(p.group)} />
          ))}
        </View>
        <Text style={styles.previewCaption}>
          {visibleCount > 0 ? 'Your circle, previewed' : 'Choose above to see who shows up'}
        </Text>
      </View>
    </QuestionLayout>
  );
}

function OrbitFace({ face, index, visible }: { face: string; index: number; visible: boolean }) {
  const anim = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const angle = (index / PREVIEW_FACES.length) * Math.PI * 2 - Math.PI / 2;
  const x = Math.cos(angle) * RING_RADIUS;
  const y = Math.sin(angle) * RING_RADIUS;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: visible ? 1 : 0,
      delay: visible ? index * 45 : 0,
      friction: 5,
      tension: 110,
      useNativeDriver: true,
    }).start();
  }, [visible]);

  return (
    <Animated.View
      style={[
        styles.face,
        {
          opacity: anim,
          transform: [
            // Faces fly out from the centre to their spot on the ring
            { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, x] }) },
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, y] }) },
            { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) },
          ],
        },
      ]}
    >
      <Text style={styles.faceText}>{face}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    marginTop: Spacing.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: Radii['2xl'],
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    paddingVertical: Spacing.lg,
    alignItems: 'center',
    ...Shadows.sm,
  },
  previewStage: {
    width: RING_RADIUS * 2 + 50,
    height: RING_RADIUS * 2 + 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: 'rgba(37, 99, 235, 0.14)',
    borderStyle: 'dashed',
  },
  youDot: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.accentDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: Colors.white,
    ...Shadows.glow,
  },
  youText: {
    color: Colors.white,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  face: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.sm,
  },
  faceText: {
    fontSize: 20,
  },
  previewCaption: {
    marginTop: Spacing.sm,
    color: Colors.textSecondary,
    fontSize: Typography.size.xs,
    fontWeight: '600',
  },
});
