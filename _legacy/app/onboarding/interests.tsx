import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import FloatingChips from '../../components/FloatingChips';
import GoalMeter from '../../components/GoalMeter';
import { INTERESTS_DATA } from '../../constants/onboarding';
import { Spacing } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const MIN_INTERESTS = 3;

const reactionFor = (count: number) => {
  if (count === 0) return 'Tap the bubbles that light you up';
  if (count < MIN_INTERESTS) return `${MIN_INTERESTS - count} more to unlock your matches`;
  if (count < 6) return 'Great taste — matches unlocked 🔓';
  return 'Renaissance soul 🌟 people will love talking to you';
};

export default function InterestsQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [selected, setSelected] = useState<string[]>(data.interests);

  const toggleInterest = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleContinue = () => {
    updateData({ interests: selected });
    router.push('/onboarding/social-style');
  };

  return (
    <QuestionLayout
      step={7}
      totalSteps={10}
      eyebrow="WHAT LIGHTS YOU UP"
      title="Pick your passions"
      subtitle={`Choose at least ${MIN_INTERESTS}. We match you on what you share.`}
      reaction={reactionFor(selected.length)}
      onContinue={handleContinue}
      isContinueDisabled={selected.length < MIN_INTERESTS}
    >
      <View style={styles.meter}>
        <GoalMeter count={selected.length} goal={MIN_INTERESTS} />
      </View>
      <FloatingChips options={INTERESTS_DATA} selectedIds={selected} onToggle={toggleInterest} />
    </QuestionLayout>
  );
}

const styles = StyleSheet.create({
  meter: {
    marginBottom: Spacing.sm,
  },
});
