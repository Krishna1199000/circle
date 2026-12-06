import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import SwipeDeck, { DeckCard } from '../../components/SwipeDeck';
import { Colors, Gradients, Typography, Spacing, Radii, Shadows } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';
import { haptics } from '../../utils/haptics';

const NEARBY_ACTIVITIES: DeckCard[] = [
  { id: 'coffee', label: 'Grab a specialty coffee', description: 'Low stakes, relaxed and easy to fit into the day.', icon: '☕', gradient: Gradients.sunset },
  { id: 'walk', label: 'Park or city walk', description: 'Fresh air and easy conversation, no screens.', icon: '🚶', gradient: Gradients.forest },
  { id: 'workout', label: 'Workout or morning run', description: 'Gym, bouldering or the running path together.', icon: '🏃', gradient: Gradients.ocean },
  { id: 'cowork', label: 'Co-working session', description: 'Share a table at a quiet café and get things done.', icon: '💻', gradient: Gradients.midnight },
  { id: 'gallery', label: 'Museum or exhibition', description: 'New installations, galleries or bookshops.', icon: '🖼️', gradient: Gradients.violet },
  { id: 'dinner', label: 'Try a new neighbourhood spot', description: 'Hidden restaurants and street markets.', icon: '🍽️', gradient: Gradients.rose },
];

export default function ActivitiesQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [liked, setLiked] = useState<string[]>(data.activities);
  const [finished, setFinished] = useState(data.activities.length > 0);
  const [deckKey, setDeckKey] = useState(0);

  const handleSwipe = (id: string, yes: boolean) => {
    setLiked((prev) => (yes ? [...prev.filter((x) => x !== id), id] : prev.filter((x) => x !== id)));
  };

  const handleRestart = () => {
    haptics.light();
    setLiked([]);
    setFinished(false);
    setDeckKey((k) => k + 1);
  };

  const handleContinue = () => {
    updateData({ activities: liked });
    router.push('/onboarding/vibe');
  };

  const reaction = finished
    ? undefined
    : liked.length === 0
      ? 'Swipe right on what you’d actually do 👉'
      : `${liked.length} yes so far — keep going`;

  return (
    <QuestionLayout
      step={9}
      totalSteps={10}
      eyebrow="FIRST HANGOUT IDEAS"
      title="Would you do this with someone new?"
      subtitle={finished ? undefined : 'Swipe right for yes, left for nah.'}
      reaction={reaction}
      onContinue={handleContinue}
      isContinueDisabled={liked.length === 0}
      scrollable={finished}
    >
      {finished ? (
        <Summary
          likedCards={NEARBY_ACTIVITIES.filter((c) => liked.includes(c.id))}
          onRestart={handleRestart}
        />
      ) : (
        <SwipeDeck
          key={deckKey}
          cards={NEARBY_ACTIVITIES}
          prompt="WOULD YOU…"
          onSwipe={handleSwipe}
          onFinish={() => setFinished(true)}
        />
      )}
    </QuestionLayout>
  );
}

function Summary({ likedCards, onRestart }: { likedCards: DeckCard[]; onRestart: () => void }) {
  const anims = useRef(likedCards.map(() => new Animated.Value(0))).current;
  const headerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (likedCards.length > 0) haptics.success();
    Animated.sequence([
      Animated.spring(headerAnim, { toValue: 1, friction: 6, useNativeDriver: true }),
      Animated.stagger(
        90,
        anims.map((a) => Animated.spring(a, { toValue: 1, friction: 5, tension: 110, useNativeDriver: true }))
      ),
    ]).start();
  }, []);

  if (likedCards.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyIcon}>🤔</Text>
        <Text style={styles.emptyTitle}>Nothing clicked?</Text>
        <Text style={styles.emptyBody}>Pick at least one idea so we can suggest great first hangouts.</Text>
        <TouchableOpacity onPress={onRestart} style={styles.restartBtn} activeOpacity={0.8}>
          <Text style={styles.restartText}>↺ Swipe again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View>
      <Animated.Text
        style={[
          styles.summaryTitle,
          { opacity: headerAnim, transform: [{ scale: headerAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] },
        ]}
      >
        You're down for {likedCards.length} {likedCards.length === 1 ? 'thing' : 'things'} 🙌
      </Animated.Text>

      {likedCards.map((card, i) => (
        <Animated.View
          key={card.id}
          style={[
            styles.summaryRow,
            {
              opacity: anims[i],
              transform: [
                { translateX: anims[i].interpolate({ inputRange: [0, 1], outputRange: [-30, 0] }) },
              ],
            },
          ]}
        >
          <View style={[styles.summaryIconWrap, { backgroundColor: card.gradient[0] }]}>
            <Text style={styles.summaryIcon}>{card.icon}</Text>
          </View>
          <Text style={styles.summaryLabel}>{card.label}</Text>
          <Text style={styles.summaryHeart}>💙</Text>
        </Animated.View>
      ))}

      <TouchableOpacity onPress={onRestart} style={styles.restartLink} activeOpacity={0.7}>
        <Text style={styles.restartLinkText}>↺ Swipe the deck again</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.size.xl,
    fontWeight: '800',
    marginBottom: Spacing.base,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.surfaceBorder,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    ...Shadows.sm,
  },
  summaryIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  summaryIcon: {
    fontSize: 20,
  },
  summaryLabel: {
    flex: 1,
    color: Colors.textPrimary,
    fontSize: Typography.size.base,
    fontWeight: '700',
  },
  summaryHeart: {
    fontSize: 16,
  },
  restartLink: {
    alignSelf: 'center',
    paddingVertical: Spacing.md,
  },
  restartLinkText: {
    color: Colors.accentDark,
    fontSize: Typography.size.sm,
    fontWeight: '700',
  },
  empty: {
    alignItems: 'center',
    paddingTop: Spacing['2xl'],
  },
  emptyIcon: {
    fontSize: 56,
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    color: Colors.textPrimary,
    fontSize: Typography.size.xl,
    fontWeight: '800',
  },
  emptyBody: {
    color: Colors.textSecondary,
    fontSize: Typography.size.sm,
    textAlign: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.xl,
    lineHeight: 20,
  },
  restartBtn: {
    backgroundColor: Colors.accentMuted,
    borderRadius: Radii.full,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  restartText: {
    color: Colors.accentDark,
    fontSize: Typography.size.base,
    fontWeight: '700',
  },
});
