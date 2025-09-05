import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Dimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
  interpolate,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { RootStackParamList } from '../types';
import { theme } from '../theme/theme';
import { APP_CONFIG, CONVERSION } from '../constants';
import { WardrobeGrid, WardrobeItem } from '../components/WardrobeGrid';
import { PaywallOptimized } from '../components/PaywallOptimized';
import { LoadingFashion } from '../components/LoadingFashion';
import { 
  EnhancedAccessibilityHelper, 
  AccessibleHeading, 
  AccessibleImage, 
  EnhancedAccessibleButton,
  EnhancedAccessibleList 
} from '../components/EnhancedAccessibilityHelper';

const { width, height } = Dimensions.get('window');

type Props = StackScreenProps<RootStackParamList, 'Home'>;

export default function HomeScreen({ navigation }: Props) {
  const [triesRemaining, setTriesRemaining] = useState(3);
  const [showPaywall, setShowPaywall] = useState(false);
  const [recentLooks, setRecentLooks] = useState<WardrobeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [greetingIndex, setGreetingIndex] = useState(0);

  // Animation values
  const headerScale = useSharedValue(1);
  const ctaButtonScale = useSharedValue(1);
  const fabScale = useSharedValue(1);

  // Greetings that rotate
  const greetings = [
    'Ready to look amazing?',
    'Your style journey continues',
    'Discover your perfect look',
    'Time to try something new',
  ];

  useEffect(() => {
    // Set status bar
    StatusBar.setBarStyle('light-content', true);
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(theme.colors.primary[600], true);
    }

    // Rotate greeting messages
    const interval = setInterval(() => {
      setGreetingIndex((prev) => (prev + 1) % greetings.length);
    }, 4000);

    // Load user data
    loadUserData();

    return () => clearInterval(interval);
  }, []);

  const loadUserData = async () => {
    setLoading(true);
    try {
      // Simulate loading recent looks
      setTimeout(() => {
        setRecentLooks([
          {
            id: '1',
            image: { uri: 'https://via.placeholder.com/300x400' },
            category: 'Dress',
            brand: 'Zara',
            color: 'Blue',
            favorite: true,
            tags: ['Casual', 'Summer'],
            createdAt: new Date(),
          },
          {
            id: '2',
            image: { uri: 'https://via.placeholder.com/300x400' },
            category: 'Top',
            brand: 'H&M',
            color: 'White',
            favorite: false,
            tags: ['Work', 'Basic'],
            createdAt: new Date(),
          },
        ]);
        setLoading(false);
      }, 1000);
    } catch (error) {
      console.error('Error loading user data:', error);
      setLoading(false);
    }
  };

  const handleTryOnPress = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    ctaButtonScale.value = withSequence(
      withTiming(0.95, { duration: 100 }),
      withTiming(1, { duration: 100 })
    );

    if (triesRemaining <= 0) {
      setShowPaywall(true);
      return;
    }

    setTimeout(() => {
      navigation.navigate('Camera');
    }, 200);
  };

  const handleWardrobePress = () => {
    navigation.navigate('Settings'); // Placeholder - would be Wardrobe
  };

  const handleMyLooksPress = () => {
    navigation.navigate('Preview'); // Placeholder - would be MyLooks
  };

  const handleSubscribe = async (planId: string) => {
    try {
      // Handle subscription logic
      console.log('Subscribing to plan:', planId);
      setShowPaywall(false);
      setTriesRemaining(-1); // Unlimited
    } catch (error) {
      console.error('Subscription error:', error);
    }
  };

  const handleItemPress = (item: WardrobeItem) => {
    navigation.navigate('Camera'); // Placeholder - would pass wardrobeItem
  };

  const handleFavoriteToggle = (itemId: string) => {
    setRecentLooks(prev => 
      prev.map(item => 
        item.id === itemId 
          ? { ...item, favorite: !item.favorite }
          : item
      )
    );
  };

  const ctaButtonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaButtonScale.value }],
  }));

  const fabAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.value }],
  }));

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={theme.colors.primary[600]} />
      
      {/* Header with Gradient */}
      <LinearGradient
        colors={[theme.colors.primary[500], theme.colors.primary[600]]}
        style={styles.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <SafeAreaView>
          <View style={styles.headerContent}>
            <View style={styles.headerLeft}>
              <Text style={styles.welcomeText}>Welcome back!</Text>
              <Text style={styles.greetingText}>{greetings[greetingIndex]}</Text>
            </View>
            <View style={styles.headerRight}>
              <TouchableOpacity 
                style={styles.profileButton}
                onPress={() => navigation.navigate('Settings')}
              >
                <Ionicons name="person-circle-outline" size={32} color={theme.colors.neutral.white} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Try-On Counter */}
          <View style={styles.triesCounter}>
            <View style={styles.triesRow}>
              <Ionicons name="sparkles" size={16} color={theme.colors.accent.gold} />
              <Text style={styles.triesText}>
                {triesRemaining > 0 
                  ? `${triesRemaining} free try-ons remaining`
                  : 'Unlimited try-ons active'
                }
              </Text>
            </View>
            {triesRemaining <= 1 && triesRemaining > 0 && (
              <Text style={styles.triesWarning}>
                Upgrade for unlimited styling!
              </Text>
            )}
          </View>
        </SafeAreaView>
      </LinearGradient>

      <ScrollView 
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        bounces={true}
      >
        {/* Main CTA Section */}
        <View style={styles.ctaSection}>
          <Animated.View style={ctaButtonAnimatedStyle}>
            <TouchableOpacity
              style={styles.mainCTAButton}
              onPress={handleTryOnPress}
              activeOpacity={0.9}
            >
              <LinearGradient
                colors={[theme.colors.secondary[400], theme.colors.secondary[500]]}
                style={styles.ctaGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.ctaContent}>
                  <Ionicons name="camera" size={28} color={theme.colors.neutral.white} />
                  <Text style={styles.ctaText}>Try On Outfit</Text>
                  <Text style={styles.ctaSubtext}>Snap a photo & see the magic</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          </Animated.View>

          {/* Quick Actions */}
          <View style={styles.quickActions}>
            <TouchableOpacity 
              style={styles.quickActionButton}
              onPress={handleWardrobePress}
            >
              <View style={styles.quickActionIcon}>
                <Ionicons name="shirt" size={24} color={theme.colors.primary[500]} />
              </View>
              <Text style={styles.quickActionText}>My Wardrobe</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.quickActionButton}
              onPress={handleMyLooksPress}
            >
              <View style={styles.quickActionIcon}>
                <Ionicons name="heart" size={24} color={theme.colors.error} />
              </View>
              <Text style={styles.quickActionText}>Saved Looks</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.quickActionButton}
              onPress={() => navigation.navigate('Settings')}
            >
              <View style={styles.quickActionIcon}>
                <Ionicons name="compass" size={24} color={theme.colors.accent.mint} />
              </View>
              <Text style={styles.quickActionText}>Discover</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Looks Section */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Looks</Text>
            <TouchableOpacity onPress={handleMyLooksPress}>
              <Text style={styles.sectionLink}>See all</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <LoadingFashion size="medium" />
              <Text style={styles.loadingText}>Loading your style...</Text>
            </View>
          ) : recentLooks.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {recentLooks.map((item, index) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.recentLookCard}
                  onPress={() => handleItemPress(item)}
                >
                  <View style={styles.recentLookImage}>
                    <View style={[styles.imagePlaceholder, { backgroundColor: theme.colors.neutral[200] }]}>
                      <Ionicons name="shirt-outline" size={40} color={theme.colors.neutral[500]} />
                    </View>
                    <TouchableOpacity 
                      style={styles.favoriteOverlay}
                      onPress={() => handleFavoriteToggle(item.id)}
                    >
                      <Ionicons
                        name={item.favorite ? 'heart' : 'heart-outline'}
                        size={16}
                        color={item.favorite ? theme.colors.error : theme.colors.neutral.white}
                      />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.recentLookTitle} numberOfLines={1}>
                    {item.category}
                  </Text>
                  <Text style={styles.recentLookBrand} numberOfLines={1}>
                    {item.brand}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="shirt-outline" size={48} color={theme.colors.neutral[400]} />
              <Text style={styles.emptyStateText}>Start building your digital wardrobe</Text>
              <TouchableOpacity 
                style={styles.emptyStateButton}
                onPress={handleTryOnPress}
              >
                <Text style={styles.emptyStateButtonText}>Take your first photo</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Social Proof */}
        <View style={styles.socialProofContainer}>
          <View style={styles.socialProofCard}>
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
              </View>
              <Text style={styles.socialProofText}>
                {APP_CONFIG.socialProof.rating} ({APP_CONFIG.socialProof.reviewCount} reviews)
              </Text>
            </View>
            <Text style={styles.socialProofSubtext}>
              Join {APP_CONFIG.socialProof.userCount} fashion lovers
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Paywall Modal */}
      <PaywallOptimized
        visible={showPaywall}
        onClose={() => setShowPaywall(false)}
        onSubscribe={handleSubscribe}
        triesRemaining={triesRemaining}
        fromScreen="home"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.neutral.white,
  },
  headerGradient: {
    paddingBottom: theme.spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.base,
  },
  headerLeft: {
    flex: 1,
  },
  welcomeText: {
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.medium,
    color: theme.colors.neutral.white,
    opacity: 0.9,
    marginBottom: theme.spacing.xs,
  },
  greetingText: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral.white,
    lineHeight: theme.typography.lineHeights.tight * theme.typography.fontSizes['2xl'],
  },
  headerRight: {
    marginLeft: theme.spacing.base,
  },
  profileButton: {
    padding: theme.spacing.xs,
  },
  triesCounter: {
    marginTop: theme.spacing.lg,
    marginHorizontal: theme.spacing.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: theme.radius.lg,
    padding: theme.spacing.base,
  },
  triesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  triesText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  triesWarning: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.accent.gold,
    fontWeight: theme.typography.fontWeights.medium,
  },
  scrollContainer: {
    flex: 1,
  },
  ctaSection: {
    padding: theme.spacing.lg,
    alignItems: 'center',
  },
  mainCTAButton: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    marginBottom: theme.spacing['2xl'],
    ...theme.shadows.xl,
  },
  ctaGradient: {
    paddingVertical: theme.spacing.xl,
    paddingHorizontal: theme.spacing['2xl'],
    alignItems: 'center',
    minWidth: width - theme.spacing.lg * 2,
  },
  ctaContent: {
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  ctaText: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral.white,
  },
  ctaSubtext: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral.white,
    opacity: 0.9,
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: theme.spacing.base,
  },
  quickActionButton: {
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
  },
  quickActionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.neutral.white,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.md,
  },
  quickActionText: {
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.medium,
    color: theme.colors.neutral[700],
    textAlign: 'center',
  },
  sectionContainer: {
    paddingHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing['2xl'],
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  sectionTitle: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
  },
  sectionLink: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.medium,
    color: theme.colors.primary[500],
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: theme.spacing['2xl'],
    gap: theme.spacing.base,
  },
  loadingText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
  },
  horizontalList: {
    paddingRight: theme.spacing.lg,
    gap: theme.spacing.base,
  },
  recentLookCard: {
    width: 120,
    backgroundColor: theme.colors.neutral.white,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.sm,
    ...theme.shadows.sm,
  },
  recentLookImage: {
    position: 'relative',
    marginBottom: theme.spacing.sm,
  },
  imagePlaceholder: {
    width: '100%',
    aspectRatio: 3/4,
    borderRadius: theme.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  favoriteOverlay: {
    position: 'absolute',
    top: theme.spacing.xs,
    right: theme.spacing.xs,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  recentLookTitle: {
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.xs,
  },
  recentLookBrand: {
    fontSize: theme.typography.fontSizes.xs,
    color: theme.colors.neutral[600],
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: theme.spacing['2xl'],
    gap: theme.spacing.base,
  },
  emptyStateText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    textAlign: 'center',
  },
  emptyStateButton: {
    backgroundColor: theme.colors.primary[500],
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    borderRadius: theme.radius.lg,
    marginTop: theme.spacing.sm,
  },
  emptyStateButtonText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  socialProofContainer: {
    paddingHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing['2xl'],
  },
  socialProofCard: {
    backgroundColor: theme.colors.primary[50],
    padding: theme.spacing.lg,
    borderRadius: theme.radius.lg,
    alignItems: 'center',
  },
  socialProofRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  ratingContainer: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  socialProofText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.medium,
    color: theme.colors.primary[700],
  },
  socialProofSubtext: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.primary[600],
  },
});