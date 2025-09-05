import React, { useEffect } from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { RootStackParamList, TabParamList } from '@/types';
import { theme } from '@/theme/theme';
import { withScreenErrorBoundary } from '@/components/ErrorBoundary';

// Screens
import HomeScreen from '@/screens/HomeScreen';
import CameraScreen from '@/screens/CameraScreen';
import PreviewScreen from '@/screens/PreviewScreen';
import PaywallScreen from '@/screens/PaywallScreen';
import SettingsScreen from '@/screens/SettingsScreen';
import MyLooksScreen from '@/screens/MyLooksScreen';
import OutfitCaptureScreen from '@/screens/OutfitCaptureScreen';
import TryOnResultScreen from '@/screens/TryOnResultScreen';
import WardrobeScreen from '@/screens/WardrobeScreen';

// Enhanced screen components with error boundaries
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
const Tab = createBottomTabNavigator<TabParamList>();

// Custom theme for navigation
const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: theme.colors.primary[500],
    background: theme.colors.neutral.white,
    card: theme.colors.neutral.white,
    text: theme.colors.neutral[900],
    border: theme.colors.neutral[200],
    notification: theme.colors.primary[500],
  },
};

// Tab bar component with haptic feedback
function TabNavigator() {
  const handleTabPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof Ionicons.glyphMap;

          switch (route.name) {
            case 'HomeTab':
              iconName = focused ? 'home' : 'home-outline';
              break;
            case 'WardrobeTab':
              iconName = focused ? 'shirt' : 'shirt-outline';
              break;
            case 'MyLooksTab':
              iconName = focused ? 'heart' : 'heart-outline';
              break;
            case 'SettingsTab':
              iconName = focused ? 'person' : 'person-outline';
              break;
            default:
              iconName = 'help-outline';
          }

          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: theme.colors.primary[500],
        tabBarInactiveTintColor: theme.colors.neutral[500],
        tabBarStyle: {
          backgroundColor: theme.colors.neutral.white,
          borderTopColor: theme.colors.neutral[200],
          borderTopWidth: 1,
          paddingTop: theme.spacing.xs,
          paddingBottom: Platform.OS === 'ios' ? theme.spacing.lg : theme.spacing.sm,
          height: Platform.OS === 'ios' ? 88 : 72,
          ...theme.shadows.sm,
        },
        tabBarLabelStyle: {
          fontSize: theme.typography.fontSizes.xs,
          fontWeight: theme.typography.fontWeights.medium,
          marginTop: theme.spacing.xs,
        },
        headerShown: false,
        tabBarButton: (props) => (
          <Pressable
            {...props}
            onPressIn={() => {
              handleTabPress();
              props.onPress?.();
            }}
            style={({ pressed }) => [
              props.style,
              {
                opacity: pressed ? 0.7 : 1,
                transform: [{ scale: pressed ? 0.95 : 1 }],
              },
            ]}
          />
        ),
      })}
    >
      <Tab.Screen 
        name="HomeTab" 
        component={SafeHomeScreen}
        options={{ 
          tabBarLabel: 'Home',
          tabBarBadge: undefined,
        }} 
      />
      <Tab.Screen 
        name="WardrobeTab" 
        component={SafeWardrobeScreen}
        options={{ 
          tabBarLabel: 'Wardrobe',
        }} 
      />
      <Tab.Screen 
        name="MyLooksTab" 
        component={SafeMyLooksScreen}
        options={{ 
          tabBarLabel: 'My Looks',
        }} 
      />
      <Tab.Screen 
        name="SettingsTab" 
        component={SafeSettingsScreen}
        options={{ 
          tabBarLabel: 'Profile',
        }} 
      />
    </Tab.Navigator>
  );
}

export default function EnhancedNavigator() {
  useEffect(() => {
    // Set consistent status bar style
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(theme.colors.neutral.white, true);
      StatusBar.setTranslucent(false);
    }
  }, []);

  return (
    <NavigationContainer theme={navigationTheme}>
      <StatusBar style="dark" backgroundColor={theme.colors.neutral.white} />
      <Stack.Navigator
        initialRouteName="Main"
        screenOptions={{
          headerStyle: {
            backgroundColor: theme.colors.neutral.white,
            ...theme.shadows.sm,
          },
          headerTintColor: theme.colors.neutral[900],
          headerTitleStyle: {
            fontWeight: theme.typography.fontWeights.semibold,
            fontSize: theme.typography.fontSizes.lg,
            color: theme.colors.neutral[900],
          },
          headerBackTitleVisible: false,
          headerTitleAlign: 'center',
          cardStyle: {
            backgroundColor: theme.colors.neutral.white,
          },
          gestureEnabled: true,
          gestureDirection: 'horizontal',
          transitionSpec: {
            open: {
              animation: 'timing',
              config: {
                duration: theme.animations.timing.fast,
              },
            },
            close: {
              animation: 'timing',
              config: {
                duration: theme.animations.timing.fast,
              },
            },
          },
          cardStyleInterpolator: ({ current, layouts }) => {
            return {
              cardStyle: {
                transform: [
                  {
                    translateX: current.progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [layouts.screen.width, 0],
                    }),
                  },
                ],
                opacity: current.progress.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [0, 0.5, 1],
                }),
              },
            };
          },
        }}
      >
        <Stack.Screen
          name="Main"
          component={TabNavigator}
          options={{ headerShown: false }}
        />
        
        {/* Try-On Flow Screens - Optimized for seamless flow */}
        <Stack.Screen
          name="Camera"
          component={SafeCameraScreen}
          options={{
            title: 'Take Photo',
            presentation: 'fullScreenModal',
            headerShown: false,
            gestureEnabled: true,
          }}
        />
        <Stack.Screen
          name="Preview"
          component={SafePreviewScreen}
          options={{
            title: 'Review Photo',
            headerLeft: () => null, // Prevent back navigation during processing
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="OutfitCapture"
          component={SafeOutfitCaptureScreen}
          options={{
            title: 'Capture Outfit',
            presentation: 'fullScreenModal',
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="TryOnResult"
          component={SafeTryOnResultScreen}
          options={({ route }) => ({
            title: 'Your New Look',
            headerRight: () => (
              <TouchableOpacity
                onPress={() => {
                  // Share functionality
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                }}
                style={{ 
                  padding: theme.spacing.sm,
                  marginRight: theme.spacing.xs,
                }}
              >
                <Ionicons 
                  name="share-outline" 
                  size={24} 
                  color={theme.colors.primary[500]} 
                />
              </TouchableOpacity>
            ),
          })}
        />
        
        {/* Modal Screens */}
        <Stack.Screen
          name="Paywall"
          component={SafePaywallScreen}
          options={{
            title: 'Upgrade to Premium',
            presentation: 'modal',
            headerStyle: {
              backgroundColor: theme.colors.primary[500],
            },
            headerTintColor: theme.colors.neutral.white,
            headerTitleStyle: {
              color: theme.colors.neutral.white,
            },
          }}
        />
        
        {/* Standalone Screens */}
        <Stack.Screen
          name="MyLooks"
          component={SafeMyLooksScreen}
          options={{
            title: 'My Looks',
          }}
        />
        <Stack.Screen
          name="Wardrobe"
          component={SafeWardrobeScreen}
          options={{
            title: 'My Wardrobe',
          }}
        />
        <Stack.Screen
          name="Settings"
          component={SafeSettingsScreen}
          options={{
            title: 'Settings',
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}