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

  const handleGoHome = () => {
    navigation.navigate('Home');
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
            <Text style={styles.sectionTitle}>What's Next?</Text>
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
  container: {
    flex: 1,
    backgroundColor: COLORS.neutral[50],
  },
  loadingContainer: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  previewImage: {
    width: '100%',
    height: 300,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.xl,
  },
  loadingContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingTitle: {
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[900],
    marginTop: SPACING.md,
    textAlign: 'center',
  },
  loadingSubtext: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[600],
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
  },
  errorText: {
    fontSize: TYPOGRAPHY.fontSizes.lg,
    color: COLORS.error,
    textAlign: 'center',
    marginBottom: SPACING.xl,
  },
  retryButton: {
    backgroundColor: COLORS.primary[500],
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  scrollView: {
    flex: 1,
  },
  imageContainer: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.lg,
  },
  resultImage: {
    width: '100%',
    height: 250,
    borderRadius: RADIUS.lg,
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  infoContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  photoInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.lg,
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  photoIcon: {
    width: 80,
    height: 80,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.lg,
  },
  photoEmoji: {
    fontSize: 40,
  },
  photoDetails: {
    flex: 1,
  },
  photoTitle: {
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.xs,
  },
  photoSubtitle: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[600],
    marginBottom: SPACING.sm,
  },
  categoryBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.md,
    alignSelf: 'flex-start',
  },
  categoryText: {
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: '#fff',
  },
  nextStepsContainer: {
    backgroundColor: '#fff',
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    marginBottom: SPACING.lg,
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.sm,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: SPACING.sm,
  },
  stepIcon: {
    fontSize: 20,
    marginRight: SPACING.sm,
    marginTop: 2,
  },
  stepText: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[700],
    flex: 1,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.base,
  },
  actionButtons: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
    gap: SPACING.md,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: COLORS.primary[500],
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: '#fff',
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.neutral[300],
  },
  secondaryButtonText: {
    color: COLORS.neutral[700],
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
  },
});