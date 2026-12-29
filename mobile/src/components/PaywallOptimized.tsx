import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Dimensions,
  Modal,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withTiming,
  interpolate,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../theme/theme';
import { SUBSCRIPTION_PLANS, CONVERSION } from '../constants';

const { width, height } = Dimensions.get('window');

interface PaywallOptimizedProps {
  visible: boolean;
  onClose: () => void;
  onSubscribe: (planId: string) => void;
  triesRemaining: number;
  fromScreen?: string;
}

export const PaywallOptimized: React.FC<PaywallOptimizedProps> = ({
  visible,
  onClose,
  onSubscribe,
  triesRemaining,
}) => {
  const [selectedPlan, setSelectedPlan] = useState(SUBSCRIPTION_PLANS.monthly.id);
  const [urgencyIndex, setUrgencyIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  // Animations
  const slideUp = useSharedValue(0);
  const pulseValue = useSharedValue(1);
  const shimmer = useSharedValue(-width);

  useEffect(() => {
    if (visible) {
      slideUp.value = withSpring(1, { damping: 15, stiffness: 150 });
      
      // Pulse animation for CTA button
      pulseValue.value = withRepeat(
        withTiming(1.05, { duration: 1000 }),
        -1,
        true
      );
      
      // Shimmer effect for premium badge
      shimmer.value = withRepeat(
        withTiming(width, { duration: 2000 }),
        -1,
        false
      );
    } else {
      slideUp.value = withTiming(0, { duration: 300 });
    }
  }, [visible]);

  useEffect(() => {
    // Rotate urgency messages every 3 seconds
    const interval = setInterval(() => {
      setUrgencyIndex((prev) => (prev + 1) % CONVERSION.urgencyMessages.length);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(slideUp.value, [0, 1], [height, 0]) }],
  }));

  const ctaButtonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseValue.value }],
  }));

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmer.value }],
  }));

  const getUrgencyLevel = () => {
    if (triesRemaining <= CONVERSION.freeTriesRemaining.none) return 'critical';
    if (triesRemaining <= CONVERSION.freeTriesRemaining.low) return 'high';
    if (triesRemaining <= CONVERSION.freeTriesRemaining.medium) return 'medium';
    return 'low';
  };

  const getUrgencyColor = () => {
    const level = getUrgencyLevel();
    switch (level) {
      case 'critical': return theme.colors.error;
      case 'high': return '#FF6B35';
      case 'medium': return theme.colors.warning;
      default: return theme.colors.primary[500];
    }
  };

  const handleSubscribe = async (planId: string) => {
    setIsLoading(true);
    try {
      await onSubscribe(planId);
    } finally {
      setIsLoading(false);
    }
  };

  const PlanCard = ({ plan, isSelected, onSelect }: any) => (
    <TouchableOpacity
      style={[
        styles.planCard,
        isSelected && styles.planCardSelected,
        plan.popular && styles.planCardPopular,
      ]}
      onPress={() => onSelect(plan.id)}
      activeOpacity={0.8}
    >
      {plan.popular && (
        <View style={styles.popularBadge}>
          <Animated.View style={[styles.shimmerOverlay, shimmerStyle]} />
          <Text style={styles.popularText}>{plan.badge}</Text>
        </View>
      )}
      
      <View style={styles.planHeader}>
        <Text style={styles.planName}>{plan.name}</Text>
        <View style={styles.priceContainer}>
          <Text style={styles.period}>Price shown at checkout</Text>
        </View>
      </View>

      <View style={styles.featuresContainer}>
        {plan.features.map((feature: string, index: number) => (
          <View key={index} style={styles.featureRow}>
            <Ionicons 
              name="checkmark-circle" 
              size={16} 
              color={theme.colors.success} 
            />
            <Text style={styles.featureText}>{feature}</Text>
          </View>
        ))}
      </View>
    </TouchableOpacity>
  );

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
    >
      <View style={[styles.overlay, { backgroundColor: 'rgba(0, 0, 0, 0.55)' }]}>
        <Animated.View style={[styles.container, containerStyle]}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={24} color={theme.colors.neutral[600]} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={styles.content}>
            {/* Urgency Message */}
            <LinearGradient
              colors={[getUrgencyColor(), `${getUrgencyColor()}AA`]}
              style={styles.urgencyBanner}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Text style={styles.urgencyText}>
                {CONVERSION.urgencyMessages[urgencyIndex]}
              </Text>
            </LinearGradient>

            {/* Main Title */}
            <View style={styles.titleSection}>
              <Text style={styles.title}>Unlock Your Style Potential</Text>
              <Text style={styles.subtitle}>
                {triesRemaining === 0 
                  ? "You've used all free try-ons. Upgrade for unlimited styling!"
                  : `${triesRemaining} free try-on${triesRemaining > 1 ? 's' : ''} remaining`
                }
              </Text>
            </View>

            {/* Plans */}
            <View style={styles.plansContainer}>
              <PlanCard
                plan={SUBSCRIPTION_PLANS.monthly}
                isSelected={selectedPlan === SUBSCRIPTION_PLANS.monthly.id}
                onSelect={setSelectedPlan}
              />
              <PlanCard
                plan={SUBSCRIPTION_PLANS.weekly}
                isSelected={selectedPlan === SUBSCRIPTION_PLANS.weekly.id}
                onSelect={setSelectedPlan}
              />
            </View>

          </ScrollView>

          {/* CTA Button */}
          <View style={styles.ctaContainer}>
            <Animated.View style={ctaButtonStyle}>
              <TouchableOpacity
                style={[
                  styles.ctaButton,
                  isLoading && styles.ctaButtonLoading,
                ]}
                onPress={() => handleSubscribe(selectedPlan)}
                disabled={isLoading}
              >
                <LinearGradient
                  colors={[theme.colors.primary[500], theme.colors.primary[600]]}
                  style={styles.ctaGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Text style={styles.ctaText}>
                    {isLoading 
                      ? 'Processing...' 
                      : selectedPlan === SUBSCRIPTION_PLANS.weekly.id
                        ? SUBSCRIPTION_PLANS.weekly.cta
                        : SUBSCRIPTION_PLANS.monthly.cta
                    }
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </Animated.View>
            
            <Text style={styles.disclaimer}>
              Cancel anytime. No commitments.
            </Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  closeButton: {
    padding: theme.spacing.sm,
  },
  container: {
    backgroundColor: theme.colors.neutral.white,
    borderTopLeftRadius: theme.radius['2xl'],
    borderTopRightRadius: theme.radius['2xl'],
    maxHeight: height * 0.9,
    paddingTop: theme.spacing.base,
  },
  content: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
  },
  ctaButton: {
    borderRadius: theme.radius.xl,
    marginBottom: theme.spacing.sm,
    overflow: 'hidden',
    ...theme.shadows.lg,
  },
  ctaButtonLoading: {
    opacity: 0.7,
  },
  ctaContainer: {
    backgroundColor: theme.colors.neutral.white,
    borderTopColor: theme.colors.neutral[200],
    borderTopWidth: 1,
    padding: theme.spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? theme.spacing['2xl'] : theme.spacing.lg,
  },
  ctaGradient: {
    alignItems: 'center',
    paddingVertical: theme.spacing.lg,
  },
  ctaText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
  },
  disclaimer: {
    color: theme.colors.neutral[500],
    fontSize: theme.typography.fontSizes.sm,
    textAlign: 'center',
  },
  featureRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  featureText: {
    color: theme.colors.neutral[700],
    flex: 1,
    fontSize: theme.typography.fontSizes.base,
    lineHeight: theme.typography.lineHeights.normal * theme.typography.fontSizes.base,
  },
  featuresContainer: {
    gap: theme.spacing.sm,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  period: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.base,
  },
  planCard: {
    backgroundColor: theme.colors.neutral.white,
    borderColor: theme.colors.neutral[200],
    borderRadius: theme.radius.xl,
    borderWidth: 2,
    overflow: 'hidden',
    padding: theme.spacing.lg,
    position: 'relative',
  },
  planCardPopular: {
    borderColor: theme.colors.primary[500],
    ...theme.shadows.xl,
  },
  planCardSelected: {
    borderColor: theme.colors.primary[500],
    ...theme.shadows.lg,
  },
  planHeader: {
    marginBottom: theme.spacing.lg,
  },
  planName: {
    color: theme.colors.neutral[900],
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    marginBottom: theme.spacing.xs,
  },
  plansContainer: {
    gap: theme.spacing.base,
    marginBottom: theme.spacing['2xl'],
  },
  popularBadge: {
    backgroundColor: theme.colors.primary[500],
    borderBottomLeftRadius: theme.radius.md,
    borderBottomRightRadius: theme.radius.md,
    overflow: 'hidden',
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.xs,
    position: 'absolute',
    right: theme.spacing.lg,
    top: -1,
  },
  popularText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  priceContainer: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  shimmerOverlay: {
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    height: '100%',
    left: -width,
    position: 'absolute',
    top: 0,
    width: '100%',
  },
  subtitle: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.lg,
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.lg,
    textAlign: 'center',
  },
  title: {
    color: theme.colors.neutral[900],
    fontSize: theme.typography.fontSizes['4xl'],
    fontWeight: theme.typography.fontWeights.bold,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: theme.spacing['2xl'],
  },
  urgencyBanner: {
    alignItems: 'center',
    borderRadius: theme.radius.md,
    marginBottom: theme.spacing.lg,
    padding: theme.spacing.base,
  },
  urgencyText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.semibold,
    textAlign: 'center',
  },
});

export default PaywallOptimized;