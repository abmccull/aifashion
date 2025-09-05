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
import { BlurView } from 'expo-blur';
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
import { SUBSCRIPTION_PLANS, CONVERSION, APP_CONFIG } from '../constants';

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
  fromScreen = 'general',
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
      
      {plan.discount && (
        <View style={styles.discountBadge}>
          <Text style={styles.discountText}>{plan.discount}</Text>
        </View>
      )}

      <View style={styles.planHeader}>
        <Text style={styles.planName}>{plan.name}</Text>
        <View style={styles.priceContainer}>
          {plan.originalPrice && (
            <Text style={styles.originalPrice}>${plan.originalPrice}</Text>
          )}
          <Text style={styles.price}>${plan.price}</Text>
          <Text style={styles.period}>/{plan.period}</Text>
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
      <BlurView intensity={80} tint="dark" style={styles.overlay}>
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

            {/* Social Proof */}
            <View style={styles.socialProof}>
              <View style={styles.socialProofRow}>
                <View style={styles.ratingContainer}>
                  {[...Array(5)].map((_, i) => (
                    <Ionicons 
                      key={i} 
                      name="star" 
                      size={14} 
                      color={theme.colors.accent.gold} 
                    />
                  ))}
                  <Text style={styles.ratingText}>
                    {APP_CONFIG.socialProof.rating} ({APP_CONFIG.socialProof.reviewCount} reviews)
                  </Text>
                </View>
              </View>
              <Text style={styles.userCount}>
                Join {APP_CONFIG.socialProof.userCount} fashion lovers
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

            {/* Testimonial */}
            <View style={styles.testimonial}>
              <Text style={styles.testimonialText}>
                {CONVERSION.socialProof[0]}
              </Text>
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
      </BlurView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  container: {
    backgroundColor: theme.colors.neutral.white,
    borderTopLeftRadius: theme.radius['2xl'],
    borderTopRightRadius: theme.radius['2xl'],
    maxHeight: height * 0.9,
    paddingTop: theme.spacing.base,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
  },
  closeButton: {
    padding: theme.spacing.sm,
  },
  content: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
  },
  urgencyBanner: {
    padding: theme.spacing.base,
    borderRadius: theme.radius.md,
    marginBottom: theme.spacing.lg,
    alignItems: 'center',
  },
  urgencyText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.semibold,
    textAlign: 'center',
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: theme.spacing['2xl'],
  },
  title: {
    fontSize: theme.typography.fontSizes['4xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    textAlign: 'center',
    marginBottom: theme.spacing.sm,
  },
  subtitle: {
    fontSize: theme.typography.fontSizes.lg,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.lg,
  },
  socialProof: {
    alignItems: 'center',
    marginBottom: theme.spacing['2xl'],
    paddingVertical: theme.spacing.lg,
    backgroundColor: theme.colors.neutral[50],
    borderRadius: theme.radius.lg,
  },
  socialProofRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  ratingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  ratingText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[700],
    marginLeft: theme.spacing.sm,
  },
  userCount: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    fontWeight: theme.typography.fontWeights.medium,
  },
  plansContainer: {
    gap: theme.spacing.base,
    marginBottom: theme.spacing['2xl'],
  },
  planCard: {
    backgroundColor: theme.colors.neutral.white,
    borderRadius: theme.radius.xl,
    padding: theme.spacing.lg,
    borderWidth: 2,
    borderColor: theme.colors.neutral[200],
    position: 'relative',
    overflow: 'hidden',
  },
  planCardSelected: {
    borderColor: theme.colors.primary[500],
    ...theme.shadows.lg,
  },
  planCardPopular: {
    borderColor: theme.colors.primary[500],
    ...theme.shadows.xl,
  },
  popularBadge: {
    position: 'absolute',
    top: -1,
    right: theme.spacing.lg,
    backgroundColor: theme.colors.primary[500],
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.xs,
    borderBottomLeftRadius: theme.radius.md,
    borderBottomRightRadius: theme.radius.md,
    overflow: 'hidden',
  },
  shimmerOverlay: {
    position: 'absolute',
    top: 0,
    left: -width,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  popularText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  discountBadge: {
    position: 'absolute',
    top: theme.spacing.base,
    left: -theme.spacing.sm,
    backgroundColor: theme.colors.error,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radius.sm,
    transform: [{ rotate: '-15deg' }],
  },
  discountText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.bold,
  },
  planHeader: {
    marginBottom: theme.spacing.lg,
  },
  planName: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.xs,
  },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: theme.spacing.xs,
  },
  originalPrice: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[500],
    textDecorationLine: 'line-through',
  },
  price: {
    fontSize: theme.typography.fontSizes['3xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.primary[500],
  },
  period: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
  },
  featuresContainer: {
    gap: theme.spacing.sm,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  featureText: {
    flex: 1,
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[700],
    lineHeight: theme.typography.lineHeights.normal * theme.typography.fontSizes.base,
  },
  testimonial: {
    backgroundColor: theme.colors.primary[50],
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    marginBottom: theme.spacing.lg,
  },
  testimonialText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.primary[700],
    fontStyle: 'italic',
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
  },
  ctaContainer: {
    padding: theme.spacing.lg,
    paddingBottom: Platform.OS === 'ios' ? theme.spacing['2xl'] : theme.spacing.lg,
    backgroundColor: theme.colors.neutral.white,
    borderTopWidth: 1,
    borderTopColor: theme.colors.neutral[200],
  },
  ctaButton: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    marginBottom: theme.spacing.sm,
    ...theme.shadows.lg,
  },
  ctaButtonLoading: {
    opacity: 0.7,
  },
  ctaGradient: {
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
  },
  ctaText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
  },
  disclaimer: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[500],
    textAlign: 'center',
  },
});

export default PaywallOptimized;