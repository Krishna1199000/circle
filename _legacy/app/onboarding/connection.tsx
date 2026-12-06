import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import TileGrid, { TileOption } from '../../components/TileGrid';
import { Gradients } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const CONNECTION_OPTIONS: TileOption[] = [
  { id: 'dating', label: 'Dating', description: 'Romantic chemistry and exciting dates', icon: '✨', gradient: Gradients.rose },
  { id: 'relationship', label: 'Something real', description: 'A genuine long-term bond', icon: '💫', gradient: Gradients.candy },
  { id: 'casual', label: 'Coffee & hangs', description: 'Relaxed, no heavy expectations', icon: '☕', gradient: Gradients.sunset },
  { id: 'activities', label: 'Activity partner', description: 'Running, climbing, hiking', icon: '🏃', gradient: Gradients.forest },
  { id: 'networking', label: 'Creative networking', description: 'Build with driven people nearby', icon: '💼', gradient: Gradients.midnight },
  { id: 'exploring', label: 'Just exploring', description: 'Wherever serendipity leads', icon: '🌐', gradient: Gradients.sky },
];

const reactionFor = (selected: string[]) => {
  if (selected.length === 0) return undefined;
  if (selected.length >= 4) return 'Open to it all — your circle will be buzzing 🐝';
  if (selected.includes('relationship')) return 'Looking for something real. We love that 💞';
  if (selected.includes('dating')) return 'Sparks incoming ✨';
  return `${selected.length} picked — nice mix 👌`;
};

export default function ConnectionQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [selected, setSelected] = useState<string[]>(data.connectionType);

  const toggleOption = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleContinue = () => {
    updateData({ connectionType: selected });
    router.push('/onboarding/personality');
  };

  return (
    <QuestionLayout
      step={5}
      totalSteps={10}
      eyebrow="WHAT YOU'RE HERE FOR"
      title="What kind of connection are you after?"
      subtitle="Tap everything that feels right."
      reaction={reactionFor(selected)}
      onContinue={handleContinue}
      isContinueDisabled={selected.length === 0}
    >
      <TileGrid options={CONNECTION_OPTIONS} selectedIds={selected} onToggle={toggleOption} />
    </QuestionLayout>
  );
}
