import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Dimensions,
  TouchableWithoutFeedback,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, GradientStops, Typography, Spacing, Radii } from '../constants/theme';
import { haptics } from '../utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = Math.min(300, SCREEN_WIDTH * 0.72);
const CARD_SPACING = 14;
const INTERVAL = CARD_WIDTH + CARD_SPACING;
const SIDE_INSET = (SCREEN_WIDTH - CARD_WIDTH) / 2;

export interface CarouselOption {
  id: string;
  label: string;
  description: string;
  icon: string;
  gradient: GradientStops;
}

interface CardCarouselProps {
  options: CarouselOption[];
  selectedId: string;
  onSelect: (id: string) => void;
  /** Horizontal padding of the parent, so the carousel can bleed to the screen edges */
  parentPadding?: number;
}

function FloatingIcon({ icon }: { icon: string }) {
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(float, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.Text
      style={[
        styles.icon,
        {
          transform: [
            { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] }) },
            { rotate: float.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] }) },
          ],
        },
      ]}
    >
      {icon}
    </Animated.Text>
  );
}

/**
 * Horizontal, snapping card carousel. Whatever card sits in the centre is the answer.
 */
export default function CardCarousel({
  options,
  selectedId,
  onSelect,
  parentPadding = Spacing.xl,
}: CardCarouselProps) {
  const initialIndex = Math.max(0, options.findIndex((o) => o.id === selectedId));
  const scrollX = useRef(new Animated.Value(initialIndex * INTERVAL)).current;
  const scrollRef = useRef<any>(null);
  const currentIndex = useRef(initialIndex);

  useEffect(() => {
    // Some platforms ignore contentOffset on mount
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo?.({ x: initialIndex * INTERVAL, animated: false });
    });
  }, []);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / INTERVAL);
    const clamped = Math.max(0, Math.min(options.length - 1, index));
    if (clamped !== currentIndex.current) {
      currentIndex.current = clamped;
      haptics.tick();
      onSelect(options[clamped].id);
    }
  };

  const scrollTo = (index: number) => {
    scrollRef.current?.scrollTo?.({ x: index * INTERVAL, animated: true });
  };

  return (
    <View style={{ marginHorizontal: -parentPadding }}>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={INTERVAL}
        decelerationRate="fast"
        contentOffset={{ x: initialIndex * INTERVAL, y: 0 }}
        // Vertical room so card shadows and the side cards' drop aren't clipped
        contentContainerStyle={{ paddingHorizontal: SIDE_INSET - CARD_SPACING / 2, paddingVertical: Spacing.xl }}
        style={{ marginVertical: -Spacing.base }}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], {
          useNativeDriver: true,
          listener: handleScroll,
        })}
      >
        {options.map((option, i) => {
          const inputRange = [(i - 1) * INTERVAL, i * INTERVAL, (i + 1) * INTERVAL];
          const scale = scrollX.interpolate({ inputRange, outputRange: [0.86, 1, 0.86], extrapolate: 'clamp' });
          const opacity = scrollX.interpolate({ inputRange, outputRange: [0.55, 1, 0.55], extrapolate: 'clamp' });
          const rotateY = scrollX.interpolate({ inputRange, outputRange: ['14deg', '0deg', '-14deg'], extrapolate: 'clamp' });
          const translateY = scrollX.interpolate({ inputRange, outputRange: [18, 0, 18], extrapolate: 'clamp' });

          return (
            <TouchableWithoutFeedback key={option.id} onPress={() => scrollTo(i)} accessibilityLabel={option.label}>
              <Animated.View
                style={[
                  styles.cardWrap,
                  {
                    opacity,
                    transform: [{ perspective: 800 }, { translateY }, { rotateY }, { scale }],
                  },
                ]}
              >
                <LinearGradient
                  colors={option.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.card}
                >
                  {/* Decorative circles */}
                  <View style={[styles.deco, styles.decoLarge]} />
                  <View style={[styles.deco, styles.decoSmall]} />

                  <FloatingIcon icon={option.icon} />
                  <View>
                    <Text style={styles.label}>{option.label}</Text>
                    <Text style={styles.description}>{option.description}</Text>
                  </View>
                </LinearGradient>
              </Animated.View>
            </TouchableWithoutFeedback>
          );
        })}
      </Animated.ScrollView>

      {/* Pagination */}
      <View style={styles.dots}>
        {options.map((option, i) => {
          const inputRange = [(i - 1) * INTERVAL, i * INTERVAL, (i + 1) * INTERVAL];
          return (
            <Animated.View
              key={option.id}
              style={[
                styles.dot,
                {
                  opacity: scrollX.interpolate({ inputRange, outputRange: [0.3, 1, 0.3], extrapolate: 'clamp' }),
                  transform: [
                    { scaleX: scrollX.interpolate({ inputRange, outputRange: [1, 3, 1], extrapolate: 'clamp' }) },
                  ],
                },
              ]}
            />
          );
        })}
      </View>
      <Text style={styles.hint}>← Swipe to explore →</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cardWrap: {
    width: CARD_WIDTH,
    marginHorizontal: CARD_SPACING / 2,
    borderRadius: Radii['2xl'],
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.22,
    shadowRadius: 22,
    elevation: 10,
  },
  card: {
    height: 320,
    borderRadius: Radii['2xl'],
    padding: Spacing.xl,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  deco: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  decoLarge: {
    width: 220,
    height: 220,
    top: -70,
    right: -80,
  },
  decoSmall: {
    width: 110,
    height: 110,
    bottom: 60,
    left: -40,
  },
  icon: {
    fontSize: 64,
    marginTop: Spacing.sm,
  },
  label: {
    color: Colors.white,
    fontSize: Typography.size['2xl'],
    fontWeight: '800',
    letterSpacing: -0.4,
    marginBottom: Spacing.xs,
  },
  description: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: Typography.size.sm,
    lineHeight: 20,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Spacing.lg,
    gap: 12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.accentDark,
  },
  hint: {
    textAlign: 'center',
    color: Colors.textTertiary,
    fontSize: Typography.size.xs,
    fontWeight: '600',
    marginTop: Spacing.md,
  },
});
