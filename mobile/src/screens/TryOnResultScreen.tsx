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
  Alert,
  Share,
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
import * as MediaLibrary from 'expo-media-library';

import { RootStackParamList } from '../types';
import { theme } from '../theme/theme';
import { ImageComparisonSlider } from '../components/ImageComparisonSlider';
import { LoadingFashion } from '../components/LoadingFashion';
import { SUCCESS_MESSAGES } from '../constants';

type Props = StackScreenProps<RootStackParamList, 'Preview'>;

const { width, height } = Dimensions.get('window');

export default function TryOnResultScreen({ navigation, route }: Props) {
  const { photoUri, fromCapture } = route.params;
  const [isProcessing, setIsProcessing] = useState(fromCapture);
  const [isSaving, setIsSaving] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);
  const [showComparison, setShowComparison] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);

  // Simulate processed result - in real app this would come from AI processing
  const [processedResult, setProcessedResult] = useState({
    beforeImage: { uri: photoUri },
    afterImage: { uri: photoUri }, // Placeholder - would be AI-generated
    confidence: 0.92,
    outfit: {
      name: 'Summer Dress',
      brand: 'Zara',
      color: 'Blue Floral',
      size: 'M',
      price: '$49.99',
    },
    styling: {
      rating: 4.2,
      tags: ['Casual', 'Summer', 'Floral', 'Midi'],
      suggestions: [
        'Add white sneakers for a casual look',
        'Try with a denim jacket for layering',
        'Perfect for brunch or daytime events',
      ],
    },
  });

  // Animation values
  const slideUp = useSharedValue(0);
  const scaleAnimation = useSharedValue(1);
  const fadeIn = useSharedValue(0);
  const favoriteScale = useSharedValue(1);

  useEffect(() => {
    // Set status bar
    StatusBar.setBarStyle('light-content', true);
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor('transparent', true);
      StatusBar.setTranslucent(true);
    }

    // Initial animations
    slideUp.value = withSpring(1, { damping: 15, stiffness: 150 });
    fadeIn.value = withTiming(1, { duration: 800 });

    // Simulate processing if coming from capture
    if (fromCapture) {
      simulateProcessing();
    }

    return () => {
      StatusBar.setBarStyle('dark-content', true);
    };
  }, []);

  const simulateProcessing = async () => {
    // Simulate AI processing time
    setTimeout(() => {
      setIsProcessing(false);
      setShowComparison(true);
      // Show success haptic feedback
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }, 3000);
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

      // Simulate save operation
      setTimeout(() => {
        setIsSaving(false);
        Alert.alert('Success!', SUCCESS_MESSAGES.save);
      }, 1500);
    } catch (error) {
      console.error('Error saving look:', error);
      Alert.alert('Error', 'Failed to save look. Please try again.');
      setIsSaving(false);
    }
  };

  const handleShare = async () => {
    try {
      setIsSharing(true);
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      await Share.share({
        message: `Check out this amazing outfit I tried on with StyleTryOn! 👗✨`,
        url: photoUri, // In real app, would share the processed result
      });

      setIsSharing(false);
      Alert.alert('Success!', SUCCESS_MESSAGES.share);
    } catch (error) {
      console.error('Error sharing:', error);
      setIsSharing(false);
    }
  };

  const handleFavorite = () => {
    setIsFavorited(!isFavorited);
    favoriteScale.value = withSequence(
      withTiming(1.3, { duration: 150 }),
      withTiming(1, { duration: 150 })
    );
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleRetry = () => {
    navigation.goBack();
  };

  const handleNewTryOn = () => {
    navigation.navigate('Camera');
  };

  const animatedContainerStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(slideUp.value, [0, 1], [height, 0]) }],
    opacity: fadeIn.value,
  }));

  const favoriteAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: favoriteScale.value }],
  }));

  if (isProcessing) {
    return (
      <View style={styles.processingContainer}>
        <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
        <LinearGradient
          colors={[theme.colors.primary[600], theme.colors.primary[800]]}
          style={styles.processingGradient}
        >
          <SafeAreaView style={styles.processingContent}>
            <View style={styles.processingHeader}>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => navigation.goBack()}
              >
                <Ionicons name="close" size={24} color={theme.colors.neutral.white} />
              </TouchableOpacity>
            </View>

            <View style={styles.processingCenter}>
              <LoadingFashion size="large" />
              <Text style={styles.processingTitle}>Creating Your Perfect Look</Text>
              <Text style={styles.processingSubtitle}>
                Our AI is working its magic to show you how this outfit looks on you
              </Text>
              
              <View style={styles.processingSteps}>
                <View style={styles.processingStep}>
                  <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
                  <Text style={styles.processingStepText}>Analyzing your photo</Text>
                </View>
                <View style={styles.processingStep}>
                  <Ionicons name="checkmark-circle" size={20} color={theme.colors.success} />
                  <Text style={styles.processingStepText}>Fitting the outfit</Text>
                </View>
                <View style={[styles.processingStep, styles.processingStepActive]}>
                  <LoadingFashion size="small" />
                  <Text style={styles.processingStepText}>Perfecting the details</Text>
                </View>
              </View>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      <Animated.View style={[styles.content, animatedContainerStyle]}>
        {/* Header */}
        <LinearGradient
          colors={['rgba(0,0,0,0.8)', 'transparent']}
          style={styles.header}
        >
          <SafeAreaView>
            <View style={styles.headerContainer}>
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => navigation.goBack()}
              >
                <Ionicons name="arrow-back" size={24} color={theme.colors.neutral.white} />
              </TouchableOpacity>
              
              <Text style={styles.headerTitle}>Try-On Result</Text>
              
              <TouchableOpacity
                style={styles.headerButton}
                onPress={() => setShowComparison(!showComparison)}
              >
                <Ionicons 
                  name={showComparison ? "images" : "image"} 
                  size={24} 
                  color={theme.colors.neutral.white} 
                />
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>

        {/* Main Image/Comparison */}
        <View style={styles.imageContainer}>
          {showComparison ? (
            <ImageComparisonSlider
              beforeImage={processedResult.beforeImage}
              afterImage={processedResult.afterImage}
              width={width}
              height={height * 0.6}
              borderRadius={0}
              accessibilityLabel="Before and after outfit comparison"
            />
          ) : (
            <View style={styles.singleImageContainer}>
              {/* Placeholder for single image view */}
              <View style={styles.imagePlaceholder}>
                <Ionicons name="shirt-outline" size={80} color={theme.colors.neutral[400]} />
                <Text style={styles.imagePlaceholderText}>Your Try-On Result</Text>
              </View>
            </View>
          )}

          {/* Floating Controls */}
          <View style={styles.floatingControls}>
            <TouchableOpacity style={styles.zoomButton} onPress={() => setZoomLevel(zoomLevel === 1 ? 2 : 1)}>
              <Ionicons name="search" size={20} color={theme.colors.neutral.white} />
            </TouchableOpacity>
            
            <Animated.View style={favoriteAnimatedStyle}>
              <TouchableOpacity 
                style={[styles.favoriteButton, isFavorited && styles.favoriteButtonActive]} 
                onPress={handleFavorite}
              >
                <Ionicons 
                  name={isFavorited ? "heart" : "heart-outline"} 
                  size={24} 
                  color={isFavorited ? theme.colors.error : theme.colors.neutral.white} 
                />
              </TouchableOpacity>
            </Animated.View>
          </View>
        </View>

        {/* Bottom Sheet */}
        <View style={styles.bottomSheet}>
          <LinearGradient
            colors={[theme.colors.neutral.white, theme.colors.neutral[50]]}
            style={styles.bottomSheetGradient}
          >
            <View style={styles.bottomSheetHandle} />
            
            <ScrollView 
              style={styles.bottomSheetContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Confidence Score */}
              <View style={styles.confidenceContainer}>
                <Text style={styles.confidenceLabel}>Match Quality</Text>
                <View style={styles.confidenceBar}>
                  <View 
                    style={[
                      styles.confidenceFill, 
                      { width: `${processedResult.confidence * 100}%` }
                    ]} 
                  />
                </View>
                <Text style={styles.confidenceText}>
                  {(processedResult.confidence * 100).toFixed(0)}% perfect fit
                </Text>
              </View>

              {/* Outfit Info */}
              <View style={styles.outfitInfo}>
                <Text style={styles.outfitName}>{processedResult.outfit.name}</Text>
                <Text style={styles.outfitBrand}>{processedResult.outfit.brand}</Text>
                <View style={styles.outfitDetails}>
                  <Text style={styles.outfitDetail}>{processedResult.outfit.color}</Text>
                  <Text style={styles.outfitDetail}>•</Text>
                  <Text style={styles.outfitDetail}>Size {processedResult.outfit.size}</Text>
                  <Text style={styles.outfitDetail}>•</Text>
                  <Text style={[styles.outfitDetail, styles.outfitPrice]}>{processedResult.outfit.price}</Text>
                </View>
              </View>

              {/* Tags */}
              <View style={styles.tagsContainer}>
                {processedResult.styling.tags.map((tag, index) => (
                  <View key={index} style={styles.tag}>
                    <Text style={styles.tagText}>{tag}</Text>
                  </View>
                ))}
              </View>

              {/* Styling Suggestions */}
              <View style={styles.suggestionsContainer}>
                <Text style={styles.suggestionsTitle}>Styling Suggestions</Text>
                {processedResult.styling.suggestions.map((suggestion, index) => (
                  <View key={index} style={styles.suggestion}>
                    <Ionicons name="bulb-outline" size={16} color={theme.colors.primary[500]} />
                    <Text style={styles.suggestionText}>{suggestion}</Text>
                  </View>
                ))}
              </View>

              {/* Action Buttons */}
              <View style={styles.actionButtons}>
                <TouchableOpacity
                  style={[styles.actionButton, styles.secondaryButton]}
                  onPress={handleRetry}
                >
                  <Ionicons name="camera-outline" size={20} color={theme.colors.primary[500]} />
                  <Text style={styles.secondaryButtonText}>Try Again</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionButton, styles.primaryButton]}
                  onPress={handleSave}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <LoadingFashion size="small" color={theme.colors.neutral.white} />
                  ) : (
                    <Ionicons name="bookmark-outline" size={20} color={theme.colors.neutral.white} />
                  )}
                  <Text style={styles.primaryButtonText}>
                    {isSaving ? 'Saving...' : 'Save Look'}
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.shareButton}
                onPress={handleShare}
                disabled={isSharing}
              >
                <LinearGradient
                  colors={[theme.colors.secondary[400], theme.colors.secondary[500]]}
                  style={styles.shareGradient}
                >
                  {isSharing ? (
                    <LoadingFashion size="small" color={theme.colors.neutral.white} />
                  ) : (
                    <Ionicons name="share-outline" size={20} color={theme.colors.neutral.white} />
                  )}
                  <Text style={styles.shareButtonText}>
                    {isSharing ? 'Sharing...' : 'Share This Look'}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.newTryOnButton}
                onPress={handleNewTryOn}
              >
                <Text style={styles.newTryOnText}>Try Another Outfit</Text>
              </TouchableOpacity>
            </ScrollView>
          </LinearGradient>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.neutral.black,
  },
  content: {
    flex: 1,
  },
  processingContainer: {
    flex: 1,
  },
  processingGradient: {
    flex: 1,
  },
  processingContent: {
    flex: 1,
  },
  processingHeader: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.base,
  },
  closeButton: {
    alignSelf: 'flex-end',
    padding: theme.spacing.sm,
  },
  processingCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing['2xl'],
    gap: theme.spacing.xl,
  },
  processingTitle: {
    fontSize: theme.typography.fontSizes['3xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral.white,
    textAlign: 'center',
  },
  processingSubtitle: {
    fontSize: theme.typography.fontSizes.lg,
    color: theme.colors.neutral[300],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.lg,
  },
  processingSteps: {
    alignSelf: 'stretch',
    gap: theme.spacing.lg,
    marginTop: theme.spacing['2xl'],
  },
  processingStep: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.base,
  },
  processingStepActive: {
    opacity: 0.8,
  },
  processingStepText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral.white,
    fontWeight: theme.typography.fontWeights.medium,
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingTop: theme.spacing['2xl'],
  },
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  imageContainer: {
    flex: 1,
    position: 'relative',
  },
  singleImageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imagePlaceholder: {
    alignItems: 'center',
    gap: theme.spacing.lg,
  },
  imagePlaceholderText: {
    fontSize: theme.typography.fontSizes.xl,
    color: theme.colors.neutral[400],
    fontWeight: theme.typography.fontWeights.medium,
  },
  floatingControls: {
    position: 'absolute',
    top: 120, // Below header
    right: theme.spacing.lg,
    gap: theme.spacing.base,
  },
  zoomButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  favoriteButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  favoriteButtonActive: {
    backgroundColor: 'rgba(255, 71, 87, 0.2)',
  },
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: height * 0.5,
    borderTopLeftRadius: theme.radius['2xl'],
    borderTopRightRadius: theme.radius['2xl'],
    overflow: 'hidden',
  },
  bottomSheetGradient: {
    flex: 1,
  },
  bottomSheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: theme.colors.neutral[300],
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: theme.spacing.base,
    marginBottom: theme.spacing.lg,
  },
  bottomSheetContent: {
    flex: 1,
    paddingHorizontal: theme.spacing.lg,
  },
  confidenceContainer: {
    marginBottom: theme.spacing['2xl'],
  },
  confidenceLabel: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.sm,
  },
  confidenceBar: {
    height: 8,
    backgroundColor: theme.colors.neutral[200],
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: theme.spacing.sm,
  },
  confidenceFill: {
    height: '100%',
    backgroundColor: theme.colors.success,
    borderRadius: 4,
  },
  confidenceText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.success,
    fontWeight: theme.typography.fontWeights.medium,
  },
  outfitInfo: {
    marginBottom: theme.spacing.xl,
  },
  outfitName: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.xs,
  },
  outfitBrand: {
    fontSize: theme.typography.fontSizes.lg,
    color: theme.colors.neutral[600],
    marginBottom: theme.spacing.base,
  },
  outfitDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  outfitDetail: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[700],
  },
  outfitPrice: {
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.primary[600],
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.xl,
  },
  tag: {
    backgroundColor: theme.colors.primary[100],
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.full,
  },
  tagText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.primary[700],
    fontWeight: theme.typography.fontWeights.medium,
  },
  suggestionsContainer: {
    marginBottom: theme.spacing['2xl'],
  },
  suggestionsTitle: {
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.base,
  },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.base,
    marginBottom: theme.spacing.base,
  },
  suggestionText: {
    flex: 1,
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[700],
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: theme.spacing.base,
    marginBottom: theme.spacing.lg,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.lg,
    borderRadius: theme.radius.xl,
    gap: theme.spacing.sm,
  },
  primaryButton: {
    backgroundColor: theme.colors.primary[500],
    ...theme.shadows.md,
  },
  primaryButtonText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  secondaryButton: {
    backgroundColor: theme.colors.neutral.white,
    borderWidth: 2,
    borderColor: theme.colors.primary[500],
  },
  secondaryButtonText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.primary[500],
  },
  shareButton: {
    borderRadius: theme.radius.xl,
    overflow: 'hidden',
    marginBottom: theme.spacing.base,
    ...theme.shadows.md,
  },
  shareGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  shareButtonText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  newTryOnButton: {
    alignItems: 'center',
    paddingVertical: theme.spacing.base,
    marginBottom: theme.spacing['2xl'],
  },
  newTryOnText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.primary[500],
    fontWeight: theme.typography.fontWeights.medium,
  },
});