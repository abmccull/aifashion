import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Modal,
  StatusBar,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { BlurView } from 'expo-blur';

import { theme } from '@/theme/theme';
import { LoadingFashion } from './LoadingFashion';

const { width, height } = Dimensions.get('window');

interface TryOnFlowProps {
  visible: boolean;
  onClose: () => void;
  userImageUri: string;
  outfitImageUri: string;
  onComplete: (resultUri: string) => void;
}

export const TryOnFlow: React.FC<TryOnFlowProps> = ({
  visible,
  onClose,
  userImageUri,
  outfitImageUri,
  onComplete,
}) => {
  const [currentStep, setCurrentStep] = useState<'preparing' | 'processing' | 'enhancing' | 'complete'>('preparing');
  const [progress, setProgress] = useState(0);
  const [estimatedTime, setEstimatedTime] = useState(45);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const stepAnim = useRef(new Animated.Value(0)).current;

  // Simulated processing steps
  const steps = [
    {
      id: 'preparing',
      title: 'Analyzing your photo',
      subtitle: 'Understanding your body shape and pose',
      icon: 'scan-outline',
      duration: 8000,
    },
    {
      id: 'processing',
      title: 'Fitting the outfit',
      subtitle: 'AI is matching the garment to your body',
      icon: 'shirt-outline',
      duration: 25000,
    },
    {
      id: 'enhancing',
      title: 'Final touches',
      subtitle: 'Perfecting lighting and shadows',
      icon: 'sparkles-outline',
      duration: 12000,
    },
  ];

  useEffect(() => {
    if (visible) {
      // Start entrance animation
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 100,
          friction: 7,
          useNativeDriver: true,
        }),
      ]).start();

      // Start processing simulation
      simulateProcessing();
    } else {
      // Reset animations
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.8);
      progressAnim.setValue(0);
      stepAnim.setValue(0);
      setCurrentStep('preparing');
      setProgress(0);
    }
  }, [visible]);

  const simulateProcessing = async () => {
    let totalProgress = 0;
    const totalDuration = steps.reduce((sum, step) => sum + step.duration, 0);
    
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      setCurrentStep(step.id as any);
      
      // Haptic feedback for step change
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      
      // Step change animation
      Animated.timing(stepAnim, {
        toValue: i + 1,
        duration: 500,
        useNativeDriver: true,
      }).start();
      
      // Simulate step progress
      const stepStart = totalProgress;
      const stepEnd = stepStart + (step.duration / totalDuration) * 100;
      
      const progressInterval = setInterval(() => {
        totalProgress += 2;
        if (totalProgress >= stepEnd) {
          clearInterval(progressInterval);
          return;
        }
        
        setProgress(totalProgress);
        setEstimatedTime(Math.max(5, Math.round((100 - totalProgress) * 0.6)));
        
        // Animate progress
        Animated.timing(progressAnim, {
          toValue: totalProgress / 100,
          duration: 100,
          useNativeDriver: false,
        }).start();
      }, step.duration / ((stepEnd - stepStart) / 2));
      
      // Wait for step to complete
      await new Promise(resolve => setTimeout(resolve, step.duration));
    }
    
    // Complete the process
    setCurrentStep('complete');
    setProgress(100);
    setEstimatedTime(0);
    
    // Success haptic
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    
    // Complete animation
    Animated.sequence([
      Animated.timing(progressAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: false,
      }),
      Animated.delay(800),
    ]).start(() => {
      // Simulate result and complete
      const mockResultUri = 'mock-result-uri';
      onComplete(mockResultUri);
    });
  };

  const handleCancel = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onClose();
  };

  const currentStepData = steps.find(step => step.id === currentStep);
  const isComplete = currentStep === 'complete';

  return (
    <Modal
      visible={visible}
      animationType="none"
      transparent={true}
      statusBarTranslucent={true}
    >
      <StatusBar barStyle="light-content" backgroundColor="rgba(0,0,0,0.9)" />
      
      {/* Background Blur */}
      <BlurView intensity={80} style={styles.blurContainer}>
        <View style={styles.overlay} />
      </BlurView>

      {/* Main Content */}
      <Animated.View
        style={[
          styles.container,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <LinearGradient
          colors={[
            'rgba(123, 104, 238, 0.1)',
            'rgba(236, 72, 153, 0.05)',
            'rgba(123, 104, 238, 0.1)',
          ]}
          style={styles.gradientContainer}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          {/* Close Button */}
          <TouchableOpacity 
            style={styles.closeButton} 
            onPress={handleCancel}
            disabled={progress > 80} // Disable when near completion
          >
            <Ionicons 
              name="close" 
              size={24} 
              color={progress > 80 ? theme.colors.neutral[400] : theme.colors.neutral.white} 
            />
          </TouchableOpacity>

          {/* Main Animation */}
          <View style={styles.animationContainer}>
            {isComplete ? (
              <Animated.View
                style={[
                  styles.successContainer,
                  {
                    transform: [
                      {
                        scale: stepAnim.interpolate({
                          inputRange: [0, steps.length],
                          outputRange: [0.8, 1.2],
                          extrapolate: 'clamp',
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View style={styles.successCircle}>
                  <Ionicons name="checkmark" size={60} color={theme.colors.success} />
                </View>
              </Animated.View>
            ) : (
              <LoadingFashion 
                size="large" 
                color={theme.colors.primary[500]}
                style={styles.loadingAnimation}
              />
            )}
          </View>

          {/* Step Indicator */}
          <View style={styles.stepContainer}>
            {currentStepData && (
              <Animated.View
                style={[
                  styles.stepContent,
                  {
                    opacity: stepAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, 1],
                    }),
                  },
                ]}
              >
                <View style={styles.stepIcon}>
                  <Ionicons
                    name={currentStepData.icon as keyof typeof Ionicons.glyphMap}
                    size={28}
                    color={theme.colors.primary[500]}
                  />
                </View>
                <Text style={styles.stepTitle}>
                  {isComplete ? 'Perfect! Your look is ready' : currentStepData.title}
                </Text>
                <Text style={styles.stepSubtitle}>
                  {isComplete ? 'Tap anywhere to see your new style' : currentStepData.subtitle}
                </Text>
              </Animated.View>
            )}
          </View>

          {/* Progress Bar */}
          {!isComplete && (
            <View style={styles.progressContainer}>
              <View style={styles.progressBar}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      width: progressAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                    },
                  ]}
                />
              </View>
              <View style={styles.progressInfo}>
                <Text style={styles.progressText}>{Math.round(progress)}%</Text>
                <Text style={styles.timeText}>
                  {estimatedTime > 0 ? `~${estimatedTime}s remaining` : 'Almost done...'}
                </Text>
              </View>
            </View>
          )}

          {/* Bottom Tips */}
          {!isComplete && (
            <View style={styles.tipsContainer}>
              <Text style={styles.tipsText}>
                💡 Pro tip: Better lighting = better results
              </Text>
            </View>
          )}
        </LinearGradient>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  blurContainer: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  gradientContainer: {
    width: width - theme.spacing.lg * 2,
    borderRadius: theme.radius['2xl'],
    paddingVertical: theme.spacing['3xl'],
    paddingHorizontal: theme.spacing.xl,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    ...theme.shadows['2xl'],
  },
  closeButton: {
    position: 'absolute',
    top: theme.spacing.lg,
    right: theme.spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  animationContainer: {
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  loadingAnimation: {
    transform: [{ scale: 1.5 }],
  },
  successContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  successCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: theme.colors.success + '20',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: theme.colors.success,
  },
  stepContainer: {
    minHeight: 100,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  stepContent: {
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  stepIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  stepTitle: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    textAlign: 'center',
    marginBottom: theme.spacing.xs,
  },
  stepSubtitle: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
  },
  progressContainer: {
    width: '100%',
    marginBottom: theme.spacing.xl,
  },
  progressBar: {
    height: 8,
    backgroundColor: theme.colors.neutral[200],
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: theme.spacing.base,
  },
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.primary[500],
    borderRadius: 4,
  },
  progressInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressText: {
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.primary[500],
  },
  timeText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[600],
  },
  tipsContainer: {
    backgroundColor: theme.colors.accent.mint + '20',
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.lg,
  },
  tipsText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[700],
    textAlign: 'center',
  },
});

export default TryOnFlow;