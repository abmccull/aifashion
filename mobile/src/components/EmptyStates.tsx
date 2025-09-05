import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withSequence,
  withTiming,
  interpolate,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { LoadingFashion } from './LoadingFashion';

const { width } = Dimensions.get('window');

interface BaseEmptyStateProps {
  title: string;
  subtitle: string;
  icon?: keyof typeof Ionicons.glyphMap;
  actionText?: string;
  onAction?: () => void;
  animation?: 'bounce' | 'pulse' | 'float' | 'none';
}

// Base empty state component
const BaseEmptyState: React.FC<BaseEmptyStateProps> = ({
  title,
  subtitle,
  icon,
  actionText,
  onAction,
  animation = 'bounce',
}) => {
  const animationValue = useSharedValue(1);
  const floatValue = useSharedValue(0);

  React.useEffect(() => {
    if (animation === 'bounce') {
      animationValue.value = withRepeat(
        withSequence(
          withSpring(1.1, { damping: 8, stiffness: 100 }),
          withSpring(1, { damping: 8, stiffness: 100 })
        ),
        -1,
        false
      );
    } else if (animation === 'pulse') {
      animationValue.value = withRepeat(
        withSequence(
          withTiming(1.05, { duration: 1000 }),
          withTiming(1, { duration: 1000 })
        ),
        -1,
        false
      );
    } else if (animation === 'float') {
      floatValue.value = withRepeat(
        withSequence(
          withTiming(-8, { duration: 2000 }),
          withTiming(0, { duration: 2000 })
        ),
        -1,
        false
      );
    }
  }, [animation]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: animation === 'bounce' || animation === 'pulse' ? animationValue.value : 1 },
      { translateY: animation === 'float' ? floatValue.value : 0 },
    ],
  }));

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.iconContainer, animatedStyle]}>
        {icon && (
          <View style={styles.iconBackground}>
            <Ionicons name={icon} size={64} color={theme.colors.primary[500]} />
          </View>
        )}
      </Animated.View>
      
      <View style={styles.textContainer}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      {actionText && onAction && (
        <TouchableOpacity style={styles.actionButton} onPress={onAction}>
          <LinearGradient
            colors={[theme.colors.primary[500], theme.colors.primary[600]]}
            style={styles.actionGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Text style={styles.actionText}>{actionText}</Text>
          </LinearGradient>
        </TouchableOpacity>
      )}
    </View>
  );
};

// Fashion-specific empty states
export const EmptyWardrobe: React.FC<{
  onAddItem?: () => void;
}> = ({ onAddItem }) => (
  <BaseEmptyState
    title="Your Wardrobe Awaits"
    subtitle="Start building your digital closet by trying on your first outfit"
    icon="shirt-outline"
    actionText="Try On First Outfit"
    onAction={onAddItem}
    animation="float"
  />
);

export const EmptyLooks: React.FC<{
  onCreateLook?: () => void;
}> = ({ onCreateLook }) => (
  <BaseEmptyState
    title="No Saved Looks Yet"
    subtitle="Create and save your favorite outfit combinations to find them easily later"
    icon="heart-outline"
    actionText="Create Your First Look"
    onAction={onCreateLook}
    animation="pulse"
  />
);

export const EmptyHistory: React.FC<{
  onTryOutfit?: () => void;
}> = ({ onTryOutfit }) => (
  <BaseEmptyState
    title="No Try-On History"
    subtitle="Your outfit experiments will appear here. Start exploring different styles!"
    icon="time-outline"
    actionText="Try An Outfit"
    onAction={onTryOutfit}
    animation="bounce"
  />
);

export const EmptySearch: React.FC<{
  searchTerm: string;
  onClearSearch?: () => void;
}> = ({ searchTerm, onClearSearch }) => (
  <BaseEmptyState
    title="No Results Found"
    subtitle={`We couldn't find any items matching "${searchTerm}". Try adjusting your search or filters.`}
    icon="search-outline"
    actionText="Clear Search"
    onAction={onClearSearch}
    animation="none"
  />
);

export const EmptyCategory: React.FC<{
  category: string;
  onBrowseAll?: () => void;
}> = ({ category, onBrowseAll }) => (
  <BaseEmptyState
    title={`No ${category} Items`}
    subtitle={`You haven't added any ${category.toLowerCase()} items yet. Explore other categories or add new items.`}
    icon="albums-outline"
    actionText="Browse All Categories"
    onAction={onBrowseAll}
    animation="pulse"
  />
);

// Error states
interface BaseErrorStateProps {
  title: string;
  subtitle: string;
  icon?: keyof typeof Ionicons.glyphMap;
  primaryAction?: {
    text: string;
    onPress: () => void;
  };
  secondaryAction?: {
    text: string;
    onPress: () => void;
  };
  type?: 'error' | 'warning' | 'info';
}

const BaseErrorState: React.FC<BaseErrorStateProps> = ({
  title,
  subtitle,
  icon,
  primaryAction,
  secondaryAction,
  type = 'error',
}) => {
  const shakeValue = useSharedValue(0);

  React.useEffect(() => {
    if (type === 'error') {
      // Subtle shake animation for errors
      shakeValue.value = withSequence(
        withTiming(-2, { duration: 50 }),
        withTiming(2, { duration: 50 }),
        withTiming(-1, { duration: 50 }),
        withTiming(1, { duration: 50 }),
        withTiming(0, { duration: 50 })
      );
    }
  }, [type]);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeValue.value }],
  }));

  const getIconColor = () => {
    switch (type) {
      case 'error': return theme.colors.error;
      case 'warning': return theme.colors.warning;
      case 'info': return theme.colors.info;
      default: return theme.colors.error;
    }
  };

  return (
    <Animated.View style={[styles.container, shakeStyle]}>
      <View style={styles.iconContainer}>
        {icon && (
          <View style={[styles.iconBackground, { backgroundColor: `${getIconColor()}15` }]}>
            <Ionicons name={icon} size={64} color={getIconColor()} />
          </View>
        )}
      </View>
      
      <View style={styles.textContainer}>
        <Text style={[styles.title, { color: getIconColor() }]}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      <View style={styles.actionsContainer}>
        {primaryAction && (
          <TouchableOpacity 
            style={[styles.actionButton, { backgroundColor: getIconColor() }]} 
            onPress={primaryAction.onPress}
          >
            <Text style={styles.actionText}>{primaryAction.text}</Text>
          </TouchableOpacity>
        )}
        
        {secondaryAction && (
          <TouchableOpacity 
            style={styles.secondaryActionButton}
            onPress={secondaryAction.onPress}
          >
            <Text style={[styles.secondaryActionText, { color: getIconColor() }]}>
              {secondaryAction.text}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
};

// Specific error states
export const NetworkError: React.FC<{
  onRetry?: () => void;
  onGoOffline?: () => void;
}> = ({ onRetry, onGoOffline }) => (
  <BaseErrorState
    title="Connection Lost"
    subtitle="Please check your internet connection and try again. Some features may be available offline."
    icon="wifi-outline"
    primaryAction={onRetry ? { text: 'Try Again', onPress: onRetry } : undefined}
    secondaryAction={onGoOffline ? { text: 'Go Offline', onPress: onGoOffline } : undefined}
    type="error"
  />
);

export const CameraError: React.FC<{
  onRetry?: () => void;
  onSettings?: () => void;
}> = ({ onRetry, onSettings }) => (
  <BaseErrorState
    title="Camera Unavailable"
    subtitle="We need camera access to help you try on outfits. Please allow camera permissions in your settings."
    icon="camera-outline"
    primaryAction={onSettings ? { text: 'Open Settings', onPress: onSettings } : undefined}
    secondaryAction={onRetry ? { text: 'Try Again', onPress: onRetry } : undefined}
    type="warning"
  />
);

export const ProcessingError: React.FC<{
  onRetry?: () => void;
  onSupport?: () => void;
}> = ({ onRetry, onSupport }) => (
  <BaseErrorState
    title="Processing Failed"
    subtitle="We couldn't process your try-on request. This might be due to lighting or image quality."
    icon="alert-circle-outline"
    primaryAction={onRetry ? { text: 'Try Again', onPress: onRetry } : undefined}
    secondaryAction={onSupport ? { text: 'Contact Support', onPress: onSupport } : undefined}
    type="error"
  />
);

export const PaymentError: React.FC<{
  onRetry?: () => void;
  onContactSupport?: () => void;
}> = ({ onRetry, onContactSupport }) => (
  <BaseErrorState
    title="Payment Failed"
    subtitle="We couldn't process your payment. Please check your payment method and try again."
    icon="card-outline"
    primaryAction={onRetry ? { text: 'Try Again', onPress: onRetry } : undefined}
    secondaryAction={onContactSupport ? { text: 'Contact Support', onPress: onContactSupport } : undefined}
    type="error"
  />
);

// Loading states with empty state styling
export const LoadingState: React.FC<{
  title?: string;
  subtitle?: string;
  size?: 'small' | 'medium' | 'large';
}> = ({ 
  title = "Getting things ready...", 
  subtitle = "This will just take a moment",
  size = "medium" 
}) => (
  <View style={styles.container}>
    <View style={styles.iconContainer}>
      <LoadingFashion size={size} />
    </View>
    
    <View style={styles.textContainer}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  </View>
);

// Maintenance state
export const MaintenanceState: React.FC<{
  onCheckStatus?: () => void;
}> = ({ onCheckStatus }) => (
  <BaseErrorState
    title="Under Maintenance"
    subtitle="We're making StyleTryOn even better! The app will be back online shortly."
    icon="construct-outline"
    primaryAction={onCheckStatus ? { text: 'Check Status', onPress: onCheckStatus } : undefined}
    type="info"
  />
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing['3xl'],
    minHeight: 300,
  },
  iconContainer: {
    marginBottom: theme.spacing['2xl'],
  },
  iconBackground: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: `${theme.colors.primary[500]}15`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textContainer: {
    alignItems: 'center',
    marginBottom: theme.spacing['2xl'],
  },
  title: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    textAlign: 'center',
    marginBottom: theme.spacing.base,
    lineHeight: theme.typography.lineHeights.tight * theme.typography.fontSizes['2xl'],
  },
  subtitle: {
    fontSize: theme.typography.fontSizes.lg,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.lg,
    maxWidth: width * 0.8,
  },
  actionsContainer: {
    alignItems: 'center',
    gap: theme.spacing.base,
    width: '100%',
  },
  actionButton: {
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing['2xl'],
    borderRadius: theme.radius.xl,
    minWidth: 200,
    ...theme.shadows.md,
  },
  actionGradient: {
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing['2xl'],
    borderRadius: theme.radius.xl,
    alignItems: 'center',
    minWidth: 200,
  },
  actionText: {
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
    textAlign: 'center',
  },
  secondaryActionButton: {
    paddingVertical: theme.spacing.base,
    paddingHorizontal: theme.spacing.lg,
  },
  secondaryActionText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.medium,
    textAlign: 'center',
  },
});

export default {
  EmptyWardrobe,
  EmptyLooks,
  EmptyHistory,
  EmptySearch,
  EmptyCategory,
  NetworkError,
  CameraError,
  ProcessingError,
  PaymentError,
  LoadingState,
  MaintenanceState,
};