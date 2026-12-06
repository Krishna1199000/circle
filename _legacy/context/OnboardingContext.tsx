import React, { createContext, useContext, useState, ReactNode } from 'react';

export interface OnboardingData {
  // Identity & Auth
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  // Questionnaire
  gender: string;
  interestedIn: string[];
  connectionType: string[];
  personality: string;
  interests: string[];
  socialStyle: string;
  activities: string[];
  vibe: string[];
  // Location
  locationEnabled: boolean;
}

const DEFAULT_ONBOARDING_DATA: OnboardingData = {
  firstName: '',
  lastName: '',
  name: '',
  email: '',
  countryCode: '+1',
  phone: '',
  gender: '',
  interestedIn: [],
  connectionType: [],
  personality: '',
  interests: [],
  socialStyle: '',
  activities: [],
  vibe: [],
  locationEnabled: false,
};

interface OnboardingContextType {
  data: OnboardingData;
  updateData: (fields: Partial<OnboardingData>) => void;
  resetData: () => void;
}

const OnboardingContext = createContext<OnboardingContextType | undefined>(undefined);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<OnboardingData>(DEFAULT_ONBOARDING_DATA);

  const updateData = (fields: Partial<OnboardingData>) => {
    setData((prev) => {
      const updated = { ...prev, ...fields };
      // Keep name synchronized if firstName or lastName changes
      if (fields.firstName !== undefined || fields.lastName !== undefined) {
        const first = fields.firstName !== undefined ? fields.firstName : prev.firstName;
        const last = fields.lastName !== undefined ? fields.lastName : prev.lastName;
        updated.name = `${first} ${last}`.trim();
      }
      return updated;
    });
  };

  const resetData = () => {
    setData(DEFAULT_ONBOARDING_DATA);
  };

  return (
    <OnboardingContext.Provider value={{ data, updateData, resetData }}>
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding() {
  const context = useContext(OnboardingContext);
  if (!context) {
    throw new Error('useOnboarding must be used within an OnboardingProvider');
  }
  return context;
}
