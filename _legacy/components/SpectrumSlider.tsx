import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  PanResponder,
  LayoutChangeEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients, GradientStops, Typography, Spacing, Radii } from '../constants/theme';
import { haptics } from '../utils/haptics';

export interface SpectrumStop {
  id: string;
  label: string;
  description: string;
  icon: string;
  gradient: GradientStops;
}

interface SpectrumSliderProps {
  stops: SpectrumStop[];
  selectedId: string;
  onChange: (id: string) => void;
  startLabel: string;
  endLabel: string;
}

const KNOB = 36;

/**
 * Drag a knob along a spectrum. The mood card above morphs as it crosses each stop.
 */
export default function SpectrumSlider({
  stops,
  selectedId,
  onChange,
  startLabel,
  endLabel,
}: SpectrumSliderProps) {
  const selectedIndex = Math.max(0, stops.findIndex((s) => s.id === selectedId));
  const [trackWidth, setTrackWidth] = useState(0);
  const stepWidth = stops.length > 1 ? trackWidth / (stops.length - 1) : 0;

  const knobX = useRef(new Animated.Value(0)).current;
  const knobScale = useRef(new Animated.Value(1)).current;
  const moodAnim = useRef(new Animated.Value(1)).current;
  const indexRef = useRef(selectedIndex);
  const grantX = useRef(0);

  // Position the knob once the track is measured
  useEffect(() => {
    if (trackWidth > 0) knobX.setValue(indexRef.current * stepWidth);
  }, [trackWidth]);

  // Morph the mood card whenever the stop changes
  useEffect(() => {
    moodAnim.setValue(0);
    Animated.spring(moodAnim, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, [selectedIndex]);

  const updateIndexFor = (x: number) => {
    if (stepWidth <= 0) return;
    const idx = Math.max(0, Math.min(stops.length - 1, Math.round(x / stepWidth)));
    if (idx !== indexRef.current) {
      indexRef.current = idx;
      haptics.tick();
      onChange(stops[idx].id);
    }
  };

  const settle = () => {
    Animated.parallel([
      Animated.spring(knobX, {
        toValue: indexRef.current * stepWidth,
        friction: 6,
        tension: 120,
        useNativeDriver: false,
      }),
      Animated.spring(knobScale, { toValue: 1, friction: 5, useNativeDriver: false }),
    ]).start();
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const x = Math.max(0, Math.min(trackWidth, e.nativeEvent.locationX - KNOB / 2));
          grantX.current = x;
          knobX.setValue(x);
          updateIndexFor(x);
          Animated.spring(knobScale, { toValue: 1.2, friction: 5, useNativeDriver: false }).start();
        },
        onPanResponderMove: (_, g) => {
          const x = Math.max(0, Math.min(trackWidth, grantX.current + g.dx));
          knobX.setValue(x);
          updateIndexFor(x);
        },
        onPanResponderRelease: settle,
        onPanResponderTerminate: settle,
      }),
    [trackWidth, stops]
  );

  const current = stops[selectedIndex];

  return (
    <View>
      {/* Mood card */}
      <Animated.View
        style={[
          styles.moodCard,
          {
            transform: [
              { scale: moodAnim.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={current.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.moodGradient}
        >
          <View style={styles.moodDeco} />
          <Animated.Text
            style={[
              styles.moodIcon,
              {
                transform: [
                  { scale: moodAnim.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.4, 1.25, 1] }) },
                  { rotate: moodAnim.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '0deg'] }) },
                ],
              },
            ]}
          >
            {current.icon}
          </Animated.Text>
          <Animated.View style={{ opacity: moodAnim }}>
            <Text style={styles.moodLabel}>{current.label}</Text>
            <Text style={styles.moodDescription}>{current.description}</Text>
          </Animated.View>
        </LinearGradient>
      </Animated.View>

      {/* Slider */}
      <View
        style={styles.sliderArea}
        onLayout={(e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width - KNOB)}
        {...panResponder.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel={`${current.label}. Swipe up or down to adjust.`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const delta = e.nativeEvent.actionName === 'increment' ? 1 : -1;
          const idx = Math.max(0, Math.min(stops.length - 1, selectedIndex + delta));
          indexRef.current = idx;
          onChange(stops[idx].id);
          settle();
        }}
      >
        <View pointerEvents="none" style={styles.trackBg} />
        <Animated.View pointerEvents="none" style={[styles.trackFill, { width: knobX }]}>
          <LinearGradient
            colors={Gradients.primary}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        {trackWidth > 0 &&
          stops.map((stop, i) => (
            <View
              key={stop.id}
              pointerEvents="none"
              style={[
                styles.stopDot,
                { left: KNOB / 2 + i * stepWidth - 5 },
                i <= selectedIndex && styles.stopDotActive,
              ]}
            />
          ))}

        <Animated.View
          pointerEvents="none"
          style={[
            styles.knob,
            { transform: [{ translateX: knobX }, { scale: knobScale }] },
          ]}
        >
          <Text style={styles.knobIcon}>{current.icon}</Text>
        </Animated.View>
      </View>

      <View style={styles.endLabels}>
        <Text style={styles.endLabel}>{startLabel}</Text>
        <Text style={styles.endLabel}>{endLabel}</Text>
      </View>
    </View>
  );
}

const TRACK_HEIGHT = 8;

const styles = StyleSheet.create({
  moodCard: {
    borderRadius: Radii['2xl'],
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
    marginBottom: Spacing['2xl'],
  },
  moodGradient: {
    borderRadius: Radii['2xl'],
    padding: Spacing.xl,
    minHeight: 220,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  moodDeco: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    right: -60,
    top: -60,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  moodIcon: {
    fontSize: 60,
    alignSelf: 'flex-start',
  },
  moodLabel: {
    color: Colors.white,
    fontSize: Typography.size['2xl'],
    fontWeight: '800',
    marginTop: Spacing.md,
  },
  moodDescription: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: Typography.size.sm,
    lineHeight: 20,
    marginTop: 4,
  },
  sliderArea: {
    height: 56,
    justifyContent: 'center',
  },
  trackBg: {
    position: 'absolute',
    left: KNOB / 2,
    right: KNOB / 2,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    backgroundColor: Colors.surfaceBorder,
  },
  trackFill: {
    position: 'absolute',
    left: KNOB / 2,
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT / 2,
    overflow: 'hidden',
  },
  stopDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.white,
    borderWidth: 2,
    borderColor: Colors.surfaceBorder,
  },
  stopDotActive: {
    borderColor: Colors.accentDark,
  },
  knob: {
    position: 'absolute',
    left: 0,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: Colors.white,
    borderWidth: 3,
    borderColor: Colors.accentDark,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  knobIcon: {
    fontSize: 16,
  },
  endLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  endLabel: {
    color: Colors.textSecondary,
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
});
