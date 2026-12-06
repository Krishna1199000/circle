import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, TouchableWithoutFeedback } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, GradientStops, Typography, Spacing, Radii } from '../constants/theme';
import { haptics } from '../utils/haptics';

export interface ChipOption {
  id: string;
  label: string;
  icon: string;
  color?: string;
}

interface FloatingChipsProps {
  options: ChipOption[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}

// Varying sizes make the group read as a cloud rather than a list
const SIZE_PATTERN: ('lg' | 'md' | 'sm')[] = ['lg', 'md', 'sm', 'md', 'lg', 'sm', 'md'];
const SPARKS = 8;

function Chip({
  option,
  index,
  selected,
  onPress,
}: {
  option: ChipOption;
  index: number;
  selected: boolean;
  onPress: () => void;
}) {
  const size = SIZE_PATTERN[index % SIZE_PATTERN.length];
  const entrance = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const fill = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const isMounted = useRef(false);

  useEffect(() => {
    Animated.spring(entrance, {
      toValue: 1,
      delay: 60 + index * 40,
      friction: 6,
      tension: 80,
      useNativeDriver: true,
    }).start();

    const duration = 1700 + (index % 5) * 260;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    // Offset the start so neighbours are out of phase
    const t = setTimeout(() => loop.start(), (index % 4) * 350);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, []);

  useEffect(() => {
    Animated.timing(fill, { toValue: selected ? 1 : 0, duration: 220, useNativeDriver: true }).start();
    if (!isMounted.current) {
      isMounted.current = true;
      return;
    }
    pop.setValue(selected ? 0.8 : 0.92);
    Animated.spring(pop, { toValue: 1, friction: 3.5, tension: 180, useNativeDriver: true }).start();
    if (selected) {
      burst.setValue(0);
      Animated.timing(burst, {
        toValue: 1,
        duration: 560,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    }
  }, [selected]);

  const gradient: GradientStops = option.color
    ? [option.color, shade(option.color)]
    : Gradients.primary;

  return (
    <TouchableWithoutFeedback
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={option.label}
    >
      <Animated.View
        style={[
          styles.chipWrap,
          {
            opacity: entrance,
            transform: [
              { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-3, 3] }) },
              { scale: Animated.multiply(entrance, pop) },
            ],
          },
        ]}
      >
        {/* Spark burst */}
        <View style={styles.sparkLayer} pointerEvents="none">
          {Array.from({ length: SPARKS }, (_, i) => {
            const angle = (i / SPARKS) * Math.PI * 2;
            return (
              <Animated.View
                key={i}
                style={[
                  styles.spark,
                  {
                    backgroundColor: option.color ?? Colors.accent,
                    opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
                    transform: [
                      { translateX: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * 44] }) },
                      { translateY: burst.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * 30] }) },
                      { scale: burst.interpolate({ inputRange: [0, 1], outputRange: [1, 0.3] }) },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>

        <View style={[styles.chip, styles[size], selected && styles.chipSelected]}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: fill }]}>
            <LinearGradient
              colors={gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <Text style={[styles.icon, size === 'lg' && styles.iconLg]}>{option.icon}</Text>
          <Text style={[styles.text, size === 'lg' && styles.textLg, selected && styles.textSelected]}>
            {option.label}
          </Text>
        </View>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

/** Darken a hex colour for the second gradient stop */
function shade(hex: string, amount = 0.2) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.round(((n >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((n >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((n & 255) * (1 - amount)));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/**
 * A softly floating cloud of pill-shaped choices with a spark burst on select.
 */
export default function FloatingChips({ options, selectedIds, onToggle }: FloatingChipsProps) {
  return (
    <View style={styles.cloud}>
      {options.map((option, i) => (
        <Chip
          key={option.id}
          option={option}
          index={i}
          selected={selectedIds.includes(option.id)}
          onPress={() => onToggle(option.id)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cloud: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
  },
  chipWrap: {
    margin: 5,
  },
  sparkLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radii.full,
    borderWidth: 1.5,
    borderColor: Colors.surfaceBorder,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    overflow: 'hidden',
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  chipSelected: {
    borderColor: 'transparent',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 5,
  },
  lg: {
    paddingVertical: 14,
    paddingHorizontal: Spacing.lg,
  },
  md: {
    paddingVertical: 11,
    paddingHorizontal: Spacing.base,
  },
  sm: {
    paddingVertical: 8,
    paddingHorizontal: Spacing.md,
  },
  icon: {
    fontSize: 16,
    marginRight: 6,
  },
  iconLg: {
    fontSize: 20,
  },
  text: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  textLg: {
    fontSize: Typography.size.base,
  },
  textSelected: {
    color: Colors.white,
  },
});
