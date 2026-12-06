import React, { useState } from 'react';
import { Keyboard } from 'react-native';
import { useRouter } from 'expo-router';
import QuestionLayout from '../../components/QuestionLayout';
import NameInput from '../../components/NameInput';
import { useOnboarding } from '../../context/OnboardingContext';

export default function FirstNameScreen() {
  const router = useRouter();
  const { data, updateData } = useOnboarding();

  const [firstName, setFirstName] = useState(data.firstName || '');
  const clean = firstName.trim();
  const isValid = clean.length >= 2;

  const handleContinue = () => {
    if (!isValid) return;
    Keyboard.dismiss();
    updateData({ firstName: clean });
    router.push('/onboarding/last-name');
  };

  return (
    <QuestionLayout
      step={1}
      totalSteps={10}
      eyebrow="LET'S START WITH YOU"
      title="What should we call you?"
      subtitle="This is the name people in your circle will see first."
      onContinue={handleContinue}
      onBack={() => router.push('/auth/welcome')}
      isContinueDisabled={!isValid}
    >
      <NameInput
        value={firstName}
        onChangeText={setFirstName}
        placeholder="Your first name"
        greeting={isValid ? `Nice to meet you, ${clean} ✨` : undefined}
        autoCapitalize="words"
        autoComplete="given-name"
        autoFocus
        returnKeyType="next"
        onSubmitEditing={handleContinue}
        accessibilityLabel="First name"
      />
    </QuestionLayout>
  );
}
