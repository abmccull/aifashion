import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Alert,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';

import { RootStackParamList } from '@/types';
import { COLORS, SPACING, TYPOGRAPHY, RADIUS, SUBSCRIPTION_PLANS } from '@/constants';

type Props = StackScreenProps<RootStackParamList, 'Paywall'>;

interface PlanFeature {
  text: string;
  included: boolean;
}

interface Plan {
  id: string;
  name: string;
  price: number;
  period?: string;
  features: PlanFeature[];
  popular?: boolean;
}

export default function PaywallScreen({ navigation }: Props) {
  const [selectedPlan, setSelectedPlan] = useState<string>('premium_monthly');
  const [isLoading, setIsLoading] = useState(false);

  const plans: Plan[] = [
    {
      id: 'free',
      name: 'Free',
      price: 0,
      features: [
        { text: '5 banana analyses per month', included: true },
        { text: 'Basic ripeness detection', included: true },
        { text: 'Advanced AI analysis', included: false },
        { text: 'Unlimited scans', included: false },
        { text: 'Ripeness tracking & alerts', included: false },
        { text: 'Export analysis history', included: false },
        { text: 'Priority support', included: false },
      ],
    },
    {
      id: 'premium_monthly',
      name: 'Premium',
      price: 2.99,
      period: 'month',
      popular: true,
      features: [
        { text: 'Unlimited banana analyses', included: true },
        { text: 'Advanced AI analysis', included: true },
        { text: 'Ripeness tracking & alerts', included: true },
        { text: 'Export analysis history', included: true },
        { text: 'Priority support', included: true },
        { text: '30-day free trial', included: true },
      ],
    },
  ];

  const handlePlanSelect = (planId: string) => {
    setSelectedPlan(planId);
  };

  const handleSubscribe = async () => {
    if (selectedPlan === 'free') {
      navigation.goBack();
      return;
    }

    try {
      setIsLoading(true);
      
      // Simulate subscription process
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      Alert.alert(
        'Success!',
        'Your Premium subscription is now active. Enjoy unlimited banana scanning!',
        [{ text: 'OK', onPress: () => navigation.navigate('Home') }]
      );
    } catch (error) {
      console.error('Subscription error:', error);
      Alert.alert('Error', 'Failed to process subscription. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRestore = async () => {
    try {
      setIsLoading(true);
      
      // Simulate restore purchases
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      Alert.alert('No Purchases Found', 'No previous purchases were found to restore.');
    } catch (error) {
      console.error('Restore error:', error);
      Alert.alert('Error', 'Failed to restore purchases. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const selectedPlanData = plans.find(plan => plan.id === selectedPlan);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Unlock Premium Features</Text>
          <Text style={styles.subtitle}>
            Get unlimited banana scanning and advanced AI analysis
          </Text>
        </View>

        {/* Benefits Section */}
        <View style={styles.benefitsContainer}>
          <Text style={styles.benefitsTitle}>Why go Premium?</Text>
          <View style={styles.benefitItem}>
            <Text style={styles.benefitIcon}>🚀</Text>
            <View style={styles.benefitContent}>
              <Text style={styles.benefitTitle}>Unlimited Scans</Text>
              <Text style={styles.benefitDescription}>
                Scan as many bananas as you want, whenever you want
              </Text>
            </View>
          </View>
          <View style={styles.benefitItem}>
            <Text style={styles.benefitIcon}>🎯</Text>
            <View style={styles.benefitContent}>
              <Text style={styles.benefitTitle}>Advanced AI Analysis</Text>
              <Text style={styles.benefitDescription}>
                Get more accurate ripeness detection with detailed insights
              </Text>
            </View>
          </View>
          <View style={styles.benefitItem}>
            <Text style={styles.benefitIcon}>📊</Text>
            <View style={styles.benefitContent}>
              <Text style={styles.benefitTitle}>Tracking & History</Text>
              <Text style={styles.benefitDescription}>
                Track ripeness over time and export your analysis history
              </Text>
            </View>
          </View>
        </View>

        {/* Plans */}
        <View style={styles.plansContainer}>
          <Text style={styles.plansTitle}>Choose Your Plan</Text>
          {plans.map((plan) => (
            <TouchableOpacity
              key={plan.id}
              style={[
                styles.planCard,
                selectedPlan === plan.id && styles.planCardSelected,
                plan.popular && styles.planCardPopular,
              ]}
              onPress={() => handlePlanSelect(plan.id)}
            >
              {plan.popular && (
                <View style={styles.popularBadge}>
                  <Text style={styles.popularBadgeText}>MOST POPULAR</Text>
                </View>
              )}
              
              <View style={styles.planHeader}>
                <Text style={styles.planName}>{plan.name}</Text>
                <View style={styles.planPricing}>
                  <Text style={styles.planPrice}>
                    ${plan.price.toFixed(2)}
                    {plan.period && <Text style={styles.planPeriod}>/{plan.period}</Text>}
                  </Text>
                </View>
              </View>

              <View style={styles.planFeatures}>
                {plan.features.map((feature, index) => (
                  <View key={index} style={styles.planFeature}>
                    <Text style={[
                      styles.planFeatureIcon,
                      feature.included ? styles.featureIncluded : styles.featureNotIncluded
                    ]}>
                      {feature.included ? '✓' : '✕'}
                    </Text>
                    <Text style={[
                      styles.planFeatureText,
                      !feature.included && styles.planFeatureTextDisabled
                    ]}>
                      {feature.text}
                    </Text>
                  </View>
                ))}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Action Buttons */}
      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={[styles.subscribeButton, isLoading && styles.buttonDisabled]}
          onPress={handleSubscribe}
          disabled={isLoading}
        >
          <Text style={styles.subscribeButtonText}>
            {isLoading ? 'Processing...' : 
             selectedPlan === 'free' ? 'Continue with Free' : 
             `Start Free Trial - ${selectedPlanData?.price ? `$${selectedPlanData.price}/month after` : ''}`}
          </Text>
        </TouchableOpacity>
        
        <View style={styles.footerLinks}>
          <TouchableOpacity onPress={handleRestore} disabled={isLoading}>
            <Text style={styles.linkText}>Restore Purchases</Text>
          </TouchableOpacity>
          <Text style={styles.linkSeparator}> • </Text>
          <TouchableOpacity onPress={() => navigation.goBack()} disabled={isLoading}>
            <Text style={styles.linkText}>Maybe Later</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.disclaimer}>
          Subscription automatically renews unless auto-renew is turned off at least 24 hours before the end of the current period.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.neutral[50],
  },
  scrollView: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  title: {
    fontSize: TYPOGRAPHY.fontSizes['3xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    color: COLORS.neutral[900],
    textAlign: 'center',
    marginBottom: SPACING.sm,
  },
  subtitle: {
    fontSize: TYPOGRAPHY.fontSizes.lg,
    color: COLORS.neutral[600],
    textAlign: 'center',
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.lg,
  },
  benefitsContainer: {
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.xl,
  },
  benefitsTitle: {
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.lg,
  },
  benefitItem: {
    flexDirection: 'row',
    marginBottom: SPACING.lg,
    alignItems: 'flex-start',
  },
  benefitIcon: {
    fontSize: 32,
    marginRight: SPACING.md,
    marginTop: SPACING.xs,
  },
  benefitContent: {
    flex: 1,
  },
  benefitTitle: {
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.xs,
  },
  benefitDescription: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[600],
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.base,
  },
  plansContainer: {
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.xl,
  },
  plansTitle: {
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.lg,
  },
  planCard: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    borderWidth: 2,
    borderColor: COLORS.neutral[200],
    position: 'relative',
  },
  planCardSelected: {
    borderColor: COLORS.primary[500],
  },
  planCardPopular: {
    borderColor: COLORS.primary[500],
    shadowColor: COLORS.primary[500],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  popularBadge: {
    position: 'absolute',
    top: -8,
    left: SPACING.lg,
    backgroundColor: COLORS.primary[500],
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  popularBadgeText: {
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    color: '#fff',
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.lg,
  },
  planName: {
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    color: COLORS.neutral[900],
  },
  planPricing: {
    alignItems: 'flex-end',
  },
  planPrice: {
    fontSize: TYPOGRAPHY.fontSizes['2xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    color: COLORS.primary[600],
  },
  planPeriod: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.normal,
    color: COLORS.neutral[600],
  },
  planFeatures: {
    marginTop: SPACING.sm,
  },
  planFeature: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  planFeatureIcon: {
    fontSize: 16,
    marginRight: SPACING.sm,
    width: 20,
  },
  featureIncluded: {
    color: COLORS.success,
  },
  featureNotIncluded: {
    color: COLORS.neutral[400],
  },
  planFeatureText: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[700],
    flex: 1,
  },
  planFeatureTextDisabled: {
    color: COLORS.neutral[400],
  },
  actionButtons: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.neutral[200],
    backgroundColor: '#fff',
  },
  subscribeButton: {
    backgroundColor: COLORS.primary[500],
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  subscribeButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  linkText: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.primary[600],
    fontWeight: TYPOGRAPHY.fontWeights.medium,
  },
  linkSeparator: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[400],
  },
  disclaimer: {
    fontSize: TYPOGRAPHY.fontSizes.xs,
    color: COLORS.neutral[500],
    textAlign: 'center',
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.xs,
  },
});