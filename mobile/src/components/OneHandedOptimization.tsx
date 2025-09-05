import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Platform,
  PanGestureHandler,
  State,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useAnimatedGestureHandler,
  withSpring,
  withTiming,
  runOnJS,
  interpolate,
  extrapolate,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { theme } from '@/theme/theme';

const { width, height } = Dimensions.get('window');

// One-handed optimization utilities
const THUMB_ZONE_HEIGHT = height * 0.65; // Bottom 65% of screen is easily reachable
const COMFORTABLE_REACH = width * 0.75; // 75% of screen width from bottom corner

// Reachability Helper Component
interface ReachabilityWrapperProps {
  children: React.ReactNode;
  priority?: 'high' | 'medium' | 'low';
  style?: any;
}

export const ReachabilityWrapper: React.FC<ReachabilityWrapperProps> = ({
  children,
  priority = 'medium',
  style,
}) => {
  const position = useSharedValue({ x: 0, y: 0 });
  
  useEffect(() => {
    // Automatically position based on priority
    if (priority === 'high') {
      // Place in thumb zone (bottom area)
      position.value = withSpring({ x: 0, y: THUMB_ZONE_HEIGHT - 100 });
    }
  }, [priority]);

  const reachabilityStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: position.value.x },
      { translateY: position.value.y },
    ],
  }));

  return (
    <Animated.View style={[reachabilityStyle, style]}>
      {children}
    </Animated.View>
  );
};

// Floating Toolbar for easy access
interface FloatingToolbarProps {
  visible: boolean;
  actions: Array<{
    id: string;
    icon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
    label?: string;
    color?: string;
  }>;
  position?: 'bottom-right' | 'bottom-left' | 'center-bottom';
}

export const FloatingToolbar: React.FC<FloatingToolbarProps> = ({
  visible,
  actions,
  position = 'bottom-right',
}) => {
  const [expanded, setExpanded] = useState(false);
  const safeArea = useSafeAreaInsets();
  
  const scale = useSharedValue(visible ? 1 : 0);
  const rotation = useSharedValue(0);
  const actionsOpacity = useSharedValue(0);

  useEffect(() => {
    scale.value = withSpring(visible ? 1 : 0, { damping: 15, stiffness: 150 });
  }, [visible]);

  useEffect(() => {
    if (expanded) {
      rotation.value = withSpring(45, { damping: 15, stiffness: 150 });
      actionsOpacity.value = withTiming(1, { duration: 200 });
    } else {
      rotation.value = withSpring(0, { damping: 15, stiffness: 150 });
      actionsOpacity.value = withTiming(0, { duration: 150 });
    }
  }, [expanded]);

  const handleMainPress = () => {
    setExpanded(!expanded);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleActionPress = (action: any) => {
    action.onPress();
    setExpanded(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const toolbarStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const mainButtonStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const actionsStyle = useAnimatedStyle(() => ({
    opacity: actionsOpacity.value,
    transform: [
      { scale: interpolate(actionsOpacity.value, [0, 1], [0.8, 1]) },
    ],
  }));

  const getPositionStyles = () => {
    const baseStyles = {
      position: 'absolute' as const,
      bottom: safeArea.bottom + 20,
      zIndex: 1000,
    };

    switch (position) {
      case 'bottom-left':
        return { ...baseStyles, left: 20 };
      case 'center-bottom':
        return { ...baseStyles, left: '50%', marginLeft: -28 };
      default:
        return { ...baseStyles, right: 20 };
    }
  };

  return (
    <Animated.View style={[getPositionStyles(), toolbarStyle]}>
      {/* Action buttons */}
      {expanded && (
        <Animated.View style={[styles.toolbarActions, actionsStyle]}>
          {actions.map((action, index) => (
            <TouchableOpacity
              key={action.id}
              style={[
                styles.actionButton,
                {
                  backgroundColor: action.color || theme.colors.primary[500],
                  marginBottom: theme.spacing.sm,
                },
              ]}
              onPress={() => handleActionPress(action)}
            >
              <Ionicons
                name={action.icon}
                size={20}
                color={theme.colors.neutral.white}
              />
              {action.label && (
                <View style={styles.actionLabel}>
                  <Text style={styles.actionLabelText}>{action.label}</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </Animated.View>
      )}

      {/* Main FAB */}
      <Animated.View style={mainButtonStyle}>
        <TouchableOpacity style={styles.mainToolbarButton} onPress={handleMainPress}>
          <LinearGradient
            colors={[theme.colors.primary[500], theme.colors.primary[600]]}
            style={styles.toolbarGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons name="add" size={24} color={theme.colors.neutral.white} />
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
};

// Bottom Sheet for one-handed interaction
interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  height?: number;
  title?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  visible,
  onClose,
  children,
  height = height * 0.6,
  title,
}) => {
  const translateY = useSharedValue(height);
  const opacity = useSharedValue(0);
  const safeArea = useSafeAreaInsets();

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 300 });
      translateY.value = withSpring(0, { damping: 20, stiffness: 150 });
    } else {
      opacity.value = withTiming(0, { duration: 200 });
      translateY.value = withTiming(height, { duration: 250 });
    }
  }, [visible, height]);

  const gestureHandler = useAnimatedGestureHandler({
    onStart: (_, context) => {
      context.startY = translateY.value;
    },
    onActive: (event, context) => {
      const newY = context.startY + event.translationY;
      if (newY >= 0) {
        translateY.value = newY;
      }
    },
    onEnd: (event) => {
      if (event.velocityY > 500 || event.translationY > height * 0.3) {
        translateY.value = withTiming(height, { duration: 200 });
        runOnJS(onClose)();
      } else {
        translateY.value = withSpring(0, { damping: 20, stiffness: 150 });
      }
    },
  });

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible) return null;

  return (
    <View style={styles.bottomSheetContainer}>
      <Animated.View style={[styles.overlay, overlayStyle]}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <PanGestureHandler onGestureEvent={gestureHandler}>
        <Animated.View
          style={[
            styles.bottomSheet,
            {
              height: height + safeArea.bottom,
              paddingBottom: safeArea.bottom,
            },
            sheetStyle,
          ]}
        >
          <View style={styles.sheetHandle} />
          
          {title && (
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>{title}</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={24} color={theme.colors.neutral[600]} />
              </TouchableOpacity>
            </View>
          )}

          <ScrollView 
            style={styles.sheetContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </PanGestureHandler>
    </View>
  );
};

// Thumb-friendly Button Component
interface ThumbButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  size?: 'small' | 'large';
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  style?: any;
}

export const ThumbButton: React.FC<ThumbButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'large',
  icon,
  disabled = false,
  style,
}) => {
  const scale = useSharedValue(1);

  const handlePressIn = () => {
    scale.value = withSpring(0.95, { damping: 15, stiffness: 200 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 200 });
  };

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const getButtonStyles = () => {
    const baseStyles = [
      styles.thumbButton,
      size === 'small' ? styles.thumbButtonSmall : styles.thumbButtonLarge,
    ];

    if (variant === 'primary') {
      return [...baseStyles, styles.thumbButtonPrimary];
    } else {
      return [...baseStyles, styles.thumbButtonSecondary];
    }
  };

  return (
    <Animated.View style={[buttonStyle, style]}>
      <TouchableOpacity
        style={getButtonStyles()}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        activeOpacity={0.8}
      >
        {variant === 'primary' ? (
          <LinearGradient
            colors={[theme.colors.primary[500], theme.colors.primary[600]]}
            style={styles.thumbButtonGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          />
        ) : null}
        
        <View style={styles.thumbButtonContent}>
          {icon && (
            <Ionicons
              name={icon}
              size={size === 'small' ? 18 : 22}
              color={
                variant === 'primary'
                  ? theme.colors.neutral.white
                  : theme.colors.primary[500]
              }
              style={styles.thumbButtonIcon}
            />
          )}
          <Text
            style={[
              styles.thumbButtonText,
              size === 'small'
                ? styles.thumbButtonTextSmall
                : styles.thumbButtonTextLarge,
              variant === 'primary'
                ? styles.thumbButtonTextPrimary
                : styles.thumbButtonTextSecondary,
            ]}
          >
            {title}
          </Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

// Quick Action Bar at bottom for common actions
interface QuickActionBarProps {
  actions: Array<{
    id: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    onPress: () => void;
    badge?: number;
    color?: string;
  }>;
  visible?: boolean;
}

export const QuickActionBar: React.FC<QuickActionBarProps> = ({
  actions,
  visible = true,
}) => {
  const safeArea = useSafeAreaInsets();
  const translateY = useSharedValue(visible ? 0 : 100);

  useEffect(() => {
    translateY.value = withSpring(visible ? 0 : 100, {
      damping: 20,
      stiffness: 150,
    });
  }, [visible]);

  const actionBarStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const handleActionPress = (action: any) => {
    action.onPress();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <Animated.View
      style={[
        styles.quickActionBar,
        { paddingBottom: safeArea.bottom + theme.spacing.sm },
        actionBarStyle,
      ]}
    >
      <LinearGradient
        colors={[theme.colors.neutral.white, theme.colors.neutral[50]]}
        style={styles.actionBarGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
      >
        <View style={styles.actionBarContent}>
          {actions.map((action) => (
            <TouchableOpacity
              key={action.id}
              style={styles.quickAction}
              onPress={() => handleActionPress(action)}
            >
              <View
                style={[
                  styles.quickActionIcon,
                  {
                    backgroundColor:
                      action.color || theme.colors.primary[500] + '20',
                  },
                ]}
              >
                <Ionicons
                  name={action.icon}
                  size={20}
                  color={action.color || theme.colors.primary[500]}
                />
                {action.badge && action.badge > 0 && (
                  <View style={styles.actionBadge}>
                    <Text style={styles.actionBadgeText}>
                      {action.badge > 99 ? '99+' : action.badge}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={styles.quickActionLabel}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </LinearGradient>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // Floating Toolbar styles
  toolbarActions: {
    alignItems: 'center',
    marginBottom: theme.spacing.base,
  },
  actionButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.md,
    flexDirection: 'row',
  },
  actionLabel: {
    position: 'absolute',
    right: 50,
    backgroundColor: theme.colors.neutral[800],
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.sm,
  },
  actionLabelText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.medium,
  },
  mainToolbarButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    ...theme.shadows.xl,
  },
  toolbarGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Bottom Sheet styles
  bottomSheetContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.neutral.white,
    borderTopLeftRadius: theme.radius['2xl'],
    borderTopRightRadius: theme.radius['2xl'],
    ...theme.shadows['2xl'],
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: theme.colors.neutral[300],
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: theme.spacing.base,
    marginBottom: theme.spacing.base,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral[200],
  },
  sheetTitle: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
  },
  closeButton: {
    padding: theme.spacing.xs,
  },
  sheetContent: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
  },

  // Thumb Button styles
  thumbButton: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    position: 'relative',
    minHeight: 52, // Minimum thumb-friendly height
  },
  thumbButtonSmall: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
  },
  thumbButtonLarge: {
    paddingHorizontal: theme.spacing.xl,
    paddingVertical: theme.spacing.lg,
  },
  thumbButtonPrimary: {
    ...theme.shadows.md,
  },
  thumbButtonSecondary: {
    backgroundColor: theme.colors.neutral.white,
    borderWidth: 2,
    borderColor: theme.colors.primary[500],
    ...theme.shadows.sm,
  },
  thumbButtonGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  thumbButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  thumbButtonIcon: {
    marginRight: theme.spacing.xs,
  },
  thumbButtonText: {
    fontWeight: theme.typography.fontWeights.semibold,
  },
  thumbButtonTextSmall: {
    fontSize: theme.typography.fontSizes.base,
  },
  thumbButtonTextLarge: {
    fontSize: theme.typography.fontSizes.lg,
  },
  thumbButtonTextPrimary: {
    color: theme.colors.neutral.white,
  },
  thumbButtonTextSecondary: {
    color: theme.colors.primary[500],
  },

  // Quick Action Bar styles
  quickActionBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  actionBarGradient: {
    paddingTop: theme.spacing.base,
    borderTopWidth: 1,
    borderTopColor: theme.colors.neutral[200],
  },
  actionBarContent: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: theme.spacing.lg,
  },
  quickAction: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: theme.spacing.sm,
  },
  quickActionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xs,
    position: 'relative',
  },
  actionBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: theme.colors.error,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.xs,
  },
  actionBadgeText: {
    color: theme.colors.neutral.white,
    fontSize: 10,
    fontWeight: theme.typography.fontWeights.bold,
  },
  quickActionLabel: {
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.medium,
    color: theme.colors.neutral[600],
    textAlign: 'center',
  },
});

export default {
  ReachabilityWrapper,
  FloatingToolbar,
  BottomSheet,
  ThumbButton,
  QuickActionBar,
};