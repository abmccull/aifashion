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
import { COLORS, SPACING, TYPOGRAPHY, RADIUS } from '@/constants';

type Props = StackScreenProps<RootStackParamList, 'Paywall'>;

interface PlanFeature {
  text: string;
  included: boolean;
}

interface Plan {
  id: string;
  name: string;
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
      features: [
        { text: 'Limited virtual try-ons', included: true },
        { text: 'Save looks to your wardrobe', included: true },
        { text: 'Unlimited try-ons', included: false },
        { text: 'Priority rendering', included: false },
      ],
    },
    {
      id: 'premium_monthly',
      name: 'Premium',
      period: 'month',
      popular: true,
      features: [
        { text: 'Unlimited virtual try-ons', included: true },
        { text: 'Save and organize looks', included: true },
        { text: 'Priority rendering', included: true },
        { text: 'Export try-on history', included: true },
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
        'Your Premium subscription is now active. Enjoy unlimited try-ons!',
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

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Unlock Premium Features</Text>
          <Text style={styles.subtitle}>
            Get unlimited virtual try-ons and wardrobe tools
          </Text>
        </View>

        {/* Benefits Section */}
        <View style={styles.benefitsContainer}>
          <Text style={styles.benefitsTitle}>Why go Premium?</Text>
          <View style={styles.benefitItem}>
            <Text style={styles.benefitIcon}>🚀</Text>
            <View style={styles.benefitContent}>
              <Text style={styles.benefitTitle}>Unlimited try-ons</Text>
              <Text style={styles.benefitDescription}>
                Try on as many outfits as you want
              </Text>
            </View>
          </View>
          <View style={styles.benefitItem}>
            <Text style={styles.benefitIcon}>🎯</Text>
            <View style={styles.benefitContent}>
              <Text style={styles.benefitTitle}>Faster results</Text>
              <Text style={styles.benefitDescription}>
                Priority processing for try-on renders
              </Text>
            </View>
          </View>
          <View style={styles.benefitItem}>
            <Text style={styles.benefitIcon}>📊</Text>
            <View style={styles.benefitContent}>
              <Text style={styles.benefitTitle}>Saved looks</Text>
              <Text style={styles.benefitDescription}>
                Keep a history of outfits you have tried on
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
                    {plan.period ? 'Price shown at checkout' : 'Free'}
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
             'Continue to checkout'}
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
  actionButtons: {
    backgroundColor: '#fff',
    borderTopColor: COLORS.neutral[200],
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  benefitContent: {
    flex: 1,
  },
  benefitDescription: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.base,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.base,
  },
  benefitIcon: {
    fontSize: 32,
    marginRight: SPACING.md,
    marginTop: SPACING.xs,
  },
  benefitItem: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    marginBottom: SPACING.lg,
  },
  benefitTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: SPACING.xs,
  },
  benefitsContainer: {
    marginBottom: SPACING.xl,
    paddingHorizontal: SPACING.md,
  },
  benefitsTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: SPACING.lg,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  container: {
    backgroundColor: COLORS.neutral[50],
    flex: 1,
  },
  disclaimer: {
    color: COLORS.neutral[500],
    fontSize: TYPOGRAPHY.fontSizes.xs,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.xs,
    textAlign: 'center',
  },
  featureIncluded: {
    color: COLORS.success,
  },
  featureNotIncluded: {
    color: COLORS.neutral[400],
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  linkSeparator: {
    color: COLORS.neutral[400],
    fontSize: TYPOGRAPHY.fontSizes.base,
  },
  linkText: {
    color: COLORS.primary[600],
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
  },
  planCard: {
    backgroundColor: '#fff',
    borderColor: COLORS.neutral[200],
    borderRadius: RADIUS.lg,
    borderWidth: 2,
    marginBottom: SPACING.md,
    padding: SPACING.lg,
    position: 'relative',
  },
  planCardPopular: {
    borderColor: COLORS.primary[500],
    elevation: 4,
    shadowColor: COLORS.primary[500],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  planCardSelected: {
    borderColor: COLORS.primary[500],
  },
  planFeature: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: SPACING.sm,
  },
  planFeatureIcon: {
    fontSize: 16,
    marginRight: SPACING.sm,
    width: 20,
  },
  planFeatureText: {
    color: COLORS.neutral[700],
    flex: 1,
    fontSize: TYPOGRAPHY.fontSizes.base,
  },
  planFeatureTextDisabled: {
    color: COLORS.neutral[400],
  },
  planFeatures: {
    marginTop: SPACING.sm,
  },
  planHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  planName: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.bold,
  },
  planPrice: {
    color: COLORS.primary[600],
    fontSize: TYPOGRAPHY.fontSizes['2xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
  },
  planPricing: {
    alignItems: 'flex-end',
  },
  plansContainer: {
    marginBottom: SPACING.xl,
    paddingHorizontal: SPACING.md,
  },
  plansTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: SPACING.lg,
  },
  popularBadge: {
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.sm,
    left: SPACING.lg,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    position: 'absolute',
    top: -8,
  },
  popularBadgeText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.bold,
  },
  scrollView: {
    flex: 1,
  },
  subscribeButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.md,
    paddingVertical: SPACING.md,
  },
  subscribeButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  subtitle: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.lg,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.lg,
    textAlign: 'center',
  },
  title: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes['3xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
});