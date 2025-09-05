import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  StyleSheet,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  runOnJS,
  withSequence,
  withDelay,
} from 'react-native-reanimated';
import LottieView from 'lottie-react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { ONBOARDING_STEPS } from '../constants';

const { width, height } = Dimensions.get('window');

interface OnboardingCarouselProps {
  onComplete: () => void;
  onSkip?: () => void;
}

export const OnboardingCarousel: React.FC<OnboardingCarouselProps> = ({
  onComplete,
  onSkip,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);
  
  // Animation values
  const fadeIn = useSharedValue(0);
  const slideUp = useSharedValue(50);
  const buttonScale = useSharedValue(1);
  const progressWidth = useSharedValue(0);

  useEffect(() => {
    // Initial animation
    fadeIn.value = withDelay(300, withTiming(1, { duration: 800 }));
    slideUp.value = withDelay(300, withSpring(0, { damping: 15, stiffness: 150 }));
    
    // Progress bar animation
    progressWidth.value = withTiming(((currentIndex + 1) / ONBOARDING_STEPS.length) * 100, {
      duration: 600,
    });
  }, [currentIndex]);

  const handleNext = () => {
    if (currentIndex < ONBOARDING_STEPS.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      scrollViewRef.current?.scrollTo({
        x: nextIndex * width,
        animated: true,
      });
    } else {
      onComplete();
    }
  };

  const handleSkip = () => {
    onSkip?.();
  };

  const handleScroll = (event: any) => {
    const scrollX = event.nativeEvent.contentOffset.x;
    const newIndex = Math.round(scrollX / width);
    if (newIndex !== currentIndex && newIndex >= 0 && newIndex < ONBOARDING_STEPS.length) {
      setCurrentIndex(newIndex);
    }
  };

  const handleButtonPress = () => {
    buttonScale.value = withSequence(
      withTiming(0.95, { duration: 100 }),
      withTiming(1, { duration: 100 })
    );
    setTimeout(() => handleNext(), 150);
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

  const OnboardingStep = ({ step, index }: { step: any; index: number }) => {
    const isActive = currentIndex === index;
    const stepScale = useSharedValue(isActive ? 1 : 0.9);
    const stepOpacity = useSharedValue(isActive ? 1 : 0.5);

    useEffect(() => {
      stepScale.value = withSpring(isActive ? 1 : 0.9, { damping: 15, stiffness: 150 });
      stepOpacity.value = withTiming(isActive ? 1 : 0.5, { duration: 300 });
    }, [isActive]);

    const stepStyle = useAnimatedStyle(() => ({
      transform: [{ scale: stepScale.value }],
      opacity: stepOpacity.value,
    }));

    return (
      <Animated.View style={[styles.stepContainer, stepStyle]}>
        {/* Animation/Illustration */}
        <View style={styles.animationContainer}>
          {/* Placeholder for Lottie animation */}
          <View style={styles.animationPlaceholder}>
            <View style={[styles.animationCircle, { backgroundColor: theme.colors.primary[100] }]}>
              <Ionicons
                name={getStepIcon(index)}
                size={60}
                color={theme.colors.primary[500]}
              />
            </View>
            
            {/* Floating elements for visual interest */}
            <FloatingElement delay={0} />
            <FloatingElement delay={500} />
            <FloatingElement delay={1000} />
          </View>
        </View>

        {/* Content */}
        <View style={styles.contentContainer}>
          <Text style={styles.stepTitle}>{step.title}</Text>
          <Text style={styles.stepSubtitle}>{step.subtitle}</Text>
        </View>
      </Animated.View>
    );
  };

  const FloatingElement = ({ delay }: { delay: number }) => {
    const floatingY = useSharedValue(0);
    const floatingOpacity = useSharedValue(0);

    useEffect(() => {
      floatingOpacity.value = withDelay(delay, withTiming(1, { duration: 800 }));
      floatingY.value = withDelay(
        delay,
        withSequence(
          withTiming(-20, { duration: 2000 }),
          withTiming(0, { duration: 2000 })
        )
      );
    }, [currentIndex]);

    const floatingStyle = useAnimatedStyle(() => ({
      opacity: floatingOpacity.value,
      transform: [{ translateY: floatingY.value }],
    }));

    return (
      <Animated.View
        style={[
          styles.floatingElement,
          floatingStyle,
          { top: Math.random() * 100, left: Math.random() * 100 },
        ]}
      />
    );
  };

  const getStepIcon = (index: number) => {
    const icons = ['shirt-outline', 'sparkles-outline', 'library-outline'];
    return icons[index] || 'shirt-outline';
  };

  return (
    <View style={styles.container}>
      {/* Background Gradient */}
      <LinearGradient
        colors={[
          theme.colors.primary[50],
          theme.colors.neutral.white,
          theme.colors.secondary[50],
        ]}
        style={styles.backgroundGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      {/* Skip Button */}
      {onSkip && (
        <TouchableOpacity style={styles.skipButton} onPress={handleSkip}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      )}

      {/* Progress Bar */}
      <View style={styles.progressContainer}>
        <View style={styles.progressBar}>
          <Animated.View style={[styles.progressFill, progressStyle]} />
        </View>
        <Text style={styles.progressText}>
          {currentIndex + 1} of {ONBOARDING_STEPS.length}
        </Text>
      </View>

      {/* Main Content */}
      <Animated.View style={[styles.mainContent, containerStyle]}>
        <ScrollView
          ref={scrollViewRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={handleScroll}
          scrollEventThrottle={16}
          decelerationRate="fast"
          bounces={false}
        >
          {ONBOARDING_STEPS.map((step, index) => (
            <OnboardingStep key={step.id} step={step} index={index} />
          ))}
        </ScrollView>
      </Animated.View>

      {/* Bottom Section */}
      <View style={styles.bottomSection}>
        {/* Dots Indicator */}
        <View style={styles.dotsContainer}>
          {ONBOARDING_STEPS.map((_, index) => (
            <View
              key={index}
              style={[
                styles.dot,
                currentIndex === index ? styles.activeDot : styles.inactiveDot,
              ]}
            />
          ))}
        </View>

        {/* CTA Button */}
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
                {currentIndex === ONBOARDING_STEPS.length - 1 ? 'Get Started' : 'Continue'}
              </Text>
              <Ionicons
                name="arrow-forward"
                size={20}
                color={theme.colors.neutral.white}
                style={styles.ctaIcon}
              />
            </LinearGradient>
          </TouchableOpacity>
        </Animated.View>
      </View>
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
  },
  skipText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    fontWeight: theme.typography.fontWeights.medium,
  },
  progressContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: Platform.OS === 'ios' ? 100 : 80,
    paddingBottom: theme.spacing.lg,
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  progressBar: {
    width: '100%',
    height: 4,
    backgroundColor: theme.colors.neutral[200],
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.primary[500],
    borderRadius: 2,
  },
  progressText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[600],
    fontWeight: theme.typography.fontWeights.medium,
  },
  mainContent: {
    flex: 1,
  },
  stepContainer: {
    width,
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
    justifyContent: 'center',
  },
  animationContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing['2xl'],
  },
  animationPlaceholder: {
    position: 'relative',
    width: 200,
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  animationCircle: {
    width: 160,
    height: 160,
    borderRadius: 80,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.xl,
  },
  floatingElement: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary[300],
    opacity: 0.7,
  },
  contentContainer: {
    paddingBottom: theme.spacing['2xl'],
  },
  stepTitle: {
    fontSize: theme.typography.fontSizes['4xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    textAlign: 'center',
    marginBottom: theme.spacing.lg,
    lineHeight: theme.typography.lineHeights.tight * theme.typography.fontSizes['4xl'],
  },
  stepSubtitle: {
    fontSize: theme.typography.fontSizes.lg,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.lg,
    paddingHorizontal: theme.spacing.lg,
  },
  bottomSection: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    gap: theme.spacing.xl,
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
    minWidth: 200,
  },
  ctaText: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral.white,
  },
  ctaIcon: {
    marginLeft: theme.spacing.xs,
  },
});

export default OnboardingCarousel;