import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';

import { RootStackParamList, UserLook, OutfitItem, FashionCategory } from '@/types';
import { COLORS, SPACING, TYPOGRAPHY, RADIUS } from '@/constants';

type Props = StackScreenProps<RootStackParamList, 'Preview'>;

export default function PreviewScreen({ navigation, route }: Props) {
  const { imageUri, type } = route.params;
  const [processing, setProcessing] = useState(true);
  const [photoData, setPhotoData] = useState<UserLook | OutfitItem | null>(null);

  useEffect(() => {
    // Process the captured image
    processImage();
  }, []);

  const processImage = async () => {
    try {
      setProcessing(true);
      
      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      if (type === 'user') {
        // Mock user look data
        const mockUserLook: UserLook = {
          id: Date.now().toString(),
          imageUri,
          name: 'My Look',
          isDefault: false,
          createdAt: new Date(),
        };
        setPhotoData(mockUserLook);
      } else {
        // Mock outfit item data
        const mockOutfitItem: OutfitItem = {
          id: Date.now().toString(),
          imageUri,
          category: FashionCategory.TOPS,
          description: 'Captured outfit item',
          createdAt: new Date(),
        };
        setPhotoData(mockOutfitItem);
      }
    } catch (error) {
      console.error('Processing error:', error);
      Alert.alert('Processing Failed', 'Please try capturing again.');
    } finally {
      setProcessing(false);
    }
  };

  const getCategoryColor = (category: FashionCategory): string => {
    switch (category) {
      case FashionCategory.TOPS:
        return COLORS.fashion.tops;
      case FashionCategory.BOTTOMS:
        return COLORS.fashion.bottoms;
      case FashionCategory.DRESSES:
        return COLORS.fashion.dresses;
      case FashionCategory.OUTERWEAR:
        return COLORS.fashion.outerwear;
      case FashionCategory.ACCESSORIES:
        return COLORS.fashion.accessories;
      case FashionCategory.SHOES:
        return COLORS.fashion.shoes;
      default:
        return COLORS.primary[500];
    }
  };

  const getCategoryLabel = (category: FashionCategory): string => {
    switch (category) {
      case FashionCategory.TOPS:
        return 'Top';
      case FashionCategory.BOTTOMS:
        return 'Bottom';
      case FashionCategory.DRESSES:
        return 'Dress';
      case FashionCategory.OUTERWEAR:
        return 'Outerwear';
      case FashionCategory.ACCESSORIES:
        return 'Accessory';
      case FashionCategory.SHOES:
        return 'Shoes';
      default:
        return 'Item';
    }
  };

  const handleCaptureAnother = () => {
    navigation.navigate('Camera');
  };

  const handleTryOn = () => {
    if (type === 'user') {
      navigation.navigate('OutfitCapture');
    } else {
      navigation.navigate('MyLooks');
    }
  };

  const handleSavePhoto = () => {
    // TODO: Implement save functionality
    if (type === 'user') {
      Alert.alert('Saved!', 'Photo saved to My Looks.');
    } else {
      Alert.alert('Saved!', 'Outfit saved to your collection.');
    }
    navigation.navigate('Home');
  };

  if (processing) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Image source={{ uri: imageUri }} style={styles.previewImage} />
          <View style={styles.loadingContent}>
            <ActivityIndicator size="large" color={COLORS.primary[500]} />
            <Text style={styles.loadingTitle}>
              {type === 'user' ? 'Processing Photo...' : 'Analyzing Outfit...'}
            </Text>
            <Text style={styles.loadingSubtext}>
              {type === 'user' ? 'Setting up your look' : 'Identifying outfit details'}
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!photoData) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>Processing failed. Please try again.</Text>
          <TouchableOpacity style={styles.retryButton} onPress={handleCaptureAnother}>
            <Text style={styles.retryButtonText}>Capture Another</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Image Section */}
        <View style={styles.imageContainer}>
          <Image source={{ uri: imageUri }} style={styles.resultImage} />
        </View>

        {/* Photo Info Section */}
        <View style={styles.infoContainer}>
          <View style={styles.photoInfoCard}>
            <View style={styles.photoIcon}>
              <Text style={styles.photoEmoji}>
                {type === 'user' ? '👤' : '👕'}
              </Text>
            </View>
            <View style={styles.photoDetails}>
              <Text style={styles.photoTitle}>
                {type === 'user' ? 'Your Photo' : 'Outfit Item'}
              </Text>
              <Text style={styles.photoSubtitle}>
                {type === 'user' 
                  ? 'Ready for virtual try-on!' 
                  : `${getCategoryLabel((photoData as OutfitItem).category || FashionCategory.TOPS)} captured`
                }
              </Text>
              {type === 'outfit' && (photoData as OutfitItem).category && (
                <View 
                  style={[
                    styles.categoryBadge,
                    { backgroundColor: getCategoryColor((photoData as OutfitItem).category) }
                  ]}
                >
                  <Text style={styles.categoryText}>
                    {getCategoryLabel((photoData as OutfitItem).category)}
                  </Text>
                </View>
              )}
            </View>
          </View>

          {/* Next Steps */}
          <View style={styles.nextStepsContainer}>
            <Text style={styles.sectionTitle}>What&apos;s Next?</Text>
            <View style={styles.stepItem}>
              <Text style={styles.stepIcon}>✨</Text>
              <Text style={styles.stepText}>
                {type === 'user' 
                  ? 'Capture outfits to try them on virtually'
                  : 'Select a photo from My Looks to see how this outfit looks on you'
                }
              </Text>
            </View>
            <View style={styles.stepItem}>
              <Text style={styles.stepIcon}>💾</Text>
              <Text style={styles.stepText}>
                Save this {type === 'user' ? 'photo' : 'outfit'} to your collection
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Action Buttons */}
      <View style={styles.actionButtons}>
        <TouchableOpacity style={styles.secondaryButton} onPress={handleSavePhoto}>
          <Text style={styles.secondaryButtonText}>Save Photo</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.primaryButton} onPress={handleTryOn}>
          <Text style={styles.primaryButtonText}>
            {type === 'user' ? 'Try On Outfits' : 'Start Try-On'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actionButtons: {
    flexDirection: 'row',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  categoryText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  container: {
    backgroundColor: COLORS.neutral[50],
    flex: 1,
  },
  errorContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  errorText: {
    color: COLORS.error,
    fontSize: TYPOGRAPHY.fontSizes.lg,
    marginBottom: SPACING.xl,
    textAlign: 'center',
  },
  imageContainer: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.lg,
  },
  infoContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  loadingContainer: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  loadingContent: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  loadingSubtext: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.base,
    marginTop: SPACING.sm,
    textAlign: 'center',
  },
  loadingTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginTop: SPACING.md,
    textAlign: 'center',
  },
  nextStepsContainer: {
    backgroundColor: '#fff',
    borderRadius: RADIUS.lg,
    elevation: 2,
    marginBottom: SPACING.lg,
    padding: SPACING.lg,
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  photoDetails: {
    flex: 1,
  },
  photoEmoji: {
    fontSize: 40,
  },
  photoIcon: {
    alignItems: 'center',
    backgroundColor: COLORS.primary[100],
    borderRadius: RADIUS.full,
    height: 80,
    justifyContent: 'center',
    marginRight: SPACING.lg,
    width: 80,
  },
  photoInfoCard: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: RADIUS.lg,
    elevation: 2,
    flexDirection: 'row',
    marginBottom: SPACING.lg,
    padding: SPACING.lg,
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  photoSubtitle: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.base,
    marginBottom: SPACING.sm,
  },
  photoTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: SPACING.xs,
  },
  previewImage: {
    borderRadius: RADIUS.lg,
    height: 300,
    marginBottom: SPACING.xl,
    width: '100%',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.lg,
    flex: 1,
    paddingVertical: SPACING.md,
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  resultImage: {
    borderRadius: RADIUS.lg,
    elevation: 4,
    height: 250,
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    width: '100%',
  },
  retryButton: {
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  scrollView: {
    flex: 1,
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: COLORS.neutral[300],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    flex: 1,
    paddingVertical: SPACING.md,
  },
  secondaryButtonText: {
    color: COLORS.neutral[700],
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
  },
  sectionTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: SPACING.sm,
  },
  stepIcon: {
    fontSize: 20,
    marginRight: SPACING.sm,
    marginTop: 2,
  },
  stepItem: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    marginBottom: SPACING.sm,
  },
  stepText: {
    color: COLORS.neutral[700],
    flex: 1,
    fontSize: TYPOGRAPHY.fontSizes.base,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.base,
  },
});