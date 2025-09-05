import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  ViewStyle,
  TextStyle,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
  withDelay,
  interpolate,
  runOnJS,
  withRepeat,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';

import { theme } from '@/theme/theme';

// Enhanced Button with micro-interactions
interface EnhancedButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'small' | 'medium' | 'large';
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  hapticFeedback?: 'light' | 'medium' | 'heavy';
  animationType?: 'bounce' | 'scale' | 'shimmer';
}

export const EnhancedButton: React.FC<EnhancedButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'medium',
  icon,
  loading = false,
  disabled = false,
  style,
  hapticFeedback = 'medium',
  animationType = 'bounce',
}) => {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const shimmerX = useSharedValue(-100);
  const loadingRotation = useSharedValue(0);

  useEffect(() => {
    if (loading) {
      loadingRotation.value = withRepeat(
        withTiming(360, { duration: 1000 }),
        -1,
        false
      );
    }
  }, [loading]);

  useEffect(() => {
    if (animationType === 'shimmer' && !loading && !disabled) {
      const shimmerAnimation = () => {
        shimmerX.value = withSequence(
          withTiming(300, { duration: 1500 }),
          withDelay(3000, withTiming(-100, { duration: 0 }))
        );
      };
      
      shimmerAnimation();
      const interval = setInterval(shimmerAnimation, 4500);
      return () => clearInterval(interval);
    }
  }, [animationType, loading, disabled]);

  const handlePressIn = () => {
    if (disabled || loading) return;

    switch (animationType) {
      case 'bounce':
        scale.value = withSpring(0.95, { damping: 15, stiffness: 150 });
        break;
      case 'scale':
        scale.value = withTiming(0.97, { duration: 100 });
        break;
      case 'shimmer':
        scale.value = withTiming(0.98, { duration: 100 });
        break;
    }

    // Haptic feedback
    switch (hapticFeedback) {
      case 'light':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'heavy':
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
    }
  };

  const handlePressOut = () => {
    if (disabled || loading) return;
    scale.value = withSpring(1, { damping: 15, stiffness: 150 });
  };

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: disabled ? 0.5 : opacity.value,
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmerX.value }],
  }));

  const loadingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${loadingRotation.value}deg` }],
  }));

  const getButtonStyles = () => {
    const baseStyle = [styles.button, styles[`button${size.charAt(0).toUpperCase() + size.slice(1)}`]];
    
    switch (variant) {
      case 'primary':
        return [...baseStyle, styles.primaryButton];
      case 'secondary':
        return [...baseStyle, styles.secondaryButton];
      case 'ghost':
        return [...baseStyle, styles.ghostButton];
      default:
        return baseStyle;
    }
  };

  const getTextStyles = () => {
    const baseStyle = [styles.buttonText, styles[`buttonText${size.charAt(0).toUpperCase() + size.slice(1)}`]];
    
    switch (variant) {
      case 'primary':
        return [...baseStyle, styles.primaryText];
      case 'secondary':
        return [...baseStyle, styles.secondaryText];
      case 'ghost':
        return [...baseStyle, styles.ghostText];
      default:
        return baseStyle;
    }
  };

  return (
    <Animated.View style={[buttonStyle, style]}>
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={onPress}
        disabled={disabled || loading}
        style={({ pressed }) => [
          ...getButtonStyles(),
          pressed && styles.pressed,
        ]}
      >
        {variant === 'primary' && (
          <LinearGradient
            colors={[theme.colors.primary[500], theme.colors.primary[600]]}
            style={styles.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          />
        )}
        
        {/* Shimmer effect */}
        {animationType === 'shimmer' && variant === 'primary' && !loading && (
          <Animated.View style={[styles.shimmer, shimmerStyle]} />
        )}
        
        <View style={styles.buttonContent}>
          {loading ? (
            <Animated.View style={loadingStyle}>
              <Ionicons 
                name="sync" 
                size={size === 'small' ? 16 : size === 'large' ? 24 : 20} 
                color={variant === 'primary' ? theme.colors.neutral.white : theme.colors.primary[500]} 
              />
            </Animated.View>
          ) : icon ? (
            <Ionicons 
              name={icon} 
              size={size === 'small' ? 16 : size === 'large' ? 24 : 20} 
              color={variant === 'primary' ? theme.colors.neutral.white : theme.colors.primary[500]} 
              style={styles.buttonIcon}
            />
          ) : null}
          
          <Text style={getTextStyles()}>
            {loading ? 'Loading...' : title}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
};

// Floating Action Button with physics-based interactions
interface FloatingActionButtonProps {
  onPress: () => void;
  icon: keyof typeof Ionicons.glyphMap;
  style?: ViewStyle;
  size?: number;
  color?: string;
}

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({
  onPress,
  icon,
  style,
  size = 56,
  color = theme.colors.primary[500],
}) => {
  const scale = useSharedValue(1);
  const translateY = useSharedValue(0);
  const shadowScale = useSharedValue(1);
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    // Breathing animation
    const breathe = () => {
      pulseScale.value = withSequence(
        withTiming(1.1, { duration: 2000 }),
        withTiming(1, { duration: 2000 })
      );
    };
    
    breathe();
    const interval = setInterval(breathe, 4000);
    return () => clearInterval(interval);
  }, []);

  const handlePressIn = () => {
    scale.value = withSpring(0.9, { damping: 15, stiffness: 200 });
    translateY.value = withSpring(2, { damping: 15, stiffness: 200 });
    shadowScale.value = withTiming(0.8, { duration: 100 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
    translateY.value = withSpring(0, { damping: 15, stiffness: 200 });
    shadowScale.value = withSpring(1, { damping: 15, stiffness: 200 });
  };

  const fabStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value * pulseScale.value },
      { translateY: translateY.value },
    ],
  }));

  const shadowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: shadowScale.value }],
    opacity: interpolate(shadowScale.value, [0.8, 1], [0.3, 0.6]),
  }));

  return (
    <View style={[styles.fabContainer, style]}>
      {/* Shadow */}
      <Animated.View style={[styles.fabShadow, shadowStyle, { width: size, height: size }]} />
      
      {/* Button */}
      <Animated.View style={fabStyle}>
        <Pressable
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          onPress={onPress}
          style={[
            styles.fab,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: color,
            },
          ]}
        >
          <LinearGradient
            colors={[color, color + 'DD']}
            style={[styles.fabGradient, { borderRadius: size / 2 }]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          />
          <Ionicons name={icon} size={size * 0.4} color={theme.colors.neutral.white} />
        </Pressable>
      </Animated.View>
    </View>
  );
};

// Interactive Card with gesture animations
interface InteractiveCardProps {
  children: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  animateOnMount?: boolean;
  delay?: number;
}

export const InteractiveCard: React.FC<InteractiveCardProps> = ({
  children,
  onPress,
  style,
  animateOnMount = true,
  delay = 0,
}) => {
  const scale = useSharedValue(animateOnMount ? 0.9 : 1);
  const opacity = useSharedValue(animateOnMount ? 0 : 1);
  const translateY = useSharedValue(animateOnMount ? 20 : 0);

  useEffect(() => {
    if (animateOnMount) {
      const animate = () => {
        scale.value = withDelay(delay, withSpring(1, { damping: 15, stiffness: 120 }));
        opacity.value = withDelay(delay, withTiming(1, { duration: 400 }));
        translateY.value = withDelay(delay, withSpring(0, { damping: 15, stiffness: 120 }));
      };
      
      animate();
    }
  }, [animateOnMount, delay]);

  const handlePressIn = () => {
    if (!onPress) return;
    scale.value = withSpring(0.98, { damping: 15, stiffness: 200 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handlePressOut = () => {
    if (!onPress) return;
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
  };

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { translateY: translateY.value },
    ],
    opacity: opacity.value,
  }));

  const CardWrapper = onPress ? Pressable : View;

  return (
    <Animated.View style={[styles.card, cardStyle, style]}>
      <CardWrapper
        onPressIn={onPress ? handlePressIn : undefined}
        onPressOut={onPress ? handlePressOut : undefined}
        onPress={onPress}
        style={styles.cardInner}
      >
        {children}
      </CardWrapper>
    </Animated.View>
  );
};

// Animated Badge with entrance effects
interface AnimatedBadgeProps {
  text: string;
  variant?: 'success' | 'warning' | 'error' | 'info';
  size?: 'small' | 'medium' | 'large';
  style?: ViewStyle;
  visible?: boolean;
}

export const AnimatedBadge: React.FC<AnimatedBadgeProps> = ({
  text,
  variant = 'info',
  size = 'medium',
  style,
  visible = true,
}) => {
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      scale.value = withSequence(
        withTiming(1.2, { duration: 200 }),
        withSpring(1, { damping: 15, stiffness: 150 })
      );
      opacity.value = withTiming(1, { duration: 300 });
    } else {
      scale.value = withTiming(0, { duration: 200 });
      opacity.value = withTiming(0, { duration: 200 });
    }
  }, [visible]);

  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  const getBadgeColor = () => {
    switch (variant) {
      case 'success':
        return theme.colors.success;
      case 'warning':
        return theme.colors.warning;
      case 'error':
        return theme.colors.error;
      default:
        return theme.colors.info;
    }
  };

  return (
    <Animated.View 
      style={[
        styles.badge,
        styles[`badge${size.charAt(0).toUpperCase() + size.slice(1)}`],
        { backgroundColor: getBadgeColor() },
        badgeStyle,
        style,
      ]}
    >
      <Text 
        style={[
          styles.badgeText,
          styles[`badgeText${size.charAt(0).toUpperCase() + size.slice(1)}`],
        ]}
      >
        {text}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // Button styles
  button: {
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  buttonSmall: {
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
  },
  buttonMedium: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
  },
  buttonLarge: {
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
  },
  primaryButton: {
    backgroundColor: theme.colors.primary[500],
    ...theme.shadows.md,
  },
  secondaryButton: {
    backgroundColor: theme.colors.neutral.white,
    borderWidth: 2,
    borderColor: theme.colors.primary[500],
    ...theme.shadows.sm,
  },
  ghostButton: {
    backgroundColor: 'transparent',
  },
  pressed: {
    opacity: 0.8,
  },
  gradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  shimmer: {
    position: 'absolute',
    top: 0,
    left: -100,
    width: 100,
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    transform: [{ skewX: '-20deg' }],
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  buttonIcon: {
    marginRight: theme.spacing.xs,
  },
  buttonText: {
    fontWeight: theme.typography.fontWeights.semibold,
  },
  buttonTextSmall: {
    fontSize: theme.typography.fontSizes.sm,
  },
  buttonTextMedium: {
    fontSize: theme.typography.fontSizes.base,
  },
  buttonTextLarge: {
    fontSize: theme.typography.fontSizes.lg,
  },
  primaryText: {
    color: theme.colors.neutral.white,
  },
  secondaryText: {
    color: theme.colors.primary[500],
  },
  ghostText: {
    color: theme.colors.primary[500],
  },

  // FAB styles
  fabContainer: {
    position: 'relative',
  },
  fabShadow: {
    position: 'absolute',
    top: 4,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 28,
  },
  fab: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  fabGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },

  // Card styles
  card: {
    backgroundColor: theme.colors.neutral.white,
    borderRadius: theme.radius.lg,
    ...theme.shadows.md,
  },
  cardInner: {
    padding: theme.spacing.lg,
  },

  // Badge styles
  badge: {
    borderRadius: theme.radius.full,
    alignSelf: 'flex-start',
  },
  badgeSmall: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },
  badgeMedium: {
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
  },
  badgeLarge: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
  },
  badgeText: {
    color: theme.colors.neutral.white,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  badgeTextSmall: {
    fontSize: theme.typography.fontSizes.xs,
  },
  badgeTextMedium: {
    fontSize: theme.typography.fontSizes.sm,
  },
  badgeTextLarge: {
    fontSize: theme.typography.fontSizes.base,
  },
});

export default {
  EnhancedButton,
  FloatingActionButton,
  InteractiveCard,
  AnimatedBadge,
};