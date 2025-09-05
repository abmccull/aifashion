import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Dimensions,
  Platform,
  ScrollView,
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
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { theme } from '@/theme/theme';

const { width, height } = Dimensions.get('window');

// Tooltip Component
interface TooltipProps {
  visible: boolean;
  text: string;
  position: { x: number; y: number };
  onClose: () => void;
  arrow?: 'top' | 'bottom' | 'left' | 'right';
  variant?: 'default' | 'success' | 'warning' | 'error';
}

export const Tooltip: React.FC<TooltipProps> = ({
  visible,
  text,
  position,
  onClose,
  arrow = 'bottom',
  variant = 'default',
}) => {
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);
  const arrowScale = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      scale.value = withSequence(
        withTiming(1.1, { duration: 150 }),
        withSpring(1, { damping: 15, stiffness: 150 })
      );
      opacity.value = withTiming(1, { duration: 200 });
      arrowScale.value = withDelay(100, withSpring(1, { damping: 15, stiffness: 150 }));
      
      // Auto-dismiss after 4 seconds
      setTimeout(() => {
        onClose();
      }, 4000);
    } else {
      scale.value = withTiming(0, { duration: 150 });
      opacity.value = withTiming(0, { duration: 150 });
      arrowScale.value = withTiming(0, { duration: 100 });
    }
  }, [visible]);

  const tooltipStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ scale: arrowScale.value }],
  }));

  const getTooltipColor = () => {
    switch (variant) {
      case 'success':
        return theme.colors.success;
      case 'warning':
        return theme.colors.warning;
      case 'error':
        return theme.colors.error;
      default:
        return theme.colors.neutral[800];
    }
  };

  const getArrowStyles = () => {
    const arrowSize = 8;
    const color = getTooltipColor();
    
    switch (arrow) {
      case 'top':
        return {
          ...styles.arrow,
          top: -arrowSize,
          left: '50%',
          marginLeft: -arrowSize,
          borderBottomColor: color,
          borderBottomWidth: arrowSize,
          borderLeftWidth: arrowSize,
          borderRightWidth: arrowSize,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
        };
      case 'bottom':
        return {
          ...styles.arrow,
          bottom: -arrowSize,
          left: '50%',
          marginLeft: -arrowSize,
          borderTopColor: color,
          borderTopWidth: arrowSize,
          borderLeftWidth: arrowSize,
          borderRightWidth: arrowSize,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
        };
      case 'left':
        return {
          ...styles.arrow,
          left: -arrowSize,
          top: '50%',
          marginTop: -arrowSize,
          borderRightColor: color,
          borderRightWidth: arrowSize,
          borderTopWidth: arrowSize,
          borderBottomWidth: arrowSize,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
        };
      case 'right':
        return {
          ...styles.arrow,
          right: -arrowSize,
          top: '50%',
          marginTop: -arrowSize,
          borderLeftColor: color,
          borderLeftWidth: arrowSize,
          borderTopWidth: arrowSize,
          borderBottomWidth: arrowSize,
          borderTopColor: 'transparent',
          borderBottomColor: 'transparent',
        };
      default:
        return styles.arrow;
    }
  };

  if (!visible) return null;

  return (
    <View style={[styles.tooltipContainer, { left: position.x, top: position.y }]}>
      <Animated.View
        style={[
          styles.tooltip,
          { backgroundColor: getTooltipColor() },
          tooltipStyle,
        ]}
      >
        <Text style={styles.tooltipText}>{text}</Text>
        <Animated.View style={[getArrowStyles(), arrowStyle]} />
      </Animated.View>
    </View>
  );
};

// Help Bubble for highlighting specific elements
interface HelpBubbleProps {
  visible: boolean;
  targetRef: React.RefObject<View>;
  title: string;
  description: string;
  onNext?: () => void;
  onSkip?: () => void;
  nextLabel?: string;
  isLast?: boolean;
}

export const HelpBubble: React.FC<HelpBubbleProps> = ({
  visible,
  targetRef,
  title,
  description,
  onNext,
  onSkip,
  nextLabel = "Next",
  isLast = false,
}) => {
  const [targetLayout, setTargetLayout] = useState({ x: 0, y: 0, width: 0, height: 0 });
  const bubbleScale = useSharedValue(0);
  const bubbleOpacity = useSharedValue(0);
  const highlightScale = useSharedValue(0);

  useEffect(() => {
    if (visible && targetRef.current) {
      // Measure target element
      targetRef.current.measureInWindow((x, y, width, height) => {
        setTargetLayout({ x, y, width, height });
        
        // Animate in
        highlightScale.value = withDelay(100, withSpring(1, { damping: 15, stiffness: 120 }));
        bubbleScale.value = withDelay(300, withSpring(1, { damping: 15, stiffness: 120 }));
        bubbleOpacity.value = withDelay(200, withTiming(1, { duration: 300 }));
      });
    } else {
      // Animate out
      bubbleScale.value = withTiming(0, { duration: 200 });
      bubbleOpacity.value = withTiming(0, { duration: 200 });
      highlightScale.value = withTiming(0, { duration: 300 });
    }
  }, [visible]);

  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bubbleScale.value }],
    opacity: bubbleOpacity.value,
  }));

  const highlightStyle = useAnimatedStyle(() => ({
    transform: [{ scale: highlightScale.value }],
  }));

  if (!visible) return null;

  const bubbleY = targetLayout.y + targetLayout.height + 20;
  const isBottomPosition = bubbleY < height - 200;
  const finalY = isBottomPosition ? bubbleY : targetLayout.y - 200;

  return (
    <Modal visible={visible} transparent animationType="none">
      <View style={styles.helpOverlay}>
        {/* Dark overlay */}
        <View style={styles.darkOverlay} />
        
        {/* Highlight circle */}
        <Animated.View
          style={[
            styles.highlightCircle,
            {
              left: targetLayout.x + targetLayout.width / 2 - 30,
              top: targetLayout.y + targetLayout.height / 2 - 30,
            },
            highlightStyle,
          ]}
        />
        
        {/* Help bubble */}
        <Animated.View
          style={[
            styles.helpBubble,
            {
              left: 20,
              top: finalY,
              right: 20,
            },
            bubbleStyle,
          ]}
        >
          <LinearGradient
            colors={[theme.colors.neutral.white, theme.colors.primary[25]]}
            style={styles.bubbleGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Text style={styles.bubbleTitle}>{title}</Text>
            <Text style={styles.bubbleDescription}>{description}</Text>
            
            <View style={styles.bubbleActions}>
              {onSkip && (
                <TouchableOpacity style={styles.skipButton} onPress={onSkip}>
                  <Text style={styles.skipText}>Skip tour</Text>
                </TouchableOpacity>
              )}
              {onNext && (
                <TouchableOpacity style={styles.nextButton} onPress={onNext}>
                  <LinearGradient
                    colors={[theme.colors.primary[500], theme.colors.primary[600]]}
                    style={styles.nextGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Text style={styles.nextText}>
                      {isLast ? 'Got it!' : nextLabel}
                    </Text>
                    {!isLast && (
                      <Ionicons name="arrow-forward" size={16} color={theme.colors.neutral.white} />
                    )}
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          </LinearGradient>
        </Animated.View>
      </View>
    </Modal>
  );
};

// Smart Tips System
interface SmartTipsProps {
  screen: string;
  onComplete?: () => void;
}

export const SmartTips: React.FC<SmartTipsProps> = ({ screen, onComplete }) => {
  const [currentTip, setCurrentTip] = useState(0);
  const [showTips, setShowTips] = useState(false);

  const screenTips = {
    home: [
      {
        selector: 'try-on-button',
        title: 'Start Your Style Journey',
        description: 'Tap here to take a photo and see how clothes look on you instantly!',
      },
      {
        selector: 'wardrobe-tab',
        title: 'Build Your Digital Wardrobe',
        description: 'Save your favorite outfits here for quick access.',
      },
      {
        selector: 'my-looks-tab',
        title: 'Your Style Gallery',
        description: 'View all your amazing try-on results in one place.',
      },
    ],
    camera: [
      {
        selector: 'camera-guide',
        title: 'Perfect Your Pose',
        description: 'Align yourself with the guide for best results. Good lighting helps too!',
      },
      {
        selector: 'capture-button',
        title: 'Capture Magic',
        description: 'Tap when you\'re ready. Hold your phone steady for a clear photo.',
      },
    ],
  };

  useEffect(() => {
    checkIfShouldShowTips();
  }, [screen]);

  const checkIfShouldShowTips = async () => {
    try {
      const tipsShown = await AsyncStorage.getItem(`tips_shown_${screen}`);
      if (!tipsShown) {
        setShowTips(true);
      }
    } catch (error) {
      console.error('Error checking tips status:', error);
    }
  };

  const handleNextTip = () => {
    const tips = screenTips[screen] || [];
    if (currentTip < tips.length - 1) {
      setCurrentTip(currentTip + 1);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else {
      completeTips();
    }
  };

  const handleSkipTips = () => {
    completeTips();
  };

  const completeTips = async () => {
    try {
      await AsyncStorage.setItem(`tips_shown_${screen}`, 'true');
      setShowTips(false);
      setCurrentTip(0);
      onComplete?.();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      console.error('Error saving tips status:', error);
    }
  };

  const tips = screenTips[screen] || [];
  
  if (!showTips || tips.length === 0) return null;

  return (
    <View style={styles.smartTipsContainer}>
      {/* Implementation would require refs to target elements */}
      <Text>Smart tips would be implemented with specific screen integration</Text>
    </View>
  );
};

// Quick Help FAB
interface QuickHelpProps {
  screen: string;
}

export const QuickHelp: React.FC<QuickHelpProps> = ({ screen }) => {
  const [showHelp, setShowHelp] = useState(false);
  const scale = useSharedValue(1);
  const rotation = useSharedValue(0);

  const helpContent = {
    home: {
      title: 'Getting Started',
      items: [
        { icon: 'camera', text: 'Take a photo to start your virtual try-on' },
        { icon: 'shirt', text: 'Add clothes to your wardrobe for mixing and matching' },
        { icon: 'heart', text: 'Save your favorite looks for easy access' },
      ],
    },
    camera: {
      title: 'Photo Tips',
      items: [
        { icon: 'sunny', text: 'Use good lighting for best results' },
        { icon: 'body', text: 'Stand straight with arms slightly away from body' },
        { icon: 'checkmark', text: 'Make sure your full outfit is visible' },
      ],
    },
    wardrobe: {
      title: 'Wardrobe Help',
      items: [
        { icon: 'add', text: 'Tap + to add new clothing items' },
        { icon: 'heart', text: 'Long press to favorite items' },
        { icon: 'trash', text: 'Swipe left to delete items' },
      ],
    },
  };

  const handlePress = () => {
    setShowHelp(!showHelp);
    scale.value = withSequence(
      withTiming(0.8, { duration: 100 }),
      withSpring(1, { damping: 15, stiffness: 150 })
    );
    rotation.value = withSpring(showHelp ? 0 : 45, { damping: 15, stiffness: 150 });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const fabStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { rotate: `${rotation.value}deg` },
    ],
  }));

  const content = helpContent[screen] || helpContent.home;

  return (
    <>
      {/* Help Modal */}
      <Modal visible={showHelp} transparent animationType="fade">
        <View style={styles.helpModal}>
          <BlurView intensity={80} style={styles.helpBlur}>
            <TouchableOpacity
              style={styles.helpModalOverlay}
              onPress={() => setShowHelp(false)}
            >
              <View style={styles.helpContent}>
                <LinearGradient
                  colors={[theme.colors.neutral.white, theme.colors.primary[25]]}
                  style={styles.helpCard}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.helpHeader}>
                    <Ionicons name="help-circle" size={24} color={theme.colors.primary[500]} />
                    <Text style={styles.helpTitle}>{content.title}</Text>
                    <TouchableOpacity onPress={() => setShowHelp(false)}>
                      <Ionicons name="close" size={24} color={theme.colors.neutral[600]} />
                    </TouchableOpacity>
                  </View>
                  
                  <ScrollView style={styles.helpList}>
                    {content.items.map((item, index) => (
                      <View key={index} style={styles.helpItem}>
                        <View style={styles.helpItemIcon}>
                          <Ionicons 
                            name={item.icon as keyof typeof Ionicons.glyphMap} 
                            size={20} 
                            color={theme.colors.primary[500]} 
                          />
                        </View>
                        <Text style={styles.helpItemText}>{item.text}</Text>
                      </View>
                    ))}
                  </ScrollView>
                </LinearGradient>
              </View>
            </TouchableOpacity>
          </BlurView>
        </View>
      </Modal>

      {/* Help FAB */}
      <Animated.View style={[styles.helpFab, fabStyle]}>
        <TouchableOpacity style={styles.helpFabButton} onPress={handlePress}>
          <LinearGradient
            colors={[theme.colors.primary[500], theme.colors.primary[600]]}
            style={styles.helpFabGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons name="help" size={20} color={theme.colors.neutral.white} />
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    </>
  );
};

const styles = StyleSheet.create({
  // Tooltip styles
  tooltipContainer: {
    position: 'absolute',
    zIndex: 1000,
  },
  tooltip: {
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.md,
    maxWidth: 200,
    position: 'relative',
  },
  tooltipText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.sm,
    textAlign: 'center',
  },
  arrow: {
    position: 'absolute',
    width: 0,
    height: 0,
  },

  // Help Bubble styles
  helpOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  darkOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  highlightCircle: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(123, 104, 238, 0.3)',
    borderWidth: 3,
    borderColor: theme.colors.primary[500],
  },
  helpBubble: {
    position: 'absolute',
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    ...theme.shadows.xl,
  },
  bubbleGradient: {
    padding: theme.spacing.lg,
  },
  bubbleTitle: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.sm,
  },
  bubbleDescription: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
    marginBottom: theme.spacing.lg,
  },
  bubbleActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  skipButton: {
    padding: theme.spacing.sm,
  },
  skipText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[500],
  },
  nextButton: {
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
  },
  nextGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  nextText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },

  // Smart Tips styles
  smartTipsContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
  },

  // Quick Help styles
  helpFab: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 100 : 80,
    right: theme.spacing.lg,
    zIndex: 1000,
  },
  helpFabButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    ...theme.shadows.lg,
  },
  helpFabGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpModal: {
    flex: 1,
  },
  helpBlur: {
    flex: 1,
  },
  helpModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  helpContent: {
    width: '100%',
    maxWidth: 400,
  },
  helpCard: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    maxHeight: height * 0.7,
  },
  helpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral[200],
  },
  helpTitle: {
    flex: 1,
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    textAlign: 'center',
    marginHorizontal: theme.spacing.base,
  },
  helpList: {
    padding: theme.spacing.lg,
  },
  helpItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing.base,
    gap: theme.spacing.base,
  },
  helpItemIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpItemText: {
    flex: 1,
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[700],
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
  },
});

export default {
  Tooltip,
  HelpBubble,
  SmartTips,
  QuickHelp,
};