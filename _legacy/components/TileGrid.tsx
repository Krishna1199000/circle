import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, TouchableWithoutFeedback } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, GradientStops, Typography, Spacing, Radii } from '../constants/theme';
import { haptics } from '../utils/haptics';

export interface TileOption {
  id: string;
  label: string;
  description?: string;
  icon: string;
  gradient?: GradientStops;
}

interface TileGridProps {
  options: TileOption[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}

function Tile({
  option,
  index,
  selected,
  onPress,
}: {
  option: TileOption;
  index: number;
  selected: boolean;
  onPress: () => void;
}) {
  const entrance = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const fill = useRef(new Animated.Value(selected ? 1 : 0)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  const check = useRef(new Animated.Value(selected ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(entrance, {
      toValue: 1,
      delay: 80 + index * 70,
      friction: 7,
      tension: 60,
      useNativeDriver: true,
    }).start();
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fill, { toValue: selected ? 1 : 0, duration: 260, useNativeDriver: true }),
      Animated.spring(check, { toValue: selected ? 1 : 0, friction: 4, tension: 160, useNativeDriver: true }),
    ]).start();
    if (selected) {
      wiggle.setValue(0);
      Animated.timing(wiggle, {
        toValue: 1,
        duration: 520,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    }
  }, [selected]);

  const handlePressIn = () => {
    haptics.light();
    Animated.spring(press, { toValue: 0.94, friction: 6, tension: 200, useNativeDriver: true }).start();
  };
  const handlePressOut = () => {
    Animated.spring(press, { toValue: 1, friction: 4, tension: 120, useNativeDriver: true }).start();
  };

  const iconRotate = wiggle.interpolate({
    inputRange: [0, 0.2, 0.4, 0.6, 0.8, 1],
    outputRange: ['0deg', '-14deg', '12deg', '-8deg', '4deg', '0deg'],
  });
  const iconScale = wiggle.interpolate({
    inputRange: [0, 0.3, 1],
    outputRange: [1, 1.3, 1],
  });

  return (
    <TouchableWithoutFeedback
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={option.label}
    >
      <Animated.View
        style={[
          styles.tileWrap,
          {
            opacity: entrance,
            transform: [
              { translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              { scale: press },
            ],
          },
        ]}
      >
        <View style={[styles.tile, selected && styles.tileSelected]}>
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: fill }]}>
            <LinearGradient
              colors={option.gradient ?? Gradients.primary}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>

          <Animated.Text style={[styles.icon, { transform: [{ rotate: iconRotate }, { scale: iconScale }] }]}>
            {option.icon}
          </Animated.Text>
          <Text style={[styles.label, selected && styles.textSelected]} numberOfLines={2}>
            {option.label}
          </Text>
          {option.description ? (
            <Text style={[styles.description, selected && styles.descriptionSelected]} numberOfLines={2}>
              {option.description}
            </Text>
          ) : null}

          <Animated.View
            style={[
              styles.check,
              { opacity: check, transform: [{ scale: check }] },
            ]}
          >
            <Text style={styles.checkText}>✓</Text>
          </Animated.View>
        </View>
      </Animated.View>
    </TouchableWithoutFeedback>
  );
}

/**
 * Two-column multi-select tiles. Picking one floods it with colour and wiggles its emoji.
 */
export default function TileGrid({ options, selectedIds, onToggle }: TileGridProps) {
  return (
    <View style={styles.grid}>
      {options.map((option, i) => (
        <Tile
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  tileWrap: {
    width: '48%',
    marginBottom: Spacing.md,
  },
  tile: {
    minHeight: 148,
    borderRadius: Radii['2xl'],
    padding: Spacing.base,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1.5,
    borderColor: Colors.surfaceBorder,
    overflow: 'hidden',
    shadowColor: '#1E3A8A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  tileSelected: {
    borderColor: 'transparent',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 7,
  },
  icon: {
    fontSize: 32,
    marginBottom: Spacing.sm,
    alignSelf: 'flex-start',
  },
  label: {
    color: Colors.textPrimary,
    fontSize: Typography.size.sm,
    fontWeight: '800',
    lineHeight: 18,
  },
  description: {
    color: Colors.textSecondary,
    fontSize: 11,
    lineHeight: 15,
    marginTop: 4,
  },
  textSelected: {
    color: Colors.white,
  },
  descriptionSelected: {
    color: 'rgba(255, 255, 255, 0.85)',
  },
  check: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.md,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: {
    color: Colors.accentDark,
    fontSize: 13,
    fontWeight: '900',
  },
});
