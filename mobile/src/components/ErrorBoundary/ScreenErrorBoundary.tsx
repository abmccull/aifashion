import React, { Component, ReactNode, ErrorInfo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { COLORS } from '@/constants';
import { ErrorLogger } from '@/services/errorLogger';
import NetInfo from '@react-native-community/netinfo';

interface Props {
  children: ReactNode;
  screenName: string;
  fallback?: React.ComponentType<ScreenErrorFallbackProps>;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  allowNavigation?: boolean;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  isOnline: boolean;
  retryCount: number;
}

export interface ScreenErrorFallbackProps {
  error: Error | null;
  errorInfo: ErrorInfo | null;
  screenName: string;
  onRetry: () => void;
  onGoHome: () => void;
  onGoBack: () => void;
  isOnline: boolean;
  retryCount: number;
  allowNavigation: boolean;
}

export class ScreenErrorBoundary extends Component<Props, State> {
  private unsubscribeNetInfo: (() => void) | null = null;

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      isOnline: true,
      retryCount: 0,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({
      error,
      errorInfo,
    });

    // Log error with screen context
    ErrorLogger.logError(error, {
      errorInfo,
      context: `Screen: ${this.props.screenName}`,
      component: 'ScreenErrorBoundary',
      isOnline: this.state.isOnline,
      retryCount: this.state.retryCount,
      customData: {
        screenName: this.props.screenName,
      },
    });

    // Call custom error handler if provided
    this.props.onError?.(error, errorInfo);

    // Provide haptic feedback on error
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }

  componentDidMount() {
    // Monitor network connectivity
    this.unsubscribeNetInfo = NetInfo.addEventListener(state => {
      this.setState({ isOnline: state.isConnected ?? true });
    });
  }

  componentWillUnmount() {
    this.unsubscribeNetInfo?.();
  }

  handleRetry = () => {
    this.setState(prevState => ({
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: prevState.retryCount + 1,
    }));

    // Provide haptic feedback for retry
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  handleGoHome = () => {
    // This will be handled by the wrapper component that has navigation access
    if (__DEV__) {
      console.log('Navigate to home requested from', this.props.screenName);
    }
  };

  handleGoBack = () => {
    // This will be handled by the wrapper component that has navigation access
    if (__DEV__) {
      console.log('Navigate back requested from', this.props.screenName);
    }
  };

  render() {
    if (this.state.hasError) {
      const FallbackComponent = this.props.fallback || DefaultScreenErrorFallback;
      return (
        <FallbackComponent
          error={this.state.error}
          errorInfo={this.state.errorInfo}
          screenName={this.props.screenName}
          onRetry={this.handleRetry}
          onGoHome={this.handleGoHome}
          onGoBack={this.handleGoBack}
          isOnline={this.state.isOnline}
          retryCount={this.state.retryCount}
          allowNavigation={this.props.allowNavigation ?? true}
        />
      );
    }

    return this.props.children;
  }
}

// Default screen error fallback component
const DefaultScreenErrorFallback: React.FC<ScreenErrorFallbackProps> = ({
  error,
  screenName,
  onRetry,
  onGoHome,
  onGoBack,
  isOnline,
  retryCount,
  allowNavigation,
}) => {
  const { width } = Dimensions.get('window');
  const isTablet = width > 768;

  const getErrorMessage = () => {
    if (!isOnline) {
      return "This feature requires an internet connection. Please check your network and try again.";
    }
    
    if (retryCount >= 2) {
      return "This screen is experiencing persistent issues. Try navigating elsewhere or restarting the app.";
    }

    // Screen-specific error messages
    const screenMessages: Record<string, string> = {
      Camera: "Camera functionality is currently unavailable. Please check camera permissions and try again.",
      TryOnResult: "Unable to process your try-on result. Please try capturing a new photo.",
      Wardrobe: "Unable to load your wardrobe. Please check your connection and try again.",
      MyLooks: "Unable to load your saved looks. Please try again in a moment.",
      Settings: "Settings screen encountered an error. Your settings are safe.",
      Paywall: "Unable to load subscription information. Please try again.",
      Preview: "Photo preview is not available. Please try taking a new photo.",
    };

    return screenMessages[screenName] || `The ${screenName} screen encountered an unexpected error.`;
  };

  const getErrorIcon = () => {
    if (!isOnline) {
      return "wifi-off";
    }
    
    const screenIcons: Record<string, string> = {
      Camera: "camera-off",
      TryOnResult: "image-off",
      Wardrobe: "shirt-off",
      MyLooks: "heart-off",
      Settings: "settings-off",
      Paywall: "card-off",
      Preview: "eye-off",
    };

    return screenIcons[screenName] || "alert-circle";
  };

  return (
    <View style={[styles.container, isTablet && styles.tabletContainer]}>
      <View style={[styles.content, isTablet && styles.tabletContent]}>
        <View style={styles.iconContainer}>
          <Ionicons 
            name={getErrorIcon() as any} 
            size={isTablet ? 64 : 48} 
            color={COLORS.error} 
          />
        </View>
        
        <Text style={[styles.title, isTablet && styles.tabletTitle]}>
          Oops! {screenName} Error
        </Text>
        
        <Text style={[styles.message, isTablet && styles.tabletMessage]}>
          {getErrorMessage()}
        </Text>

        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={[styles.button, styles.retryButton]}
            onPress={onRetry}
            activeOpacity={0.8}
          >
            <Ionicons name="refresh" size={20} color="#fff" />
            <Text style={styles.buttonText}>Try Again</Text>
          </TouchableOpacity>

          {allowNavigation && (
            <>
              <TouchableOpacity 
                style={[styles.button, styles.secondaryButton]}
                onPress={onGoBack}
                activeOpacity={0.8}
              >
                <Ionicons name="arrow-back" size={20} color={COLORS.primary[500]} />
                <Text style={[styles.buttonText, styles.secondaryButtonText]}>Go Back</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={[styles.button, styles.secondaryButton]}
                onPress={onGoHome}
                activeOpacity={0.8}
              >
                <Ionicons name="home" size={20} color={COLORS.primary[500]} />
                <Text style={[styles.buttonText, styles.secondaryButtonText]}>Home</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {__DEV__ && error && (
          <View style={styles.debugContainer}>
            <Text style={styles.debugText}>
              Screen: {screenName} | Retries: {retryCount}
            </Text>
            <Text style={styles.debugText} numberOfLines={3}>
              {error.message}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
};

// HOC to provide navigation context to the error boundary
export function withScreenErrorBoundary<T extends {}>(
  WrappedComponent: React.ComponentType<T>,
  screenName: string,
  options: {
    allowNavigation?: boolean;
    fallback?: React.ComponentType<ScreenErrorFallbackProps>;
    onError?: (error: Error, errorInfo: ErrorInfo) => void;
  } = {}
) {
  return function WithScreenErrorBoundary(props: T) {
    const navigation = useNavigation();

    const enhancedFallback: React.ComponentType<ScreenErrorFallbackProps> = (fallbackProps) => {
      const FallbackComponent = options.fallback || DefaultScreenErrorFallback;
      
      const handleGoHome = () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (navigation.canGoBack()) {
          navigation.navigate('Home' as never);
        } else {
          // If can't navigate, at least provide feedback
          if (__DEV__) {
            console.log('Cannot navigate to home from', screenName);
          }
        }
      };

      const handleGoBack = () => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          // Fallback to home if can't go back
          navigation.navigate('Home' as never);
        }
      };

      return (
        <FallbackComponent
          {...fallbackProps}
          onGoHome={handleGoHome}
          onGoBack={handleGoBack}
        />
      );
    };

    return (
      <ScreenErrorBoundary
        screenName={screenName}
        fallback={enhancedFallback}
        allowNavigation={options.allowNavigation}
        onError={options.onError}
      >
        <WrappedComponent {...props} />
      </ScreenErrorBoundary>
    );
  };
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    borderRadius: 10,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  buttonContainer: {
    flexDirection: 'column',
    gap: 10,
    maxWidth: 240,
    width: '100%',
  },
  buttonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
  },
  container: {
    backgroundColor: COLORS.neutral[50],
    flex: 1,
  },
  content: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  debugContainer: {
    backgroundColor: COLORS.neutral[100],
    borderRadius: 6,
    marginTop: 24,
    padding: 12,
    width: '100%',
  },
  debugText: {
    color: COLORS.neutral[600],
    fontFamily: 'monospace',
    fontSize: 11,
    marginBottom: 4,
  },
  iconContainer: {
    marginBottom: 20,
  },
  message: {
    color: COLORS.neutral[600],
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 24,
    maxWidth: 300,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: COLORS.primary[500],
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderColor: COLORS.primary[500],
    borderWidth: 1,
  },
  secondaryButtonText: {
    color: COLORS.primary[500],
  },
  tabletContainer: {
    paddingHorizontal: 40,
  },
  tabletContent: {
    paddingHorizontal: 48,
  },
  tabletMessage: {
    fontSize: 16,
    maxWidth: 400,
  },
  tabletTitle: {
    fontSize: 24,
    marginBottom: 16,
  },
  title: {
    color: COLORS.neutral[900],
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 12,
    textAlign: 'center',
  },
});

export default ScreenErrorBoundary;