import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';

import { RootStackParamList } from '@/types';
import { COLORS } from '@/constants';
import { withScreenErrorBoundary } from '@/components/ErrorBoundary';

// Screens
import HomeScreen from '@/screens/HomeScreen';
import CameraScreen from '@/screens/CameraScreen';
import PreviewScreen from '@/screens/PreviewScreen';
import PaywallScreen from '@/screens/PaywallScreen';
import SettingsScreen from '@/screens/SettingsScreen';
// New fashion screens
import MyLooksScreen from '@/screens/MyLooksScreen';
import OutfitCaptureScreen from '@/screens/OutfitCaptureScreen';
import TryOnResultScreen from '@/screens/TryOnResultScreen';
import WardrobeScreen from '@/screens/WardrobeScreen';

// Wrap screens with error boundaries
const SafeHomeScreen = withScreenErrorBoundary(HomeScreen, 'Home');
const SafeCameraScreen = withScreenErrorBoundary(CameraScreen, 'Camera');
const SafePreviewScreen = withScreenErrorBoundary(PreviewScreen, 'Preview');
const SafePaywallScreen = withScreenErrorBoundary(PaywallScreen, 'Paywall');
const SafeSettingsScreen = withScreenErrorBoundary(SettingsScreen, 'Settings');
const SafeMyLooksScreen = withScreenErrorBoundary(MyLooksScreen, 'MyLooks');
const SafeOutfitCaptureScreen = withScreenErrorBoundary(OutfitCaptureScreen, 'OutfitCapture');
const SafeTryOnResultScreen = withScreenErrorBoundary(TryOnResultScreen, 'TryOnResult');
const SafeWardrobeScreen = withScreenErrorBoundary(WardrobeScreen, 'Wardrobe');

const Stack = createStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  return (
    <NavigationContainer>
      <StatusBar style="auto" />
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerStyle: {
            backgroundColor: COLORS.primary[500],
          },
          headerTintColor: '#fff',
          headerTitleStyle: {
            fontWeight: '600',
            fontSize: 18,
          },
          cardStyle: {
            backgroundColor: COLORS.neutral[50],
          },
          gestureEnabled: true,
          gestureDirection: 'horizontal',
        }}>
        <Stack.Screen
          name="Home"
          component={SafeHomeScreen}
          options={{
            title: 'TryOn AI',
            headerLargeTitle: true,
          }}
        />
        <Stack.Screen
          name="Camera"
          component={SafeCameraScreen}
          options={{
            title: 'Capture Photo',
            headerBackTitleVisible: false,
          }}
        />
        <Stack.Screen
          name="Preview"
          component={SafePreviewScreen}
          options={{
            title: 'Photo Preview',
            headerBackTitleVisible: false,
          }}
        />
        <Stack.Screen
          name="Paywall"
          component={SafePaywallScreen}
          options={{
            title: 'Upgrade to Premium',
            presentation: 'modal',
            headerBackTitleVisible: false,
          }}
        />
        <Stack.Screen
          name="MyLooks"
          component={SafeMyLooksScreen}
          options={{
            title: 'My Looks',
            headerBackTitleVisible: false,
          }}
        />
        <Stack.Screen
          name="OutfitCapture"
          component={SafeOutfitCaptureScreen}
          options={{
            title: 'Capture Outfit',
            headerBackTitleVisible: false,
          }}
        />
        <Stack.Screen
          name="TryOnResult"
          component={SafeTryOnResultScreen}
          options={{
            title: 'Try-On Result',
            headerBackTitleVisible: false,
          }}
        />
        <Stack.Screen
          name="Wardrobe"
          component={SafeWardrobeScreen}
          options={{
            title: 'My Wardrobe',
            headerBackTitleVisible: false,
          }}
        />
        <Stack.Screen
          name="Settings"
          component={SafeSettingsScreen}
          options={{
            title: 'Settings',
            headerBackTitleVisible: false,
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}