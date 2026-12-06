import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  PanResponder,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, GradientStops, Typography, Spacing, Radii, Shadows } from '../constants/theme';
import { haptics } from '../utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.26;

export interface DeckCard {
  id: string;
  label: string;
  description: string;
  icon: string;
  gradient: GradientStops;
}

interface SwipeDeckProps {
  cards: DeckCard[];
  /** Called once per card with the user's verdict */
  onSwipe: (id: string, liked: boolean) => void;
  /** Called when the last card has been swiped */
  onFinish: () => void;
  prompt: string;
}

/**
 * Tinder-style deck: drag right for yes, left for no, or use the buttons.
 * The next card rises into place as the top card is pulled away.
 */
export default function SwipeDeck({ cards, onSwipe, onFinish, prompt }: SwipeDeckProps) {
  const [index, setIndex] = useState(0);
  const pan = useRef(new Animated.ValueXY()).current;
  const animating = useRef(false);
  const indexRef = useRef(0);
  indexRef.current = index;

  const complete = (liked: boolean) => {
    const card = cards[indexRef.current];
    if (!card) return;
    onSwipe(card.id, liked);
    const next = indexRef.current + 1;
    setIndex(next);
    if (next >= cards.length) onFinish();
  };

  // Reset the drag only after the next card has rendered on top, so nothing flashes back
  useLayoutEffect(() => {
    pan.setValue({ x: 0, y: 0 });
    animating.current = false;
  }, [index]);

  const flyOut = (liked: boolean, vy = 0) => {
    if (animating.current) return;
    animating.current = true;
    liked ? haptics.medium() : haptics.light();
    Animated.timing(pan, {
      toValue: { x: (liked ? 1 : -1) * SCREEN_WIDTH * 1.4, y: vy * 120 },
      duration: 260,
      useNativeDriver: false,
    }).start(() => complete(liked));
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !animating.current,
        onMoveShouldSetPanResponder: (_, g) => !animating.current && Math.abs(g.dx) > 4,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
          useNativeDriver: false,
        }),
        onPanResponderRelease: (_, g) => {
          if (g.dx > SWIPE_THRESHOLD || g.vx > 0.9) {
            flyOut(true, g.vy);
          } else if (g.dx < -SWIPE_THRESHOLD || g.vx < -0.9) {
            flyOut(false, g.vy);
          } else {
            Animated.spring(pan, {
              toValue: { x: 0, y: 0 },
              friction: 5,
              tension: 80,
              useNativeDriver: false,
            }).start();
          }
        },
      }),
    []
  );

  const rotate = pan.x.interpolate({
    inputRange: [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
    outputRange: ['-16deg', '0deg', '16deg'],
  });
  const yesOpacity = pan.x.interpolate({ inputRange: [0, SWIPE_THRESHOLD], outputRange: [0, 1], extrapolate: 'clamp' });
  const noOpacity = pan.x.interpolate({ inputRange: [-SWIPE_THRESHOLD, 0], outputRange: [1, 0], extrapolate: 'clamp' });
  const dragAmount = pan.x.interpolate({
    inputRange: [-SWIPE_THRESHOLD, 0, SWIPE_THRESHOLD],
    outputRange: [1, 0, 1],
    extrapolate: 'clamp',
  });
  const nextScale = dragAmount.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const nextTranslate = dragAmount.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });
  const yesButtonScale = yesOpacity.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const noButtonScale = noOpacity.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });

  const renderCardFace = (card: DeckCard) => (
    <LinearGradient colors={card.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
      <View style={styles.cardDeco} />
      <Text style={styles.prompt}>{prompt}</Text>
      <Text style={styles.cardIcon}>{card.icon}</Text>
      <View>
        <Text style={styles.cardLabel}>{card.label}</Text>
        <Text style={styles.cardDescription}>{card.description}</Text>
      </View>
    </LinearGradient>
  );

  const top = cards[index];
  const next = cards[index + 1];
  const third = cards[index + 2];

  return (
    <View style={styles.container}>
      <View style={styles.stack}>
        {third ? (
          <View style={[styles.cardShell, styles.thirdCard]}>{renderCardFace(third)}</View>
        ) : null}

        {next ? (
          <Animated.View
            style={[
              styles.cardShell,
              { transform: [{ translateY: nextTranslate }, { scale: nextScale }] },
            ]}
          >
            {renderCardFace(next)}
          </Animated.View>
        ) : null}

        {top ? (
          <Animated.View
            key={top.id}
            {...panResponder.panHandlers}
            style={[
              styles.cardShell,
              { transform: [{ translateX: pan.x }, { translateY: pan.y }, { rotate }] },
            ]}
          >
            {renderCardFace(top)}
            <Animated.View style={[styles.stamp, styles.stampYes, { opacity: yesOpacity }]}>
              <Text style={[styles.stampText, { color: Colors.success }]}>I'M IN</Text>
            </Animated.View>
            <Animated.View style={[styles.stamp, styles.stampNo, { opacity: noOpacity }]}>
              <Text style={[styles.stampText, { color: Colors.error }]}>NAH</Text>
            </Animated.View>
          </Animated.View>
        ) : null}
      </View>

      <View style={styles.progressRow}>
        <Text style={styles.progressText}>
          {Math.min(index + 1, cards.length)} of {cards.length}
        </Text>
      </View>

      <View style={styles.buttons}>
        <Animated.View style={{ transform: [{ scale: noButtonScale }] }}>
          <TouchableOpacity
            onPress={() => flyOut(false)}
            style={[styles.roundBtn, styles.noBtn]}
            activeOpacity={0.8}
            accessibilityLabel="Not for me"
          >
            <Text style={styles.noIcon}>✕</Text>
          </TouchableOpacity>
        </Animated.View>
        <Animated.View style={{ transform: [{ scale: yesButtonScale }] }}>
          <TouchableOpacity
            onPress={() => flyOut(true)}
            style={[styles.roundBtn, styles.yesBtn]}
            activeOpacity={0.8}
            accessibilityLabel="I'd do this"
          >
            <Text style={styles.yesIcon}>♥</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </View>
  );
}

const CARD_HEIGHT = 300;

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  stack: {
    width: '100%',
    height: CARD_HEIGHT + 20,
  },
  cardShell: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderRadius: Radii['2xl'],
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  thirdCard: {
    transform: [{ translateY: 30 }, { scale: 0.84 }],
    opacity: 0.6,
  },
  card: {
    height: CARD_HEIGHT,
    borderRadius: Radii['2xl'],
    padding: Spacing.xl,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  cardDeco: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    right: -80,
    bottom: -90,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  prompt: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  cardIcon: {
    fontSize: 72,
  },
  cardLabel: {
    color: Colors.white,
    fontSize: Typography.size['2xl'],
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  cardDescription: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: Typography.size.sm,
    lineHeight: 20,
    marginTop: 4,
  },
  stamp: {
    position: 'absolute',
    top: 28,
    borderWidth: 3,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    backgroundColor: 'rgba(255,255,255,0.92)',
  },
  stampYes: {
    left: 22,
    borderColor: Colors.success,
    transform: [{ rotate: '-14deg' }],
  },
  stampNo: {
    right: 22,
    borderColor: Colors.error,
    transform: [{ rotate: '14deg' }],
  },
  stampText: {
    fontSize: Typography.size.xl,
    fontWeight: '900',
    letterSpacing: 1,
  },
  progressRow: {
    marginTop: Spacing.sm,
  },
  progressText: {
    color: Colors.textTertiary,
    fontSize: Typography.size.xs,
    fontWeight: '700',
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing['2xl'],
    marginTop: Spacing.md,
  },
  roundBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.md,
  },
  noBtn: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.surfaceBorder,
  },
  yesBtn: {
    backgroundColor: Colors.accent,
  },
  noIcon: {
    color: Colors.textTertiary,
    fontSize: 24,
    fontWeight: '800',
  },
  yesIcon: {
    color: Colors.white,
    fontSize: 26,
  },
});
