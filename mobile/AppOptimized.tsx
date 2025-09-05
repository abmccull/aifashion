import React, { useEffect, useState, Suspense } from 'react';
import { StatusBar } from 'expo-status-bar';
import { LogBox, Platform, AccessibilityInfo } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import Toast from 'react-native-toast-message';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavigationContainer } from '@react-navigation/native';
import * as Linking from 'expo-linking';

// Optimized imports
import RootNavigator from './src/navigation/RootNavigator';
import { supabase } from './src/services/supabase';
import { 
  GlobalErrorBoundary, 
  OfflineHandler, 
  errorToastConfig, 
  setupGlobalErrorHandlers,
  ErrorLogger
} from './src/components/ErrorBoundary';

// Advanced service imports
import { useAppStore } from './src/store';
import { queryClient } from './src/store/queryClient';
import { offlineManager } from './src/services/offlineManager';
import { notificationManager } from './src/services/notificationManager';
import { deepLinkManager, deepLinkConfig } from './src/services/deepLinkManager';
import { biometricAuth } from './src/services/biometricAuth';
import { bundleOptimizer } from './src/utils/bundleOptimizer';
import { performanceMonitor } from './src/utils/performanceMonitor';

// Theme provider
import { ThemeProvider } from './src/theme/ThemeProvider';

// Ignore specific warnings for development
LogBox.ignoreLogs([
  'Non-serializable values were found in the navigation state',
  'Warning: componentWillReceiveProps has been renamed',
  'VirtualizedLists should never be nested',
  'Setting a timer for a long period of time'
]);

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

// Setup global error handlers on app start
setupGlobalErrorHandlers();

export default function App() {
  const [appIsReady, setAppIsReady] = useState(false);
  const [initialSession, setInitialSession] = useState(null);
  const [navigationRef, setNavigationRef] = useState<any>(null);
  
  // App store state
  const { 
    setUser, 
    setAuthLoading, 
    updateSettings, 
    isDarkMode 
  } = useAppStore();

  useEffect(() => {
    async function prepare() {
      try {
        const startTime = performance.now();
        
        // Initialize all services in parallel for better performance
        await Promise.allSettled([
          // Core initialization
          loadFonts(),
          initializeServices(),
          checkAuthSession(),
          // Preload critical chunks
          bundleOptimizer.preloadCriticalChunks(),
        ]);

        // Record app startup time
        const initTime = performance.now() - startTime;
        performanceMonitor.recordMetric('app_startup_time', initTime);
        
        console.log(`App initialized in ${initTime.toFixed(2)}ms`);

        // Delay for smooth UX
        await new Promise(resolve => setTimeout(resolve, 500));
        
      } catch (e) {
        console.warn('App initialization error:', e);
        
        // Log initialization error
        ErrorLogger.logError(e as Error, {
          context: 'App Initialization',
          component: 'App.tsx',
        }, 'high');
      } finally {
        setAppIsReady(true);
        await SplashScreen.hideAsync();
        
        // Start post-initialization tasks
        setTimeout(postInitializationTasks, 1000);
      }
    }

    prepare();
  }, []);

  const loadFonts = async () => {
    const stopTiming = performanceMonitor.startTiming('font_loading');
    
    try {
      // Load custom fonts if needed
      // await Font.loadAsync({
      //   'custom-font': require('./assets/fonts/CustomFont.ttf'),
      // });
      console.log('Fonts loaded');
    } catch (error) {
      console.warn('Font loading error:', error);
    } finally {
      stopTiming();
    }
  };

  const initializeServices = async () => {
    const stopTiming = performanceMonitor.startTiming('services_initialization');
    
    try {
      // Initialize services in parallel
      await Promise.allSettled([
        // Critical services first
        offlineManager.initialize?.() || Promise.resolve(),
        performanceMonitor.initialize?.() || Promise.resolve(),
        
        // Secondary services
        notificationManager.initialize(),
        biometricAuth.initialize(),
      ]);
      
      console.log('Services initialized successfully');
    } catch (error) {
      console.error('Service initialization error:', error);
    } finally {
      stopTiming();
    }
  };

  const checkAuthSession = async () => {
    const stopTiming = performanceMonitor.startTiming('auth_session_check');
    
    try {
      setAuthLoading(true);
      
      const { data: { session } } = await supabase.auth.getSession();
      setInitialSession(session);
      
      if (session?.user) {
        // Set user in app store
        setUser({
          id: session.user.id,
          email: session.user.email || '',
          profile: session.user.user_metadata
        });
        
        // Set user ID for error logging
        ErrorLogger.setUserId(session.user.id);
        
        // Prefetch user data
        await queryClient.prefetchQuery({
          queryKey: ['user', 'profile', session.user.id],
          staleTime: 5 * 60 * 1000
        });
      }
      
      // Listen for auth changes
      supabase.auth.onAuthStateChange(async (event, session) => {
        console.log('Auth state changed:', event);
        
        if (session?.user) {
          setUser({
            id: session.user.id,
            email: session.user.email || '',
            profile: session.user.user_metadata
          });
          ErrorLogger.setUserId(session.user.id);
        } else {
          setUser(null);
          queryClient.clear(); // Clear cache on logout
        }
        
        setAuthLoading(false);
      });
      
    } catch (error) {
      console.warn('Auth session check error:', error);
      
      ErrorLogger.logError(error as Error, {
        context: 'Auth Session Check',
        component: 'App.tsx',
      }, 'medium');
    } finally {
      setAuthLoading(false);
      stopTiming();
    }
  };

  const postInitializationTasks = async () => {
    try {
      // Tasks that can happen after the app is visible
      
      // Process any pending deep links
      if (navigationRef) {
        await deepLinkManager.processPendingLink();
      }
      
      // Cleanup old analytics data
      bundleOptimizer.clearOldAnalytics();
      performanceMonitor.saveMetrics();
      
      // Sync offline data if online
      if (offlineManager.isDeviceOnline()) {
        await offlineManager.forceSyncAll();
      }
      
      console.log('Post-initialization tasks completed');
    } catch (error) {
      console.warn('Post-initialization tasks error:', error);
    }
  };

  // Navigation state change handler
  const handleNavigationStateChange = (state: any) => {
    const currentRoute = state?.routes?.[state.index];
    const screenName = currentRoute?.name || 'Unknown';
    
    // Record screen transition
    const previousScreen = performanceMonitor.currentScreen || 'App';
    const transitionTime = performance.now() - (performanceMonitor.lastNavigationTime || 0);
    
    performanceMonitor.recordScreenTransition(previousScreen, screenName, transitionTime);
    performanceMonitor.currentScreen = screenName;
    performanceMonitor.lastNavigationTime = performance.now();
    
    // Update app state
    useAppStore.getState().setActiveScreen(screenName);
  };

  // Navigation ready handler
  const handleNavigationReady = () => {
    // Initialize deep linking
    deepLinkManager.initialize(navigationRef);
    
    console.log('Navigation ready, deep linking initialized');
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      // Cleanup services
      offlineManager.destroy?.();
      notificationManager.destroy?.();
      deepLinkManager.destroy?.();
      biometricAuth.destroy?.();
      performanceMonitor.destroy?.();
      
      console.log('App cleanup completed');
    };
  }, []);

  if (!appIsReady) {
    return null;
  }

  const linking = {
    prefixes: deepLinkConfig.prefixes,
    config: deepLinkConfig.config,
  };

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <GlobalErrorBoundary context="App Root">
          <OfflineHandler
            showOfflineBanner={true}
            retryOnReconnect={true}
            onNetworkChange={async (isConnected) => {
              if (isConnected) {
                // Sync pending operations and errors
                await Promise.allSettled([
                  ErrorLogger.syncPendingErrors(),
                  offlineManager.forceSyncAll(),
                  queryClient.resumePausedMutations()
                ]);
                
                console.log('Network reconnected, sync completed');
              } else {
                // Pause queries when offline
                queryClient.pauseQueries();
                console.log('Network disconnected, queries paused');
              }
            }}
          >
            <StatusBar style={isDarkMode ? "light" : "dark"} />
            
            <NavigationContainer
              ref={(ref) => {
                setNavigationRef(ref);
                if (ref) {
                  (navigationRef as any) = ref;
                }
              }}
              linking={linking}
              onStateChange={handleNavigationStateChange}
              onReady={handleNavigationReady}
              fallback={<SplashScreen />}
            >
              <Suspense fallback={<SplashScreen />}>
                <RootNavigator />
              </Suspense>
            </NavigationContainer>
            
            <Toast config={errorToastConfig} />
          </OfflineHandler>
        </GlobalErrorBoundary>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

// Performance-enhanced splash screen component
const SplashScreen = React.memo(() => {
  return (
    <div style={{
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: '#ffffff'
    }}>
      {/* Your splash screen content */}
    </div>
  );
});