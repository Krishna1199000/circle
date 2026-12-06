import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Dimensions,
  TouchableWithoutFeedback,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, GradientStops, Typography, Spacing } from '../constants/theme';
import { haptics } from '../utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export interface BubbleOption {
  id: string;
  label: string;
  icon: string;
  gradient?: GradientStops;
}

interface BubbleChoiceProps {
  options: BubbleOption[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  columns?: number;
}

const GAP = Spacing.base;

function Bubble({
  option,
  index,
  size,
  selected,
  dimmed,
  onPress,
}: {
  option: BubbleOption;
  index: number;
  size: number;
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
}) {
  const float = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const fill = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(entrance, {
      toValue: 1,
      delay: 120 + index * 90,
      friction: 6,
      tension: 70,
      useNativeDriver: true,
    }).start();

    // Each bubble bobs on its own phase so the group feels alive
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1900 + index * 230, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1900 + index * 230, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fill, { toValue: selected ? 1 : 0, duration: 240, useNativeDriver: true }),
      Animated.spring(scale, {
        toValue: selected ? 1.06 : dimmed ? 0.9 : 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, [selected, dimmed]);

  const handlePress = () => {
    haptics.medium();
    scale.setValue(0.86);
    onPress();
  };

  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [-4, 4] });

  return (
    <TouchableWithoutFeedback
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={option.label}
    >
      <Animated.View
        style={{
          opacity: entrance.interpolate({ inputRange: [0, 1], outputRange: [0, dimmed ? 0.65 : 1] }),
          transform: [
            { translateY },
            { scale: Animated.multiply(scale, entrance) },
          ],
        }}
      >
        <View
          style={[
            styles.bubble,
            { width: size, height: size, borderRadius: size / 2 },
            selected && styles.bubbleSelected,
          ]}
        >
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: fill }]}>
            <LinearGradient
              colors={option.gradient ?? Gradients.primary}
              start={{ x: 0.1, y: 0 }}
              end={{ x: 0.9, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            {/* Glossy highlight */}
            <View style={[styles.gloss, { width: size * 0.5, height: size * 0.16, borderRadius: size }]} />
          </Animated.View>

          <Text style={[styles.icon, { fontSize: Math.round(size * 0.28) }]}>{option.icon}</Text>
          <Text
            style={[styles.label, selected && styles.labelSelected, size < 110 && styles.labelSmall]}
            numberOfLines={2}
          >
            {option.label}
          </Text>
        </View>

        {selected ? (
          <View style={styles.check}>
            <Text style={styles.checkText}>✓</Text>
          </View>
        ) : null}
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

/**
 * Big floating circles instead of list rows. Selected bubbles fill with gradient and
 * grow; in single-select, the others recede so the choice feels decisive.
 */
export default function BubbleChoice({
  options,
  selectedIds,
  onToggle,
  columns = 2,
}: BubbleChoiceProps) {
  const available = SCREEN_WIDTH - Spacing.xl * 2 - GAP * (columns - 1);
  const size = Math.min(150, Math.floor(available / columns));
  const singleSelectMode = selectedIds.length === 1;

  return (
    <View style={[styles.grid, { gap: GAP }]}>
      {options.map((option, i) => {
        const selected = selectedIds.includes(option.id);
        return (
          <Bubble
            key={option.id}
            option={option}
            index={i}
            size={size}
            selected={selected}
            dimmed={singleSelectMode && !selected && columns === 2}
            onPress={() => onToggle(option.id)}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
  },
  bubble: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1.5,
    borderColor: Colors.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: Spacing.sm,
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  bubbleSelected: {
    borderColor: 'rgba(255,255,255,0.8)',
    shadowOpacity: 0.3,
    shadowRadius: 18,
    elevation: 8,
  },
  gloss: {
    position: 'absolute',
    top: '6%',
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  icon: {
    marginBottom: 4,
  },
  label: {
    color: Colors.textPrimary,
    fontSize: Typography.size.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
  labelSmall: {
    fontSize: Typography.size.xs,
  },
  labelSelected: {
    color: Colors.white,
  },
  check: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  checkText: {
    color: Colors.accentDark,
    fontSize: 14,
    fontWeight: '900',
  },
});
