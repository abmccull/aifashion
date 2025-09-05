import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { LogBox, Platform, AccessibilityInfo } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import Toast from 'react-native-toast-message';

import RootNavigator from './src/navigation/RootNavigator';
import { supabase } from './src/services/supabase';
import { 
  GlobalErrorBoundary, 
  OfflineHandler, 
  errorToastConfig, 
  setupGlobalErrorHandlers,
  ErrorLogger
} from './src/components/ErrorBoundary';
import { AccessibilityHelper } from './src/components/AccessibilityHelper';

// Ignore specific warnings for development
LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
  'Warning: componentWillReceiveProps has been renamed',
]);

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

// Setup global error handlers on app start
setupGlobalErrorHandlers();

export default function App() {
  const [appIsReady, setAppIsReady] = useState(false);
  const [initialSession, setInitialSession] = useState(null);
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  const [reduceMotionEnabled, setReduceMotionEnabled] = useState(false);

  useEffect(() => {
    async function prepare() {
      try {
        // Load any resources or data here
        await Promise.all([
          loadFonts(),
          checkAuthSession(),
          initializeAccessibility(),
          // Add any other initialization here
        ]);

        // Artificially delay for 1 second to simulate a slow loading experience
        await new Promise(resolve => setTimeout(resolve, 1000));
      } catch (e) {
        console.warn('App initialization error:', e);
        
        // Log initialization error
        ErrorLogger.logError(e as Error, {
          context: 'App Initialization',
          component: 'App.tsx',
        }, 'high');
      } finally {
        setAppIsReady(true);
        // Hide the splash screen
        await SplashScreen.hideAsync();
        
        // Announce app ready state to screen readers
        if (screenReaderEnabled) {
          AccessibilityHelper.announce('Nano-Banana App is ready. Fashion try-on experience loaded.', { priority: 'high' });
        }
      }
    }

    prepare();
  }, [screenReaderEnabled]);

  const loadFonts = async () => {
    try {
      // Load custom fonts if needed
      // await Font.loadAsync({
      //   'custom-font': require('./assets/fonts/CustomFont.ttf'),
      // });
      console.log('Fonts loaded');
    } catch (error) {
      console.warn('Font loading error:', error);
    }
  };

  const initializeAccessibility = async () => {
    try {
      // Check accessibility preferences
      const [isScreenReaderEnabled, isReduceMotionEnabled] = await Promise.all([
        AccessibilityHelper.isScreenReaderEnabled(),
        AccessibilityHelper.isReduceMotionEnabled()
      ]);
      
      setScreenReaderEnabled(isScreenReaderEnabled);
      setReduceMotionEnabled(isReduceMotionEnabled);
      
      // Listen for accessibility changes
      const screenReaderListener = AccessibilityInfo.addEventListener(
        'screenReaderChanged',
        setScreenReaderEnabled
      );
      
      const reduceMotionListener = AccessibilityInfo.addEventListener(
        'reduceMotionChanged', 
        setReduceMotionEnabled
      );
      
      console.log('Accessibility initialized:', {
        screenReader: isScreenReaderEnabled,
        reduceMotion: isReduceMotionEnabled
      });
      
      return () => {
        screenReaderListener?.remove();
        reduceMotionListener?.remove();
      };
    } catch (error) {
      console.warn('Accessibility initialization error:', error);
    }
  };

  const checkAuthSession = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      setInitialSession(session);
      
      // Listen for auth changes
      supabase.auth.onAuthStateChange((event, session) => {
        console.log('Auth state changed:', event, session);
        setInitialSession(session);
        
        // Set user ID for error logging
        if (session?.user?.id) {
          ErrorLogger.setUserId(session.user.id);
        }
      });
    } catch (error) {
      console.warn('Auth session check error:', error);
      
      // Log auth error
      ErrorLogger.logError(error as Error, {
        context: 'Auth Session Check',
        component: 'App.tsx',
      }, 'medium');
    }
  };

  if (!appIsReady) {
    return null;
  }

  return (
    <GlobalErrorBoundary context="App Root">
      <OfflineHandler
        showOfflineBanner={true}
        retryOnReconnect={true}
        onNetworkChange={(isConnected) => {
          if (isConnected) {
            // Sync any pending error logs when reconnected
            ErrorLogger.syncPendingErrors();
          }
        }}
      >
        <StatusBar style="auto" />
        <RootNavigator />
        <Toast config={errorToastConfig} />
      </OfflineHandler>
    </GlobalErrorBoundary>
  );
}