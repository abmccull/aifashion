import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  StyleSheet,
  Platform,
  Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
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

import { theme } from '../theme/theme';

const { width, height } = Dimensions.get('window');

interface OnboardingEnhancedProps {
  onComplete: () => void;
  onSkip?: () => void;
}

// Enhanced onboarding steps with quick wins
const ENHANCED_STEPS = [
  {
    id: 1,
    title: 'Instant Virtual Try-On',
    subtitle: 'See clothes on yourself in seconds, not minutes',
    benefits: ['No trips to fitting rooms', 'Try before you buy', 'Save time & money'],
    illustration: 'camera-outline',
    backgroundColor: theme.colors.primary[50],
    primaryColor: theme.colors.primary[500],
    cta: 'Show me how',
    quickAction: 'Try it now',
  },
  {
    id: 2,
    title: 'AI Style Recommendations',
    subtitle: 'Get personalized outfit suggestions instantly',
    benefits: ['Perfect color matches', 'Body-type specific', 'Trending styles'],
    illustration: 'sparkles',
    backgroundColor: theme.colors.secondary[50],
    primaryColor: theme.colors.secondary[500],
    cta: 'Continue',
    quickAction: null,
  },
  {
    id: 3,
    title: 'Ready to Transform?',
    subtitle: 'Join thousands discovering their perfect style',
    benefits: ['Free to start', '30-second setup', 'No credit card needed'],
    illustration: 'heart',
    backgroundColor: theme.colors.accent.mint + '20',
    primaryColor: theme.colors.accent.mint,
    cta: 'Start styling now',
    quickAction: 'Take first photo',
    isLast: true,
  },
];

export const OnboardingEnhanced: React.FC<OnboardingEnhancedProps> = ({
  onComplete,
  onSkip,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showQuickStart, setShowQuickStart] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);
  
  // Animation values
  const fadeIn = useSharedValue(0);
  const slideUp = useSharedValue(50);
  const buttonScale = useSharedValue(1);
  const progressWidth = useSharedValue(0);
  const benefitOpacity = useSharedValue(0);

  useEffect(() => {
    // Initial animation with stagger
    fadeIn.value = withDelay(200, withTiming(1, { duration: 600 }));
    slideUp.value = withDelay(200, withSpring(0, { damping: 15, stiffness: 120 }));
    
    // Animate benefits with delay
    benefitOpacity.value = withDelay(800, withTiming(1, { duration: 400 }));
    
    // Progress animation
    progressWidth.value = withTiming(((currentIndex + 1) / ENHANCED_STEPS.length) * 100, {
      duration: 500,
    });
  }, [currentIndex]);

  const handleNext = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    if (currentIndex < ENHANCED_STEPS.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      scrollViewRef.current?.scrollTo({
        x: nextIndex * width,
        animated: true,
      });
    } else {
      handleComplete();
    }
  };

  const handleQuickStart = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    setShowQuickStart(true);
    // Show quick tutorial overlay
    setTimeout(() => {
      onComplete(); // Go directly to camera
    }, 1500);
  };

  const handleComplete = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onComplete();
  };

  const handleSkip = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onSkip?.();
  };

  const handleButtonPress = () => {
    buttonScale.value = withSequence(
      withTiming(0.95, { duration: 100 }),
      withTiming(1, { duration: 100 })
    );
    setTimeout(() => handleNext(), 150);
  };

  const handleQuickActionPress = () => {
    buttonScale.value = withSequence(
      withTiming(0.95, { duration: 100 }),
      withTiming(1, { duration: 100 })
    );
    setTimeout(() => handleQuickStart(), 150);
  };

  // Animated styles
  const containerStyle = useAnimatedStyle(() => ({
    opacity: fadeIn.value,
    transform: [{ translateY: slideUp.value }],
  }));

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  const progressStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value}%`,
  }));

  const benefitStyle = useAnimatedStyle(() => ({
    opacity: benefitOpacity.value,
  }));

  const OnboardingStep = ({ step, index }: { step: any; index: number }) => {
    const isActive = currentIndex === index;
    const stepScale = useSharedValue(isActive ? 1 : 0.95);
    const stepOpacity = useSharedValue(isActive ? 1 : 0.7);

    useEffect(() => {
      stepScale.value = withSpring(isActive ? 1 : 0.95, { damping: 15, stiffness: 150 });
      stepOpacity.value = withTiming(isActive ? 1 : 0.7, { duration: 300 });
    }, [isActive]);

    const stepStyle = useAnimatedStyle(() => ({
      transform: [{ scale: stepScale.value }],
      opacity: stepOpacity.value,
    }));

    return (
      <Animated.View style={[styles.stepContainer, stepStyle]}>
        {/* Illustration Container */}
        <View style={[styles.illustrationContainer, { backgroundColor: step.backgroundColor }]}>
          <View style={styles.illustrationWrapper}>
            <Ionicons
              name={step.illustration}
              size={80}
              color={step.primaryColor}
            />
            
            {/* Animated background elements */}
            <FloatingElement color={step.primaryColor} delay={0} />
            <FloatingElement color={step.primaryColor} delay={300} />
            <FloatingElement color={step.primaryColor} delay={600} />
          </View>
          
          {/* Social proof overlay for first step */}
          {index === 0 && (
            <View style={styles.socialProofBadge}>
              <Text style={styles.socialProofText}>50K+ users</Text>
            </View>
          )}
        </View>

        {/* Content */}
        <View style={styles.contentContainer}>
          <Text style={[styles.stepTitle, { color: step.primaryColor }]}>
            {step.title}
          </Text>
          <Text style={styles.stepSubtitle}>{step.subtitle}</Text>
          
          {/* Benefits List */}
          <Animated.View style={[styles.benefitsList, benefitStyle]}>
            {step.benefits.map((benefit, benefitIndex) => (
              <View key={benefitIndex} style={styles.benefitItem}>
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={step.primaryColor}
                />
                <Text style={styles.benefitText}>{benefit}</Text>
              </View>
            ))}
          </Animated.View>
        </View>
      </Animated.View>
    );
  };

  const FloatingElement = ({ color, delay }: { color: string; delay: number }) => {
    const floatingY = useSharedValue(0);
    const floatingOpacity = useSharedValue(0);
    const floatingScale = useSharedValue(0);

    useEffect(() => {
      floatingOpacity.value = withDelay(delay, withTiming(0.6, { duration: 600 }));
      floatingScale.value = withDelay(delay, withSpring(1, { damping: 15, stiffness: 120 }));
      floatingY.value = withDelay(
        delay,
        withSequence(
          withTiming(-15, { duration: 1500 }),
          withTiming(0, { duration: 1500 })
        )
      );
    }, [currentIndex]);

    const floatingStyle = useAnimatedStyle(() => ({
      opacity: floatingOpacity.value,
      transform: [
        { translateY: floatingY.value },
        { scale: floatingScale.value },
      ],
    }));

    const position = {
      top: Math.random() * 50 + 20,
      [Math.random() > 0.5 ? 'left' : 'right']: Math.random() * 30 + 10,
    };

    return (
      <Animated.View
        style={[
          styles.floatingElement,
          { backgroundColor: color + '40' },
          floatingStyle,
          position,
        ]}
      />
    );
  };

  return (
    <View style={styles.container}>
      {/* Background Gradient */}
      <LinearGradient
        colors={[theme.colors.neutral.white, theme.colors.primary[25], theme.colors.secondary[25]]}
        style={styles.backgroundGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      {/* Skip Button */}
      {onSkip && currentIndex < ENHANCED_STEPS.length - 1 && (
        <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipText}>Skip intro</Text>
        </TouchableOpacity>
      )}

      {/* Progress Bar */}
      <View style={styles.progressContainer}>
        <View style={styles.progressBar}>
          <Animated.View style={[styles.progressFill, progressStyle]} />
        </View>
        <Text style={styles.progressText}>
          Step {currentIndex + 1} of {ENHANCED_STEPS.length}
        </Text>
      </View>

      {/* Main Content */}
      <Animated.View style={[styles.mainContent, containerStyle]}>
        <ScrollView
          ref={scrollViewRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={false} // Disable manual scrolling for controlled experience
          decelerationRate="fast"
          bounces={false}
        >
          {ENHANCED_STEPS.map((step, index) => (
            <OnboardingStep key={step.id} step={step} index={index} />
          ))}
        </ScrollView>
      </Animated.View>

      {/* Bottom Action Area */}
      <View style={styles.bottomSection}>
        {/* Dots Indicator */}
        <View style={styles.dotsContainer}>
          {ENHANCED_STEPS.map((_, index) => {
            const dotScale = useSharedValue(currentIndex === index ? 1.2 : 1);
            
            useEffect(() => {
              dotScale.value = withSpring(currentIndex === index ? 1.2 : 1);
            }, [currentIndex]);

            const dotStyle = useAnimatedStyle(() => ({
              transform: [{ scale: dotScale.value }],
            }));

            return (
              <Animated.View
                key={index}
                style={[
                  styles.dot,
                  currentIndex === index ? styles.activeDot : styles.inactiveDot,
                  dotStyle,
                ]}
              />
            );
          })}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          {ENHANCED_STEPS[currentIndex]?.quickAction && (
            <Animated.View style={[styles.quickActionWrapper, buttonStyle]}>
              <TouchableOpacity
                style={styles.quickActionButton}
                onPress={handleQuickActionPress}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={[theme.colors.accent.mint, theme.colors.accent.mint + 'CC']}
                  style={styles.quickActionGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <Ionicons name="camera" size={20} color={theme.colors.neutral.white} />
                  <Text style={styles.quickActionText}>
                    {ENHANCED_STEPS[currentIndex].quickAction}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </Animated.View>
          )}

          <Animated.View style={buttonStyle}>
            <TouchableOpacity
              style={styles.ctaButton}
              onPress={handleButtonPress}
              activeOpacity={0.9}
            >
              <LinearGradient
                colors={[theme.colors.primary[500], theme.colors.primary[600]]}
                style={styles.ctaGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Text style={styles.ctaText}>
                  {ENHANCED_STEPS[currentIndex]?.cta || 'Continue'}
                </Text>
                <Ionicons
                  name={ENHANCED_STEPS[currentIndex]?.isLast ? "checkmark" : "arrow-forward"}
                  size={20}
                  color={theme.colors.neutral.white}
                  style={styles.ctaIcon}
                />
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </View>

      {/* Quick Start Overlay */}
      {showQuickStart && (
        <BlurView intensity={80} style={styles.quickStartOverlay}>
          <View style={styles.quickStartContent}>
            <Ionicons name="camera" size={60} color={theme.colors.primary[500]} />
            <Text style={styles.quickStartText}>Opening camera...</Text>
            <Text style={styles.quickStartSubtext}>Get ready to try on your first outfit!</Text>
          </View>
        </BlurView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.neutral.white,
  },
  backgroundGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  skipButton: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 60 : 40,
    right: theme.spacing.lg,
    zIndex: 10,
    padding: theme.spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: theme.radius.lg,
    ...theme.shadows.sm,
  },
  skipText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[600],
    fontWeight: theme.typography.fontWeights.medium,
  },
  progressContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: Platform.OS === 'ios' ? 100 : 80,
    paddingBottom: theme.spacing.base,
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  progressBar: {
    width: '60%',
    height: 6,
    backgroundColor: theme.colors.neutral[200],
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.primary[500],
    borderRadius: 3,
    ...theme.shadows.sm,
  },
  progressText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[600],
    fontWeight: theme.typography.fontWeights.medium,
  },
  mainContent: {
    flex: 1,
    paddingTop: theme.spacing.base,
  },
  stepContainer: {
    width,
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
    justifyContent: 'flex-start',
  },
  illustrationContainer: {
    height: 240,
    marginHorizontal: theme.spacing.base,
    borderRadius: theme.radius['2xl'],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing['2xl'],
    position: 'relative',
    overflow: 'hidden',
    ...theme.shadows.lg,
  },
  illustrationWrapper: {
    position: 'relative',
    width: 120,
    height: 120,
    justifyContent: 'center',
    alignItems: 'center',
  },
  socialProofBadge: {
    position: 'absolute',
    top: theme.spacing.lg,
    right: theme.spacing.lg,
    backgroundColor: theme.colors.success,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.lg,
  },
  socialProofText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.bold,
  },
  floatingElement: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    opacity: 0.6,
  },
  contentContainer: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.base,
  },
  stepTitle: {
    fontSize: theme.typography.fontSizes['3xl'],
    fontWeight: theme.typography.fontWeights.bold,
    textAlign: 'center',
    marginBottom: theme.spacing.base,
    lineHeight: theme.typography.lineHeights.tight * theme.typography.fontSizes['3xl'],
  },
  stepSubtitle: {
    fontSize: theme.typography.fontSizes.lg,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.lg,
    marginBottom: theme.spacing.lg,
  },
  benefitsList: {
    gap: theme.spacing.sm,
    alignSelf: 'stretch',
    paddingHorizontal: theme.spacing.base,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.base,
    borderRadius: theme.radius.lg,
  },
  benefitText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[700],
    fontWeight: theme.typography.fontWeights.medium,
    flex: 1,
  },
  bottomSection: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    gap: theme.spacing.lg,
    alignItems: 'center',
  },
  dotsContainer: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  activeDot: {
    backgroundColor: theme.colors.primary[500],
    width: 24,
  },
  inactiveDot: {
    backgroundColor: theme.colors.neutral[300],
  },
  actionsContainer: {
    gap: theme.spacing.base,
    width: '100%',
  },
  quickActionWrapper: {
    alignSelf: 'center',
  },
  quickActionButton: {
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
  },
  quickActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    gap: theme.spacing.xs,
  },
  quickActionText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  ctaButton: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    ...theme.shadows.lg,
  },
  ctaGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing['2xl'],
    gap: theme.spacing.sm,
  },
  ctaText: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral.white,
  },
  ctaIcon: {
    marginLeft: theme.spacing.xs,
  },
  quickStartOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  quickStartContent: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    padding: theme.spacing['2xl'],
    borderRadius: theme.radius['2xl'],
    alignItems: 'center',
    gap: theme.spacing.base,
    ...theme.shadows.xl,
  },
  quickStartText: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
  },
  quickStartSubtext: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    textAlign: 'center',
  },
});

export default OnboardingEnhanced;