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
  withTiming,
  withSequence,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { RootStackParamList } from '../types';
import { theme } from '../theme/theme';
import { WardrobeItem } from '../components/WardrobeGrid';
import { PaywallOptimized } from '../components/PaywallOptimized';
import { LoadingFashion } from '../components/LoadingFashion';

const { width } = Dimensions.get('window');

type Props = StackScreenProps<RootStackParamList, 'Home'>;

export default function HomeScreen({ navigation }: Props) {
  const [triesRemaining, setTriesRemaining] = useState(3);
  const [showPaywall, setShowPaywall] = useState(false);
  const [recentLooks, setRecentLooks] = useState<WardrobeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [greetingIndex, setGreetingIndex] = useState(0);

  // Animation values
  const ctaButtonScale = useSharedValue(1);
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
      // Recent looks come from the signed-in user's wardrobe once that API is wired.
      setRecentLooks([]);
      setLoading(false);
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
    navigation.navigate('Wardrobe');
  };

  const handleMyLooksPress = () => {
    navigation.navigate('MyLooks');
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

  const handleItemPress = (_item: WardrobeItem) => {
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
                accessibilityRole="button"
                accessibilityLabel="Open settings"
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
              accessibilityRole="button"
              accessibilityLabel="Try on outfit"
              accessibilityHint="Opens the camera to capture a photo for virtual try-on"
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
              accessibilityRole="button"
              accessibilityLabel="My wardrobe"
            >
              <View style={styles.quickActionIcon}>
                <Ionicons name="shirt" size={24} color={theme.colors.primary[500]} />
              </View>
              <Text style={styles.quickActionText}>My Wardrobe</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.quickActionButton}
              onPress={handleMyLooksPress}
              accessibilityRole="button"
              accessibilityLabel="Saved looks"
            >
              <View style={styles.quickActionIcon}>
                <Ionicons name="heart" size={24} color={theme.colors.error} />
              </View>
              <Text style={styles.quickActionText}>Saved Looks</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.quickActionButton}
              onPress={() => navigation.navigate('Settings')}
              accessibilityRole="button"
              accessibilityLabel="Open settings"
            >
              <View style={styles.quickActionIcon}>
                <Ionicons name="compass" size={24} color={theme.colors.accent.mint} />
              </View>
              <Text style={styles.quickActionText}>Settings</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Looks Section */}
        <View style={styles.sectionContainer}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Looks</Text>
            <TouchableOpacity
              onPress={handleMyLooksPress}
              accessibilityRole="button"
              accessibilityLabel="See all saved looks"
            >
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
              {recentLooks.map((item) => (
                <TouchableOpacity
                  key={item.id}
                  style={styles.recentLookCard}
                  onPress={() => handleItemPress(item)}
                  accessibilityRole="button"
                  accessibilityLabel={item.category}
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
                accessibilityRole="button"
                accessibilityLabel="Take your first photo"
              >
                <Text style={styles.emptyStateButtonText}>Take your first photo</Text>
              </TouchableOpacity>
            </View>
          )}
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
    backgroundColor: theme.colors.neutral.white,
    flex: 1,
  },
  ctaContent: {
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  ctaGradient: {
    alignItems: 'center',
    minWidth: width - theme.spacing.lg * 2,
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.xl,
  },
  ctaSection: {
    alignItems: 'center',
    padding: theme.spacing.lg,
  },
  ctaSubtext: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.base,
    opacity: 0.9,
  },
  ctaText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
  },
  emptyState: {
    alignItems: 'center',
    gap: theme.spacing.base,
    paddingVertical: theme.spacing['2xl'],
  },
  emptyStateButton: {
    backgroundColor: theme.colors.primary[500],
    borderRadius: theme.radius.lg,
    marginTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
  },
  emptyStateButtonText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  emptyStateText: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.base,
    textAlign: 'center',
  },
  favoriteOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 14,
    height: 28,
    justifyContent: 'center',
    position: 'absolute',
    right: theme.spacing.xs,
    top: theme.spacing.xs,
    width: 28,
  },
  greetingText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    lineHeight: theme.typography.lineHeights.tight * theme.typography.fontSizes['2xl'],
  },
  headerContent: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.base,
  },
  headerGradient: {
    paddingBottom: theme.spacing.lg,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    marginLeft: theme.spacing.base,
  },
  horizontalList: {
    gap: theme.spacing.base,
    paddingRight: theme.spacing.lg,
  },
  imagePlaceholder: {
    alignItems: 'center',
    aspectRatio: 3/4,
    borderRadius: theme.radius.md,
    justifyContent: 'center',
    width: '100%',
  },
  loadingContainer: {
    alignItems: 'center',
    gap: theme.spacing.base,
    paddingVertical: theme.spacing['2xl'],
  },
  loadingText: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.base,
  },
  mainCTAButton: {
    borderRadius: theme.radius.xl,
    marginBottom: theme.spacing['2xl'],
    overflow: 'hidden',
    ...theme.shadows.xl,
  },
  profileButton: {
    padding: theme.spacing.xs,
  },
  quickActionButton: {
    alignItems: 'center',
    flex: 1,
    gap: theme.spacing.sm,
  },
  quickActionIcon: {
    alignItems: 'center',
    backgroundColor: theme.colors.neutral.white,
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    width: 56,
    ...theme.shadows.md,
  },
  quickActionText: {
    color: theme.colors.neutral[700],
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.medium,
    textAlign: 'center',
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: theme.spacing.base,
    width: '100%',
  },
  recentLookBrand: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.xs,
  },
  recentLookCard: {
    backgroundColor: theme.colors.neutral.white,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.sm,
    width: 120,
    ...theme.shadows.sm,
  },
  recentLookImage: {
    marginBottom: theme.spacing.sm,
    position: 'relative',
  },
  recentLookTitle: {
    color: theme.colors.neutral[900],
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.semibold,
    marginBottom: theme.spacing.xs,
  },
  scrollContainer: {
    flex: 1,
  },
  sectionContainer: {
    marginBottom: theme.spacing['2xl'],
    paddingHorizontal: theme.spacing.lg,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.lg,
  },
  sectionLink: {
    color: theme.colors.primary[500],
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.medium,
  },
  sectionTitle: {
    color: theme.colors.neutral[900],
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
  },
  triesCounter: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: theme.radius.lg,
    marginHorizontal: theme.spacing.lg,
    marginTop: theme.spacing.lg,
    padding: theme.spacing.base,
  },
  triesRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
  },
  triesText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  triesWarning: {
    color: theme.colors.accent.gold,
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.medium,
  },
  welcomeText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.medium,
    marginBottom: theme.spacing.xs,
    opacity: 0.9,
  },
});