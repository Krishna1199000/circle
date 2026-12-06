import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import SpectrumSlider, { SpectrumStop } from '../../components/SpectrumSlider';
import { Gradients } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

// Ordered from slowest to most spontaneous so the slider reads as a tempo
const SOCIAL_STYLES: SpectrumStop[] = [
  {
    id: 'chat_first',
    label: 'Chat a bit first',
    description: 'A few thoughtful messages to build comfort before meeting.',
    icon: '💬',
    gradient: Gradients.midnight,
  },
  {
    id: 'group_activities',
    label: 'Meet in a group',
    description: 'Running clubs, pop-ups and social dinners feel easiest.',
    icon: '👥',
    gradient: Gradients.violet,
  },
  {
    id: 'open_flow',
    label: 'Go with the flow',
    description: 'Depends on the chemistry and the vibe.',
    icon: '🌊',
    gradient: Gradients.sky,
  },
  {
    id: 'spontaneous',
    label: 'Meet up spontaneously',
    description: 'Coffee, a drink or a park stroll whenever schedules align.',
    icon: '⚡',
    gradient: Gradients.sunset,
  },
];

export default function SocialStyleQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [selected, setSelected] = useState<string>(data.socialStyle || 'open_flow');

  const handleContinue = () => {
    updateData({ socialStyle: selected });
    router.push('/onboarding/activities');
  };

  return (
    <QuestionLayout
      step={8}
      totalSteps={10}
      eyebrow="YOUR TEMPO"
      title="How fast do you like to meet?"
      subtitle="Drag the dial to your pace. There's no wrong answer."
      onContinue={handleContinue}
      isContinueDisabled={!selected}
      scrollable={false}
    >
      <SpectrumSlider
        stops={SOCIAL_STYLES}
        selectedId={selected}
        onChange={setSelected}
        startLabel="🐢 Slow burn"
        endLabel="Let's meet 🚀"
      />
    </QuestionLayout>
  );
}
