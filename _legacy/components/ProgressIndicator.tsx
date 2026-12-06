import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { Colors, Typography } from '../constants/theme';

interface ProgressIndicatorProps {
  currentStep: number;
  totalSteps?: number;
}

const DOT = 6;
const ACTIVE_WIDTH = 20;

function StepDot({ index, currentStep }: { index: number; currentStep: number }) {
  const isActive = index === currentStep;
  const isPrevious = index === currentStep - 1;
  const isDone = index < currentStep;

  // The active dot stretches into a pill; the previous one shrinks back as it "hands off"
  const width = useRef(new Animated.Value(isPrevious ? ACTIVE_WIDTH : DOT)).current;

  useEffect(() => {
    Animated.timing(width, {
      toValue: isActive ? ACTIVE_WIDTH : DOT,
      duration: 420,
      delay: isActive ? 120 : 0,
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: false,
    }).start();
  }, [isActive]);

  return (
    <Animated.View
      style={[
        styles.dot,
        { width },
        isDone && styles.dotDone,
        isActive && styles.dotActive,
      ]}
    />
  );
}

/**
 * Circle-themed step progress: a row of dots where the current step stretches into a pill.
 */
export default function ProgressIndicator({
  currentStep,
  totalSteps = 8,
}: ProgressIndicatorProps) {
  const formattedCurrent = currentStep < 10 ? `0${currentStep}` : `${currentStep}`;
  const formattedTotal = totalSteps < 10 ? `0${totalSteps}` : `${totalSteps}`;

  return (
    <View style={styles.container} accessibilityLabel={`Step ${currentStep} of ${totalSteps}`}>
      <Text style={styles.counterText}>
        {formattedCurrent} <Text style={styles.totalText}>/ {formattedTotal}</Text>
      </Text>
      <View style={styles.track}>
        {Array.from({ length: totalSteps }, (_, i) => (
          <StepDot key={i} index={i + 1} currentStep={currentStep} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-end',
  },
  counterText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.accentDark,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  totalText: {
    color: Colors.textTertiary,
    fontWeight: '500',
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dot: {
    height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: Colors.surfaceBorder,
  },
  dotDone: {
    backgroundColor: Colors.accentSoft,
  },
  dotActive: {
    backgroundColor: Colors.accentDark,
  },
});
