import React, { useEffect, useRef } from 'react';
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
  withTiming,
  withRepeat,
  withSequence,
  withDelay,
  interpolate,
  Easing,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import LottieView from 'lottie-react-native';

import { theme } from '@/theme/theme';

const { width } = Dimensions.get('window');

// Enhanced Empty State Component
interface EmptyStateProps {
  type: 'wardrobe' | 'looks' | 'results' | 'network' | 'search' | 'favorites';
  title?: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
  showAnimation?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  type,
  title,
  description,
  actionText,
  onAction,
  showAnimation = true,
}) => {
  const fadeIn = useSharedValue(0);
  const slideUp = useSharedValue(30);
  const iconScale = useSharedValue(0);
  const buttonScale = useSharedValue(1);

  useEffect(() => {
    // Staggered entrance animation
    fadeIn.value = withDelay(200, withTiming(1, { duration: 600 }));
    slideUp.value = withDelay(300, withSpring(0, { damping: 15, stiffness: 120 }));
    iconScale.value = withDelay(500, withSpring(1, { damping: 15, stiffness: 150 }));
  }, []);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: fadeIn.value,
    transform: [{ translateY: slideUp.value }],
  }));

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  const handleActionPress = () => {
    buttonScale.value = withSequence(
      withTiming(0.95, { duration: 100 }),
      withSpring(1, { damping: 15, stiffness: 150 })
    );
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setTimeout(() => onAction?.(), 150);
  };

  const getEmptyStateConfig = () => {
    switch (type) {
      case 'wardrobe':
        return {
          icon: 'shirt-outline',
          defaultTitle: 'Your wardrobe is empty',
          defaultDescription: 'Add clothing items to start creating amazing outfits',
          defaultActionText: 'Add first item',
          color: theme.colors.primary[500],
          gradient: [theme.colors.primary[50], theme.colors.primary[25]],
        };
      case 'looks':
        return {
          icon: 'heart-outline',
          defaultTitle: 'No saved looks yet',
          defaultDescription: 'Try on some outfits and save your favorites here',
          defaultActionText: 'Start styling',
          color: theme.colors.secondary[500],
          gradient: [theme.colors.secondary[50], theme.colors.secondary[25]],
        };
      case 'results':
        return {
          icon: 'image-outline',
          defaultTitle: 'No try-on results',
          defaultDescription: 'Take a photo and try on outfits to see results here',
          defaultActionText: 'Take photo',
          color: theme.colors.accent.mint,
          gradient: [theme.colors.accent.mint + '20', theme.colors.accent.mint + '10'],
        };
      case 'network':
        return {
          icon: 'cloud-offline-outline',
          defaultTitle: 'No internet connection',
          defaultDescription: 'Check your connection and try again',
          defaultActionText: 'Retry',
          color: theme.colors.warning,
          gradient: [theme.colors.warning + '20', theme.colors.warning + '10'],
        };
      case 'search':
        return {
          icon: 'search-outline',
          defaultTitle: 'No results found',
          defaultDescription: 'Try adjusting your search terms or filters',
          defaultActionText: 'Clear filters',
          color: theme.colors.neutral[500],
          gradient: [theme.colors.neutral[100], theme.colors.neutral[50]],
        };
      case 'favorites':
        return {
          icon: 'heart-dislike-outline',
          defaultTitle: 'No favorites yet',
          defaultDescription: 'Heart items you love to find them easily later',
          defaultActionText: 'Browse styles',
          color: theme.colors.error,
          gradient: [theme.colors.error + '20', theme.colors.error + '10'],
        };
      default:
        return {
          icon: 'information-circle-outline',
          defaultTitle: 'Nothing here yet',
          defaultDescription: 'Content will appear here once available',
          defaultActionText: 'Get started',
          color: theme.colors.neutral[500],
          gradient: [theme.colors.neutral[100], theme.colors.neutral[50]],
        };
    }
  };

  const config = getEmptyStateConfig();

  return (
    <Animated.View style={[styles.emptyContainer, containerStyle]}>
      <LinearGradient
        colors={config.gradient}
        style={styles.emptyBackground}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        {/* Decorative elements */}
        <View style={styles.decorativeElements}>
          <FloatingElement color={config.color} delay={0} />
          <FloatingElement color={config.color} delay={300} />
          <FloatingElement color={config.color} delay={600} />
        </View>

        {/* Main icon */}
        <Animated.View style={[styles.emptyIconContainer, iconStyle]}>
          <View style={[styles.emptyIconBackground, { backgroundColor: config.color + '20' }]}>
            <Ionicons
              name={config.icon as keyof typeof Ionicons.glyphMap}
              size={64}
              color={config.color}
            />
          </View>
        </Animated.View>

        {/* Content */}
        <View style={styles.emptyContent}>
          <Text style={styles.emptyTitle}>
            {title || config.defaultTitle}
          </Text>
          <Text style={styles.emptyDescription}>
            {description || config.defaultDescription}
          </Text>

          {/* Action button */}
          {(onAction || actionText) && (
            <Animated.View style={buttonStyle}>
              <TouchableOpacity
                style={styles.emptyActionButton}
                onPress={handleActionPress}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={[config.color, config.color + 'CC']}
                  style={styles.emptyActionGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <Ionicons
                    name="add"
                    size={20}
                    color={theme.colors.neutral.white}
                    style={styles.actionIcon}
                  />
                  <Text style={styles.emptyActionText}>
                    {actionText || config.defaultActionText}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </Animated.View>
          )}
        </View>
      </LinearGradient>
    </Animated.View>
  );
};

// Floating decorative element
const FloatingElement: React.FC<{ color: string; delay: number }> = ({ color, delay }) => {
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0);

  useEffect(() => {
    opacity.value = withDelay(delay, withTiming(0.6, { duration: 800 }));
    scale.value = withDelay(delay, withSpring(1, { damping: 15, stiffness: 120 }));
    
    // Floating animation
    const animate = () => {
      translateY.value = withRepeat(
        withSequence(
          withTiming(-20, { duration: 2000, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 2000, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    };
    
    setTimeout(animate, delay + 1000);
  }, [delay]);

  const elementStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <Animated.View
      style={[
        styles.floatingElement,
        {
          backgroundColor: color + '40',
          top: Math.random() * 100,
          left: Math.random() * (width - 100),
        },
        elementStyle,
      ]}
    />
  );
};

// Enhanced Loading Components
interface LoadingSpinnerProps {
  size?: 'small' | 'medium' | 'large';
  color?: string;
  style?: any;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'medium',
  color = theme.colors.primary[500],
  style,
}) => {
  const rotation = useSharedValue(0);

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 1000, easing: Easing.linear }),
      -1,
      false
    );
  }, []);

  const spinnerStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const getSize = () => {
    switch (size) {
      case 'small':
        return 20;
      case 'large':
        return 40;
      default:
        return 28;
    }
  };

  return (
    <Animated.View style={[spinnerStyle, style]}>
      <Ionicons name="sync" size={getSize()} color={color} />
    </Animated.View>
  );
};

// Skeleton Loading Component
interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: any;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 20,
  borderRadius = theme.radius.sm,
  style,
}) => {
  const shimmer = useSharedValue(0);

  useEffect(() => {
    shimmer.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.sin) }),
      -1,
      false
    );
  }, []);

  const shimmerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(shimmer.value, [0, 0.5, 1], [0.3, 0.7, 0.3]),
  }));

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width,
          height,
          borderRadius,
          backgroundColor: theme.colors.neutral[200],
        },
        shimmerStyle,
        style,
      ]}
    />
  );
};

// Content Loading with Skeleton
export const ContentLoading: React.FC = () => {
  return (
    <View style={styles.contentLoading}>
      <View style={styles.skeletonRow}>
        <Skeleton width={60} height={60} borderRadius={theme.radius.lg} />
        <View style={styles.skeletonText}>
          <Skeleton width="80%" height={16} />
          <Skeleton width="60%" height={12} />
        </View>
      </View>
      <View style={styles.skeletonRow}>
        <Skeleton width={60} height={60} borderRadius={theme.radius.lg} />
        <View style={styles.skeletonText}>
          <Skeleton width="90%" height={16} />
          <Skeleton width="50%" height={12} />
        </View>
      </View>
      <View style={styles.skeletonRow}>
        <Skeleton width={60} height={60} borderRadius={theme.radius.lg} />
        <View style={styles.skeletonText}>
          <Skeleton width="75%" height={16} />
          <Skeleton width="65%" height={12} />
        </View>
      </View>
    </View>
  );
};

// Full Screen Loading
interface FullScreenLoadingProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
}

export const FullScreenLoading: React.FC<FullScreenLoadingProps> = ({
  visible,
  title = "Loading...",
  subtitle = "Please wait while we prepare everything",
}) => {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.8);
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 300 });
      scale.value = withSpring(1, { damping: 15, stiffness: 120 });
      
      // Pulsing animation
      const pulse = () => {
        pulseScale.value = withRepeat(
          withSequence(
            withTiming(1.1, { duration: 1000 }),
            withTiming(1, { duration: 1000 })
          ),
          -1,
          false
        );
      };
      
      pulse();
    } else {
      opacity.value = withTiming(0, { duration: 200 });
      scale.value = withTiming(0.8, { duration: 200 });
    }
  }, [visible]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));

  if (!visible) return null;

  return (
    <View style={styles.fullScreenLoading}>
      <LinearGradient
        colors={[
          theme.colors.neutral.white,
          theme.colors.primary[25],
          theme.colors.secondary[25],
        ]}
        style={styles.loadingGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <Animated.View style={[styles.loadingContent, containerStyle]}>
          <Animated.View style={[styles.loadingIconContainer, pulseStyle]}>
            <LinearGradient
              colors={[theme.colors.primary[500], theme.colors.primary[600]]}
              style={styles.loadingIconGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <LoadingSpinner size="large" color={theme.colors.neutral.white} />
            </LinearGradient>
          </Animated.View>
          
          <Text style={styles.loadingTitle}>{title}</Text>
          <Text style={styles.loadingSubtitle}>{subtitle}</Text>
          
          <View style={styles.loadingDots}>
            <LoadingDot delay={0} />
            <LoadingDot delay={200} />
            <LoadingDot delay={400} />
          </View>
        </Animated.View>
      </LinearGradient>
    </View>
  );
};

// Loading dot animation
const LoadingDot: React.FC<{ delay: number }> = ({ delay }) => {
  const scale = useSharedValue(1);

  useEffect(() => {
    const animate = () => {
      scale.value = withRepeat(
        withSequence(
          withDelay(delay, withTiming(1.5, { duration: 600 })),
          withTiming(1, { duration: 600 })
        ),
        -1,
        false
      );
    };
    
    animate();
  }, [delay]);

  const dotStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.loadingDot, dotStyle]} />
  );
};

const styles = StyleSheet.create({
  // Empty State styles
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
    minHeight: 300,
  },
  emptyBackground: {
    width: '100%',
    paddingVertical: theme.spacing['3xl'],
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radius.xl,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  decorativeElements: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  floatingElement: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  emptyIconContainer: {
    marginBottom: theme.spacing.xl,
  },
  emptyIconBackground: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.lg,
  },
  emptyContent: {
    alignItems: 'center',
    maxWidth: 280,
  },
  emptyTitle: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    textAlign: 'center',
    marginBottom: theme.spacing.base,
  },
  emptyDescription: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
    marginBottom: theme.spacing.xl,
  },
  emptyActionButton: {
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
    ...theme.shadows.md,
  },
  emptyActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    gap: theme.spacing.sm,
  },
  actionIcon: {
    marginRight: theme.spacing.xs,
  },
  emptyActionText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },

  // Skeleton styles
  skeleton: {
    backgroundColor: theme.colors.neutral[200],
  },
  contentLoading: {
    padding: theme.spacing.lg,
    gap: theme.spacing.lg,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.base,
  },
  skeletonText: {
    flex: 1,
    gap: theme.spacing.sm,
  },

  // Full Screen Loading styles
  fullScreenLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },
  loadingGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContent: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xl,
  },
  loadingIconContainer: {
    marginBottom: theme.spacing.xl,
  },
  loadingIconGradient: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.xl,
  },
  loadingTitle: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  loadingSubtitle: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  loadingDots: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  loadingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary[500],
  },
});

export default {
  EmptyState,
  LoadingSpinner,
  Skeleton,
  ContentLoading,
  FullScreenLoading,
};