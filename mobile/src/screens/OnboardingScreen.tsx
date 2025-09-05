import React, { useEffect } from 'react';
import { View, StyleSheet, StatusBar, Platform } from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { OnboardingCarousel } from '../components/OnboardingCarousel';
import { RootStackParamList } from '../types';
import { theme } from '../theme/theme';

type Props = StackScreenProps<RootStackParamList, 'Onboarding'>;

const ONBOARDING_COMPLETED_KEY = '@onboarding_completed';

export default function OnboardingScreen({ navigation }: Props) {
  useEffect(() => {
    // Set status bar style for onboarding
    StatusBar.setBarStyle('dark-content', true);
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(theme.colors.neutral.white, true);
    }
  }, []);

  const handleComplete = async () => {
    try {
      // Haptic feedback for completion
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      
      // Mark onboarding as completed
      await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
      
      // Navigate to main app with slight delay for better UX
      setTimeout(() => {
        navigation.replace('Home');
      }, 300);
    } catch (error) {
      console.error('Error completing onboarding:', error);
      // Still navigate to home even if storage fails
      navigation.replace('Home');
    }
  };

  const handleSkip = async () => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
      navigation.replace('Home');
    } catch (error) {
      console.error('Error skipping onboarding:', error);
      navigation.replace('Home');
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar 
        barStyle="dark-content" 
        backgroundColor={theme.colors.neutral.white}
        translucent={false}
      />
      
      <OnboardingCarousel
        onComplete={handleComplete}
        onSkip={handleSkip}
      />
    </View>
  );
}

// Utility function to check if onboarding should be shown
export const shouldShowOnboarding = async (): Promise<boolean> => {
  try {
    const completed = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);
    return completed !== 'true';
  } catch (error) {
    console.error('Error checking onboarding status:', error);
    return true; // Show onboarding by default if we can't check
  }
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.neutral.white,
  },
});

export { OnboardingScreen };