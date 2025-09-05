import React, { Component, ReactNode, ErrorInfo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COLORS } from '@/constants';
import { ErrorLogger } from '@/services/errorLogger';
import NetInfo from '@react-native-community/netinfo';

interface Props {
  children: ReactNode;
  fallback?: React.ComponentType<ErrorFallbackProps>;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  context?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  isOnline: boolean;
  retryCount: number;
}

export interface ErrorFallbackProps {
  error: Error | null;
  errorInfo: ErrorInfo | null;
  onRetry: () => void;
  onRestart: () => void;
  isOnline: boolean;
  retryCount: number;
  context?: string;
}

export class GlobalErrorBoundary extends Component<Props, State> {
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

    // Log error with context
    ErrorLogger.logError(error, {
      errorInfo,
      context: this.props.context || 'GlobalErrorBoundary',
      component: 'GlobalErrorBoundary',
      isOnline: this.state.isOnline,
      retryCount: this.state.retryCount,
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

  handleRestart = () => {
    // Reset all error state and restart the app
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      retryCount: 0,
    });

    // Force app restart by clearing all state
    if (__DEV__) {
      console.log('App restart requested');
    }
    
    // Provide haptic feedback for restart
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  render() {
    if (this.state.hasError) {
      const FallbackComponent = this.props.fallback || DefaultErrorFallback;
      return (
        <FallbackComponent
          error={this.state.error}
          errorInfo={this.state.errorInfo}
          onRetry={this.handleRetry}
          onRestart={this.handleRestart}
          isOnline={this.state.isOnline}
          retryCount={this.state.retryCount}
          context={this.props.context}
        />
      );
    }

    return this.props.children;
  }
}

// Default error fallback component
const DefaultErrorFallback: React.FC<ErrorFallbackProps> = ({
  error,
  errorInfo,
  onRetry,
  onRestart,
  isOnline,
  retryCount,
  context,
}) => {
  const { width } = Dimensions.get('window');
  const isTablet = width > 768;

  const getErrorMessage = () => {
    if (!isOnline) {
      return "You're currently offline. Please check your internet connection and try again.";
    }
    
    if (retryCount >= 3) {
      return "Multiple attempts have failed. The app may need to be restarted.";
    }

    return error?.message || "An unexpected error occurred. We're working to fix this issue.";
  };

  const getErrorTitle = () => {
    if (!isOnline) {
      return "No Internet Connection";
    }
    
    if (retryCount >= 3) {
      return "Persistent Error";
    }

    return "Oops! Something went wrong";
  };

  const getErrorIcon = () => {
    if (!isOnline) {
      return "wifi-off";
    }
    
    if (retryCount >= 3) {
      return "alert-circle";
    }

    return "sad-outline";
  };

  return (
    <View style={[styles.container, isTablet && styles.tabletContainer]}>
      <ScrollView
        contentContainerStyle={[styles.content, isTablet && styles.tabletContent]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.iconContainer}>
          <Ionicons 
            name={getErrorIcon()} 
            size={isTablet ? 80 : 64} 
            color={COLORS.error[500]} 
          />
        </View>
        
        <Text style={[styles.title, isTablet && styles.tabletTitle]}>
          {getErrorTitle()}
        </Text>
        
        <Text style={[styles.message, isTablet && styles.tabletMessage]}>
          {getErrorMessage()}
        </Text>

        {context && (
          <Text style={styles.contextText}>
            Context: {context}
          </Text>
        )}

        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={[styles.button, styles.retryButton]}
            onPress={onRetry}
            activeOpacity={0.8}
          >
            <Ionicons name="refresh" size={20} color="#fff" />
            <Text style={styles.buttonText}>Try Again</Text>
          </TouchableOpacity>

          {retryCount >= 2 && (
            <TouchableOpacity 
              style={[styles.button, styles.restartButton]}
              onPress={onRestart}
              activeOpacity={0.8}
            >
              <Ionicons name="reload" size={20} color="#fff" />
              <Text style={styles.buttonText}>Restart App</Text>
            </TouchableOpacity>
          )}
        </View>

        {__DEV__ && error && (
          <View style={styles.debugContainer}>
            <Text style={styles.debugTitle}>Debug Information:</Text>
            <ScrollView style={styles.debugScroll} horizontal>
              <Text style={styles.debugText}>
                {error.stack || error.message}
              </Text>
            </ScrollView>
            {errorInfo && (
              <ScrollView style={styles.debugScroll} horizontal>
                <Text style={styles.debugText}>
                  {errorInfo.componentStack}
                </Text>
              </ScrollView>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.neutral[50],
  },
  tabletContainer: {
    paddingHorizontal: 80,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 48,
  },
  tabletContent: {
    paddingHorizontal: 64,
    paddingVertical: 80,
  },
  iconContainer: {
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.neutral[900],
    textAlign: 'center',
    marginBottom: 16,
  },
  tabletTitle: {
    fontSize: 32,
    marginBottom: 24,
  },
  message: {
    fontSize: 16,
    color: COLORS.neutral[600],
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 24,
    maxWidth: 400,
  },
  tabletMessage: {
    fontSize: 18,
    marginBottom: 32,
    maxWidth: 500,
  },
  contextText: {
    fontSize: 12,
    color: COLORS.neutral[400],
    textAlign: 'center',
    marginBottom: 24,
    fontFamily: 'monospace',
  },
  buttonContainer: {
    flexDirection: 'column',
    gap: 12,
    width: '100%',
    maxWidth: 280,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  retryButton: {
    backgroundColor: COLORS.primary[500],
  },
  restartButton: {
    backgroundColor: COLORS.error[500],
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  debugContainer: {
    marginTop: 32,
    padding: 16,
    backgroundColor: COLORS.neutral[100],
    borderRadius: 8,
    width: '100%',
  },
  debugTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.neutral[700],
    marginBottom: 8,
  },
  debugScroll: {
    maxHeight: 120,
    marginBottom: 8,
  },
  debugText: {
    fontSize: 12,
    color: COLORS.neutral[600],
    fontFamily: 'monospace',
    lineHeight: 16,
  },
});

export default GlobalErrorBoundary;