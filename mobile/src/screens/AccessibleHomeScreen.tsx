import React, { useState, useEffect, useRef } from 'react';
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

export default function AccessibleHomeScreen({ navigation }: Props) {
  // State management
  const [triesRemaining, setTriesRemaining] = useState(3);
  const [showPaywall, setShowPaywall] = useState(false);
  const [recentLooks, setRecentLooks] = useState<WardrobeItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [greetingIndex, setGreetingIndex] = useState(0);
  const [accessibilitySettings, setAccessibilitySettings] = useState({
    screenReaderEnabled: false,
    reduceMotionEnabled: false
  });

  // Refs for focus management
  const welcomeTextRef = useRef<Text>(null);
  const mainCTARef = useRef<TouchableOpacity>(null);
  const recentLooksSectionRef = useRef<View>(null);

  // Animation values (with reduced motion consideration)
  const headerScale = useSharedValue(1);
  const ctaButtonScale = useSharedValue(1);
  const fabScale = useSharedValue(1);

  // Accessible greetings that rotate
  const greetings = [
    'Ready to look amazing?',
    'Your style journey continues',
    'Discover your perfect look',
    'Time to try something new',
  ];

  useEffect(() => {
    initializeScreen();
  }, []);

  const initializeScreen = async () => {
    try {
      // Check accessibility preferences
      const settings = await EnhancedAccessibilityHelper.getAccessibilitySettings();
      setAccessibilitySettings(settings);

      // Set status bar with accessibility announcement
      StatusBar.setBarStyle('light-content', true);
      if (Platform.OS === 'android') {
        StatusBar.setBackgroundColor(theme.colors.primary[600], true);
      }

      // Rotate greeting messages (only if reduce motion is disabled)
      if (!settings.reduceMotionEnabled) {
        const interval = setInterval(() => {
          setGreetingIndex((prev) => (prev + 1) % greetings.length);
        }, 4000);
        
        // Clean up interval
        return () => clearInterval(interval);
      }

      // Load user data
      await loadUserData();

      // Announce screen ready state
      if (settings.screenReaderEnabled) {
        EnhancedAccessibilityHelper.announce(
          'Home screen loaded. Try-on fashion experience ready.',
          { priority: 'high', delay: 500 }
        );
      }
    } catch (error) {
      console.error('Screen initialization error:', error);
    }
  };

  const loadUserData = async () => {
    setLoading(true);
    
    // Announce loading state
    if (accessibilitySettings.screenReaderEnabled) {
      EnhancedAccessibilityHelper.announce('Loading your fashion content', { priority: 'low' });
    }

    try {
      // Simulate loading recent looks
      setTimeout(() => {
        const mockLooks = [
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
        ];
        
        setRecentLooks(mockLooks);
        setLoading(false);

        // Announce content loaded
        if (accessibilitySettings.screenReaderEnabled) {
          EnhancedAccessibilityHelper.announce(
            `${mockLooks.length} recent looks loaded`,
            { priority: 'low', delay: 200 }
          );
        }
      }, 1000);
    } catch (error) {
      console.error('Error loading user data:', error);
      setLoading(false);
      
      if (accessibilitySettings.screenReaderEnabled) {
        EnhancedAccessibilityHelper.announce('Error loading content', { priority: 'high' });
      }
    }
  };

  const handleTryOnPress = async () => {
    // Haptic feedback with accessibility consideration
    await EnhancedAccessibilityHelper.hapticFeedback.button();
    
    // Animation with reduced motion consideration
    if (!accessibilitySettings.reduceMotionEnabled) {
      ctaButtonScale.value = withSequence(
        withTiming(0.95, { duration: 100 }),
        withTiming(1, { duration: 100 })
      );
    }

    if (triesRemaining <= 0) {
      setShowPaywall(true);
      EnhancedAccessibilityHelper.announce('Paywall opened. Upgrade required for more tries.', { priority: 'high' });
      return;
    }

    // Announce action
    EnhancedAccessibilityHelper.announce('Opening camera for outfit try-on', { priority: 'high' });

    setTimeout(() => {
      navigation.navigate('Camera');
    }, 200);
  };

  const handleWardrobePress = () => {
    EnhancedAccessibilityHelper.announce('Opening wardrobe', { priority: 'low' });
    navigation.navigate('Settings'); // Placeholder - would be Wardrobe
  };

  const handleMyLooksPress = () => {
    EnhancedAccessibilityHelper.announce('Opening saved looks', { priority: 'low' });
    navigation.navigate('Preview'); // Placeholder - would be MyLooks
  };

  const handleSettingsPress = () => {
    EnhancedAccessibilityHelper.announce('Opening settings', { priority: 'low' });
    navigation.navigate('Settings');
  };

  const handleSubscribe = async (planId: string) => {
    try {
      console.log('Subscribing to plan:', planId);
      setShowPaywall(false);
      setTriesRemaining(-1); // Unlimited
      
      EnhancedAccessibilityHelper.announce('Successfully upgraded to premium', { priority: 'high' });
    } catch (error) {
      console.error('Subscription error:', error);
      EnhancedAccessibilityHelper.announce('Subscription failed', { priority: 'high' });
    }
  };

  const handleItemPress = (item: WardrobeItem) => {
    const itemLabel = EnhancedAccessibilityHelper.fashionItemLabel(item);
    EnhancedAccessibilityHelper.announce(`Selected ${itemLabel}`, { priority: 'low' });
    navigation.navigate('Camera'); // Placeholder - would pass wardrobeItem
  };

  const handleFavoriteToggle = (itemId: string) => {
    setRecentLooks(prev => 
      prev.map(item => {
        if (item.id === itemId) {
          const newFavoriteState = !item.favorite;
          const itemLabel = EnhancedAccessibilityHelper.fashionItemLabel(item);
          
          EnhancedAccessibilityHelper.announce(
            `${itemLabel} ${newFavoriteState ? 'added to' : 'removed from'} favorites`,
            { priority: 'low' }
          );
          
          return { ...item, favorite: newFavoriteState };
        }
        return item;
      })
    );
  };

  // Animation styles with reduce motion consideration
  const ctaButtonAnimatedStyle = useAnimatedStyle(() => ({
    transform: accessibilitySettings.reduceMotionEnabled ? [] : [{ scale: ctaButtonScale.value }],
  }));

  return (
    <View 
      style={styles.container}
      accessibilityRole="main"
      accessibilityLabel="Home screen"
    >
      <StatusBar barStyle="light-content" backgroundColor={theme.colors.primary[600]} />
      
      {/* Header with Gradient - Semantic structure */}
      <LinearGradient
        colors={[theme.colors.primary[500], theme.colors.primary[600]]}
        style={styles.headerGradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <SafeAreaView>
          <View 
            style={styles.headerContent}
            accessibilityRole="banner"
          >
            <View style={styles.headerLeft}>
              <AccessibleHeading level={1} style={styles.welcomeText}>
                Welcome back!
              </AccessibleHeading>
              <Text 
                ref={welcomeTextRef}
                style={styles.greetingText}
                accessibilityRole="text"
                accessibilityLiveRegion="polite"
              >
                {greetings[greetingIndex]}
              </Text>
            </View>
            <View style={styles.headerRight}>
              <EnhancedAccessibleButton
                onPress={handleSettingsPress}
                accessibilityLabel="Profile and settings"
                accessibilityHint="Opens your profile and app settings"
                style={styles.profileButton}
                voiceControlAction="settings"
              >
                <Ionicons 
                  name="person-circle-outline" 
                  size={32} 
                  color={theme.colors.neutral.white}
                  accessibilityElementsHidden={true}
                />
              </EnhancedAccessibleButton>
            </View>
          </View>

          {/* Try-On Counter */}
          <View 
            style={styles.triesCounter}
            accessibilityRole="status"
            accessibilityLabel={
              triesRemaining > 0 
                ? `${triesRemaining} free try-ons remaining`
                : 'Unlimited try-ons active'
            }
          >
            <View style={styles.triesRow}>
              <Ionicons 
                name="sparkles" 
                size={16} 
                color={theme.colors.accent.gold}
                accessibilityElementsHidden={true}
              />
              <Text style={styles.triesText}>
                {triesRemaining > 0 
                  ? `${triesRemaining} free try-ons remaining`
                  : 'Unlimited try-ons active'
                }
              </Text>
            </View>
            {triesRemaining <= 1 && triesRemaining > 0 && (
              <Text 
                style={styles.triesWarning}
                accessibilityRole="alert"
              >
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
        accessibilityRole="scrollbar"
        accessibilityLabel="Main content"
      >
        {/* Main CTA Section */}
        <View 
          style={styles.ctaSection}
          accessibilityRole="region"
          accessibilityLabel="Main actions"
        >
          <Animated.View style={ctaButtonAnimatedStyle}>
            <EnhancedAccessibleButton
              onPress={handleTryOnPress}
              accessibilityLabel="Try on outfit"
              accessibilityHint="Take a photo to try on virtual outfits"
              style={styles.mainCTAButton}
              voiceControlAction="tryOn"
              hapticType="button"
            >
              <LinearGradient
                colors={[theme.colors.secondary[400], theme.colors.secondary[500]]}
                style={styles.ctaGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <View style={styles.ctaContent}>
                  <Ionicons 
                    name="camera" 
                    size={28} 
                    color={theme.colors.neutral.white}
                    accessibilityElementsHidden={true}
                  />
                  <Text style={styles.ctaText}>Try On Outfit</Text>
                  <Text style={styles.ctaSubtext}>Snap a photo & see the magic</Text>
                </View>
              </LinearGradient>
            </EnhancedAccessibleButton>
          </Animated.View>

          {/* Quick Actions */}
          <View 
            style={styles.quickActions}
            accessibilityRole="group"
            accessibilityLabel="Quick actions"
          >
            <EnhancedAccessibleButton
              onPress={handleWardrobePress}
              accessibilityLabel="My Wardrobe"
              accessibilityHint="View and manage your digital wardrobe"
              style={styles.quickActionButton}
              voiceControlAction="wardrobe"
            >
              <View style={styles.quickActionIcon}>
                <Ionicons 
                  name="shirt" 
                  size={24} 
                  color={theme.colors.primary[500]}
                  accessibilityElementsHidden={true}
                />
              </View>
              <Text style={styles.quickActionText}>My Wardrobe</Text>
            </EnhancedAccessibleButton>

            <EnhancedAccessibleButton
              onPress={handleMyLooksPress}
              accessibilityLabel="Saved Looks"
              accessibilityHint="View your favorite and saved outfits"
              style={styles.quickActionButton}
              voiceControlAction="favorite"
            >
              <View style={styles.quickActionIcon}>
                <Ionicons 
                  name="heart" 
                  size={24} 
                  color={theme.colors.error}
                  accessibilityElementsHidden={true}
                />
              </View>
              <Text style={styles.quickActionText}>Saved Looks</Text>
            </EnhancedAccessibleButton>

            <EnhancedAccessibleButton
              onPress={() => navigation.navigate('Settings')}
              accessibilityLabel="Discover"
              accessibilityHint="Explore new fashion trends and styles"
              style={styles.quickActionButton}
            >
              <View style={styles.quickActionIcon}>
                <Ionicons 
                  name="compass" 
                  size={24} 
                  color={theme.colors.accent.mint}
                  accessibilityElementsHidden={true}
                />
              </View>
              <Text style={styles.quickActionText}>Discover</Text>
            </EnhancedAccessibleButton>
          </View>
        </View>

        {/* Recent Looks Section with proper semantic structure */}
        <View 
          ref={recentLooksSectionRef}
          style={styles.sectionContainer}
          accessibilityRole="region"
          accessibilityLabel="Recent looks section"
        >
          <View style={styles.sectionHeader}>
            <AccessibleHeading level={2} style={styles.sectionTitle}>
              Recent Looks
            </AccessibleHeading>
            <EnhancedAccessibleButton
              onPress={handleMyLooksPress}
              accessibilityLabel="See all recent looks"
              accessibilityHint="View complete list of your recent outfit tries"
              style={{ padding: 8 }}
            >
              <Text style={styles.sectionLink}>See all</Text>
            </EnhancedAccessibleButton>
          </View>

          {loading ? (
            <View 
              style={styles.loadingContainer}
              accessibilityRole="progressbar"
              accessibilityLabel="Loading your recent looks"
            >
              <LoadingFashion size="medium" />
              <Text style={styles.loadingText}>Loading your style...</Text>
            </View>
          ) : recentLooks.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
              accessibilityRole="list"
              accessibilityLabel={`Recent looks, ${recentLooks.length} items`}
            >
              {recentLooks.map((item, index) => (
                <EnhancedAccessibleButton
                  key={item.id}
                  onPress={() => handleItemPress(item)}
                  accessibilityLabel={EnhancedAccessibilityHelper.complexElementLabel({
                    type: 'card',
                    content: EnhancedAccessibilityHelper.fashionItemLabel(item),
                    position: { current: index + 1, total: recentLooks.length },
                    actions: ['try on', 'favorite']
                  })}
                  accessibilityHint="Double tap to try on this outfit"
                  style={styles.recentLookCard}
                  voiceControlAction="tryOn"
                  accessibilityRole="button"
                >
                  <View style={styles.recentLookImage}>
                    <AccessibleImage
                      alt={`${item.category} by ${item.brand} in ${item.color}`}
                      style={styles.imagePlaceholder}
                    >
                      <View style={[styles.imagePlaceholder, { backgroundColor: theme.colors.neutral[200] }]}>
                        <Ionicons 
                          name="shirt-outline" 
                          size={40} 
                          color={theme.colors.neutral[500]}
                          accessibilityElementsHidden={true}
                        />
                      </View>
                    </AccessibleImage>
                    
                    <EnhancedAccessibleButton
                      onPress={() => handleFavoriteToggle(item.id)}
                      accessibilityLabel={`${item.favorite ? 'Remove from' : 'Add to'} favorites`}
                      accessibilityHint={`${item.favorite ? 'Removes' : 'Adds'} ${item.category} ${item.favorite ? 'from' : 'to'} your favorites`}
                      style={styles.favoriteOverlay}
                      voiceControlAction="favorite"
                      hapticType="selection"
                    >
                      <Ionicons
                        name={item.favorite ? 'heart' : 'heart-outline'}
                        size={16}
                        color={item.favorite ? theme.colors.error : theme.colors.neutral.white}
                        accessibilityElementsHidden={true}
                      />
                    </EnhancedAccessibleButton>
                  </View>
                  <Text style={styles.recentLookTitle} numberOfLines={1}>
                    {item.category}
                  </Text>
                  <Text style={styles.recentLookBrand} numberOfLines={1}>
                    {item.brand}
                  </Text>
                </EnhancedAccessibleButton>
              ))}
            </ScrollView>
          ) : (
            <View 
              style={styles.emptyState}
              accessibilityRole="region"
              accessibilityLabel="Empty state"
            >
              <Ionicons 
                name="shirt-outline" 
                size={48} 
                color={theme.colors.neutral[400]}
                accessibilityElementsHidden={true}
              />
              <Text 
                style={styles.emptyStateText}
                accessibilityRole="text"
              >
                Start building your digital wardrobe
              </Text>
              <EnhancedAccessibleButton
                onPress={handleTryOnPress}
                accessibilityLabel="Take your first photo"
                accessibilityHint="Start your fashion journey by taking your first try-on photo"
                style={styles.emptyStateButton}
                voiceControlAction="camera"
              >
                <Text style={styles.emptyStateButtonText}>Take your first photo</Text>
              </EnhancedAccessibleButton>
            </View>
          )}
        </View>

        {/* Social Proof with proper semantics */}
        <View 
          style={styles.socialProofContainer}
          accessibilityRole="region"
          accessibilityLabel="App ratings and reviews"
        >
          <View style={styles.socialProofCard}>
            <View style={styles.socialProofRow}>
              <View 
                style={styles.ratingContainer}
                accessibilityRole="text"
                accessibilityLabel={`${APP_CONFIG.socialProof.rating} star rating`}
              >
                {[...Array(5)].map((_, i) => (
                  <Ionicons 
                    key={i} 
                    name="star" 
                    size={14} 
                    color={theme.colors.accent.gold}
                    accessibilityElementsHidden={true}
                  />
                ))}
              </View>
              <Text 
                style={styles.socialProofText}
                accessibilityRole="text"
              >
                {APP_CONFIG.socialProof.rating} ({APP_CONFIG.socialProof.reviewCount} reviews)
              </Text>
            </View>
            <Text 
              style={styles.socialProofSubtext}
              accessibilityRole="text"
            >
              Join {APP_CONFIG.socialProof.userCount} fashion lovers
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Accessible Paywall Modal */}
      <PaywallOptimized
        visible={showPaywall}
        onClose={() => {
          setShowPaywall(false);
          EnhancedAccessibilityHelper.announce('Paywall closed', { priority: 'low' });
        }}
        onSubscribe={handleSubscribe}
        triesRemaining={triesRemaining}
        fromScreen="home"
      />
    </View>
  );
}

// Styles remain the same as original but with accessibility improvements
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
    minWidth: 48,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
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
    minHeight: 48,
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
    minHeight: 48,
    paddingVertical: theme.spacing.sm,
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
    minHeight: 48,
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