import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import BubbleChoice, { BubbleOption } from '../../components/BubbleChoice';
import { Gradients } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const GENDER_OPTIONS: BubbleOption[] = [
  { id: 'Woman', label: 'Woman', icon: '👩', gradient: Gradients.rose },
  { id: 'Man', label: 'Man', icon: '👨', gradient: Gradients.ocean },
  { id: 'Non-binary', label: 'Non-binary', icon: '🌈', gradient: Gradients.violet },
  { id: 'Prefer not to say', label: 'Prefer not to say', icon: '🤍', gradient: Gradients.midnight },
];

const REACTIONS: Record<string, string> = {
  Woman: 'Got it — welcome to the circle 💫',
  Man: 'Got it — welcome to the circle 💫',
  'Non-binary': 'Love that — you belong here 🌈',
  'Prefer not to say': 'Totally fine — you control what you share 🤍',
};

export default function GenderQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [selected, setSelected] = useState<string>(data.gender || '');

  const handleContinue = () => {
    updateData({ gender: selected });
    router.push('/onboarding/preferences');
  };

  return (
    <QuestionLayout
      step={3}
      totalSteps={10}
      eyebrow="ABOUT YOU"
      title="How do you identify?"
      subtitle="Tap the bubble that fits. You can change this any time."
      reaction={selected ? REACTIONS[selected] : undefined}
      onContinue={handleContinue}
      isContinueDisabled={!selected}
    >
      <BubbleChoice
        options={GENDER_OPTIONS}
        selectedIds={selected ? [selected] : []}
        onToggle={setSelected}
      />
    </QuestionLayout>
  );
}
