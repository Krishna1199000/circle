import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import CircleSplash from '../components/CircleSplash';
import { Colors } from '../constants/theme';

/**
 * Screen 1: App Open / Splash
 * Renders the location-based circle discovery animation and transitions
 * smoothly to the authentication landing screen.
 */
export default function SplashScreen() {
  const router = useRouter();

  const handleAnimationComplete = () => {
    router.replace('/auth/welcome');
  };

  return (
    <View style={styles.container}>
      <CircleSplash onAnimationComplete={handleAnimationComplete} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
});
