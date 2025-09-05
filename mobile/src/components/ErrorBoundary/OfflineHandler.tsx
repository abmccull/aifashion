import React, { useEffect, useState, ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import * as Haptics from 'expo-haptics';
import { COLORS } from '@/constants';
import { ErrorLogger } from '@/services/errorLogger';
import { showNetworkErrorToast, showSuccessToast } from './ErrorToast';

interface Props {
  children: ReactNode;
  onNetworkChange?: (isConnected: boolean) => void;
  showOfflineBanner?: boolean;
  retryOnReconnect?: boolean;
}

interface NetworkState {
  isConnected: boolean;
  isInternetReachable: boolean;
  type: string;
  isWifiEnabled: boolean;
}

export const OfflineHandler: React.FC<Props> = ({
  children,
  onNetworkChange,
  showOfflineBanner = true,
  retryOnReconnect = true,
}) => {
  const [networkState, setNetworkState] = useState<NetworkState>({
    isConnected: true,
    isInternetReachable: true,
    type: 'unknown',
    isWifiEnabled: false,
  });
  
  const [wasOffline, setWasOffline] = useState(false);
  const [bannerAnimation] = useState(new Animated.Value(0));
  const [retryCallbacks, setRetryCallbacks] = useState<(() => void)[]>([]);

  useEffect(() => {
    // Subscribe to network state updates
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      const newState: NetworkState = {
        isConnected: state.isConnected ?? false,
        isInternetReachable: state.isInternetReachable ?? false,
        type: state.type,
        isWifiEnabled: state.type === 'wifi',
      };

      const wasConnected = networkState.isConnected;
      const isNowConnected = newState.isConnected;

      setNetworkState(newState);

      // Handle connection state changes
      if (!wasConnected && isNowConnected) {
        handleReconnection();
      } else if (wasConnected && !isNowConnected) {
        handleDisconnection();
      }

      // Notify parent component
      onNetworkChange?.(isNowConnected);
    });

    // Check initial network state
    NetInfo.fetch().then((state: NetInfoState) => {
      setNetworkState({
        isConnected: state.isConnected ?? false,
        isInternetReachable: state.isInternetReachable ?? false,
        type: state.type,
        isWifiEnabled: state.type === 'wifi',
      });
    });

    return unsubscribe;
  }, [networkState.isConnected, onNetworkChange]);

  const handleDisconnection = () => {
    setWasOffline(true);
    
    // Log offline event
    ErrorLogger.logError(new Error('Network disconnected'), {
      context: 'OfflineHandler',
      customData: {
        networkType: networkState.type,
        wasWifiEnabled: networkState.isWifiEnabled,
      },
    }, 'low');

    // Provide haptic feedback
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

    // Show offline banner with animation
    if (showOfflineBanner) {
      Animated.timing(bannerAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }

    // Show network error toast
    showNetworkErrorToast(() => {
      // Retry network check
      NetInfo.refresh();
    });
  };

  const handleReconnection = () => {
    // Log reconnection event
    ErrorLogger.logError(new Error('Network reconnected'), {
      context: 'OfflineHandler',
      customData: {
        networkType: networkState.type,
        wasOffline: wasOffline,
        retryCallbackCount: retryCallbacks.length,
      },
    }, 'low');

    // Provide haptic feedback
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    // Hide offline banner
    if (showOfflineBanner) {
      Animated.timing(bannerAnimation, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }

    // Show reconnection success message
    if (wasOffline) {
      showSuccessToast(
        'Back Online',
        'Internet connection restored',
        2000
      );
    }

    // Execute retry callbacks if enabled
    if (retryOnReconnect && retryCallbacks.length > 0) {
      retryCallbacks.forEach(callback => {
        try {
          callback();
        } catch (error) {
          ErrorLogger.logError(error as Error, {
            context: 'OfflineHandler - Retry Callback',
          });
        }
      });
      setRetryCallbacks([]);
    }

    setWasOffline(false);
  };

  const addRetryCallback = (callback: () => void) => {
    setRetryCallbacks(prev => [...prev, callback]);
  };

  const removeRetryCallback = (callback: () => void) => {
    setRetryCallbacks(prev => prev.filter(cb => cb !== callback));
  };

  const handleManualRetry = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    // Refresh network state
    const state = await NetInfo.refresh();
    
    if (state.isConnected) {
      handleReconnection();
    } else {
      // Still offline, provide feedback
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      showNetworkErrorToast(() => handleManualRetry());
    }
  };

  const getNetworkTypeIcon = () => {
    switch (networkState.type) {
      case 'wifi':
        return 'wifi';
      case 'cellular':
        return 'cellular';
      case 'ethernet':
        return 'ethernet';
      default:
        return 'wifi-off';
    }
  };

  const getNetworkMessage = () => {
    if (!networkState.isConnected) {
      return 'No internet connection';
    }
    
    if (!networkState.isInternetReachable) {
      return 'Connected but no internet access';
    }

    return `Connected via ${networkState.type}`;
  };

  const { width } = Dimensions.get('window');
  const bannerHeight = 60;

  return (
    <View style={styles.container}>
      {showOfflineBanner && (
        <Animated.View
          style={[
            styles.offlineBanner,
            {
              transform: [{
                translateY: bannerAnimation.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-bannerHeight, 0],
                }),
              }],
              opacity: bannerAnimation,
            },
          ]}
        >
          <View style={styles.bannerContent}>
            <View style={styles.bannerLeft}>
              <Ionicons 
                name={getNetworkTypeIcon() as any} 
                size={20} 
                color={COLORS.neutral[100]} 
              />
              <Text style={styles.bannerText}>
                {getNetworkMessage()}
              </Text>
            </View>
            
            {!networkState.isConnected && (
              <TouchableOpacity 
                style={styles.retryButton}
                onPress={handleManualRetry}
                activeOpacity={0.7}
              >
                <Ionicons name="refresh" size={16} color={COLORS.neutral[800]} />
                <Text style={styles.retryButtonText}>Retry</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
      )}
      
      <View style={[styles.content, showOfflineBanner && !networkState.isConnected && styles.contentWithBanner]}>
        {React.cloneElement(children as React.ReactElement, {
          networkState,
          addRetryCallback,
          removeRetryCallback,
        })}
      </View>
    </View>
  );
};

// Higher-order component for offline-aware components
export function withOfflineHandling<T extends {}>(
  WrappedComponent: React.ComponentType<T & {
    isOnline?: boolean;
    networkState?: NetworkState;
    addRetryCallback?: (callback: () => void) => void;
    removeRetryCallback?: (callback: () => void) => void;
  }>
) {
  return function WithOfflineHandling(props: T) {
    const [networkState, setNetworkState] = useState<NetworkState>({
      isConnected: true,
      isInternetReachable: true,
      type: 'unknown',
      isWifiEnabled: false,
    });

    return (
      <OfflineHandler
        onNetworkChange={(isConnected) => {
          // Update network state for wrapped component
          setNetworkState(prev => ({
            ...prev,
            isConnected,
          }));
        }}
      >
        <WrappedComponent
          {...props}
          isOnline={networkState.isConnected}
          networkState={networkState}
        />
      </OfflineHandler>
    );
  };
}

// Hook for network state
export const useNetworkState = () => {
  const [networkState, setNetworkState] = useState<NetworkState>({
    isConnected: true,
    isInternetReachable: true,
    type: 'unknown',
    isWifiEnabled: false,
  });

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state: NetInfoState) => {
      setNetworkState({
        isConnected: state.isConnected ?? false,
        isInternetReachable: state.isInternetReachable ?? false,
        type: state.type,
        isWifiEnabled: state.type === 'wifi',
      });
    });

    NetInfo.fetch().then((state: NetInfoState) => {
      setNetworkState({
        isConnected: state.isConnected ?? false,
        isInternetReachable: state.isInternetReachable ?? false,
        type: state.type,
        isWifiEnabled: state.type === 'wifi',
      });
    });

    return unsubscribe;
  }, []);

  const refreshNetworkState = async () => {
    const state = await NetInfo.refresh();
    setNetworkState({
      isConnected: state.isConnected ?? false,
      isInternetReachable: state.isInternetReachable ?? false,
      type: state.type,
      isWifiEnabled: state.type === 'wifi',
    });
    return state.isConnected ?? false;
  };

  return {
    ...networkState,
    refreshNetworkState,
  };
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  
  offlineBanner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: COLORS.error[600],
    zIndex: 1000,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
  },
  
  bannerContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 20, // Account for status bar
  },
  
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  
  bannerText: {
    color: COLORS.neutral[100],
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 8,
  },
  
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.neutral[100],
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    gap: 4,
  },
  
  retryButtonText: {
    color: COLORS.neutral[800],
    fontSize: 12,
    fontWeight: '600',
  },
  
  content: {
    flex: 1,
  },
  
  contentWithBanner: {
    marginTop: 60, // Height of the banner
  },
});

export default OfflineHandler;