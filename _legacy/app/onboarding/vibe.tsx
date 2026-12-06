import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import FloatingChips from '../../components/FloatingChips';
import VibeOrb from '../../components/VibeOrb';
import { VIBE_WORDS } from '../../constants/onboarding';
import { useOnboarding } from '../../context/OnboardingContext';

const MAX_VIBES = 3;

export default function VibeQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [selected, setSelected] = useState<string[]>(data.vibe);

  const toggleVibe = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      // At the limit, the oldest pick drops out of the aura
      return prev.length < MAX_VIBES ? [...prev, id] : [...prev.slice(1), id];
    });
  };

  const handleContinue = () => {
    updateData({ vibe: selected });
    router.push('/onboarding/location');
  };

  const selectedVibes = selected
    .map((id) => VIBE_WORDS.find((v) => v.id === id))
    .filter((v): v is (typeof VIBE_WORDS)[number] => Boolean(v));

  const reaction =
    selected.length === MAX_VIBES
      ? 'That aura is magnetic ✨'
      : selected.length > 0
        ? `${MAX_VIBES - selected.length} more to complete your aura`
        : undefined;

  return (
    <QuestionLayout
      step={10}
      totalSteps={10}
      eyebrow="LAST ONE"
      title="Mix your aura"
      subtitle={`Pick up to ${MAX_VIBES} words. They blend into the energy people feel from you.`}
      reaction={reaction}
      onContinue={handleContinue}
      isContinueDisabled={selected.length === 0}
      continueTitle="Finish"
    >
      <VibeOrb vibes={selectedVibes} />
      <FloatingChips options={VIBE_WORDS} selectedIds={selected} onToggle={toggleVibe} />
    </QuestionLayout>
  );
}
