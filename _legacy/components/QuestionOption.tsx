import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import AnimatedPressable from './AnimatedPressable';
import { Colors, Typography, Spacing, Radii, Shadows } from '../constants/theme';

interface QuestionOptionProps {
  label: string;
  description?: string;
  icon?: string;
  selected: boolean;
  onSelect: () => void;
  variant?: 'card' | 'chip';
}

/**
 * QuestionOption displays an interactive answer choice.
 * Smooth spring animation on press, clear selected state without boring radio buttons.
 */
export default function QuestionOption({
  label,
  description,
  icon,
  selected,
  onSelect,
  variant = 'card',
}: QuestionOptionProps) {
  if (variant === 'chip') {
    return (
      <AnimatedPressable
        onPress={onSelect}
        style={[styles.chip, selected && styles.chipSelected]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
      >
        {icon ? <Text style={styles.chipIcon}>{icon}</Text> : null}
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
          {label}
        </Text>
      </AnimatedPressable>
    );
  }

  return (
    <AnimatedPressable
      onPress={onSelect}
      style={[styles.card, selected && styles.cardSelected]}
      accessibilityRole="button"
      accessibilityState={{ selected }}
    >
      <View style={styles.cardContent}>
        {icon ? <Text style={styles.cardIcon}>{icon}</Text> : null}
        <View style={styles.textWrap}>
          <Text style={[styles.cardLabel, selected && styles.cardLabelSelected]}>
            {label}
          </Text>
          {description ? (
            <Text style={styles.cardDescription}>{description}</Text>
          ) : null}
        </View>
      </View>

      {/* Modern indicator circle */}
      <View style={[styles.indicator, selected && styles.indicatorSelected]}>
        {selected ? <View style={styles.indicatorDot} /> : null}
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: Radii.xl,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
  },
  cardSelected: {
    borderColor: '#2563EB',
    backgroundColor: 'rgba(37, 99, 235, 0.05)',
    ...Shadows.sm,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: Spacing.md,
  },
  cardIcon: {
    fontSize: 22,
    marginRight: Spacing.md,
  },
  textWrap: {
    flex: 1,
  },
  cardLabel: {
    fontSize: Typography.size.base,
    fontWeight: '600',
    color: '#1E293B',
    lineHeight: 22,
  },
  cardLabelSelected: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
  cardDescription: {
    fontSize: Typography.size.xs,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  indicator: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicatorSelected: {
    borderColor: '#2563EB',
    backgroundColor: '#2563EB',
  },
  indicatorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  // Chip variant for multi-select (e.g. interests)
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: Radii.full,
    paddingVertical: 12,
    paddingHorizontal: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  chipSelected: {
    borderColor: '#2563EB',
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  chipIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  chipText: {
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: '#475569',
  },
  chipTextSelected: {
    color: '#1D4ED8',
    fontWeight: '700',
  },
});
