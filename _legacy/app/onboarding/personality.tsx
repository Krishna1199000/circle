import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import CardCarousel, { CarouselOption } from '../../components/CardCarousel';
import { Gradients } from '../../constants/theme';
import { useOnboarding } from '../../context/OnboardingContext';

const WEEKEND_OPTIONS: CarouselOption[] = [
  { id: 'city', label: 'Exploring the city', description: 'Coffee shops, hidden gems and rooftop spots.', icon: '🏙️', gradient: Gradients.ocean },
  { id: 'outdoors', label: 'Outdoor adventures', description: 'Trail hikes, seaside walks, cycling and green parks.', icon: '🌲', gradient: Gradients.forest },
  { id: 'creative', label: 'Creative projects', description: 'Design, photography, music or studio sessions.', icon: '🎨', gradient: Gradients.violet },
  { id: 'cozy', label: 'Quiet nights in', description: 'Cooking something good, reading and winding down.', icon: '🕯️', gradient: Gradients.sunset },
  { id: 'social', label: 'Out with the crowd', description: 'Dinners, live gigs and celebrations.', icon: '🎉', gradient: Gradients.candy },
];

const REACTIONS: Record<string, string> = {
  city: 'City explorer — we know some great cafés ☕',
  outdoors: 'Fresh-air soul — trail buddies nearby 🥾',
  creative: 'A maker! Creative people are close by 🎨',
  cozy: 'Cozy-core. Honestly, same 🕯️',
  social: 'Life of the party — let’s fill your weekend 🎉',
};

export default function PersonalityQuestionScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();
  const [selected, setSelected] = useState<string>(data.personality || WEEKEND_OPTIONS[0].id);

  const handleContinue = () => {
    updateData({ personality: selected });
    router.push('/onboarding/interests');
  };

  return (
    <QuestionLayout
      step={6}
      totalSteps={10}
      eyebrow="YOUR RHYTHM"
      title="Your ideal weekend looks like…"
      subtitle="Swipe through and land on the one that's most you."
      reaction={REACTIONS[selected]}
      onContinue={handleContinue}
      isContinueDisabled={!selected}
    >
      <CardCarousel options={WEEKEND_OPTIONS} selectedId={selected} onSelect={setSelected} />
    </QuestionLayout>
  );
}
