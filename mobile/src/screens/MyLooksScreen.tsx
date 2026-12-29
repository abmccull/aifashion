import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  FlatList,
  Image,
  Alert,
  Dimensions,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';
import * as ImagePicker from 'expo-image-picker';

import { RootStackParamList, UserLook } from '@/types';
import { COLORS, SPACING, TYPOGRAPHY, RADIUS, APP_CONFIG } from '@/constants';

type Props = StackScreenProps<RootStackParamList, 'MyLooks'>;

const { width: screenWidth } = Dimensions.get('window');
const numColumns = 2;
const itemWidth = (screenWidth - SPACING.md * 3) / numColumns;

export default function MyLooksScreen({ navigation }: Props) {
  const [userLooks, setUserLooks] = useState<UserLook[]>([]);
  const [, setSelectedLook] = useState<UserLook | null>(null);
  useEffect(() => {
    // Saved looks load from storage or the API once that path is connected.
    setUserLooks([]);
  }, []);

  const handleAddPhoto = () => {
    Alert.alert(
      'Add New Look',
      'How would you like to add a photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Take Photo', onPress: takePhoto },
        { text: 'Choose from Library', onPress: pickImage },
      ]
    );
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Camera access is required to take photos.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });

    if (!result.canceled) {
      navigation.navigate('Preview', { 
        imageUri: result.assets[0].uri, 
        type: 'user' 
      });
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Photo library access is required.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [3, 4],
      quality: 0.8,
    });

    if (!result.canceled) {
      navigation.navigate('Preview', { 
        imageUri: result.assets[0].uri, 
        type: 'user' 
      });
    }
  };

  const handleLookPress = (look: UserLook) => {
    setSelectedLook(look);
    Alert.alert(
      'Select Look',
      `Use "${look.name}" for try-on?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Try On Outfits', onPress: () => navigation.navigate('OutfitCapture') },
      ]
    );
  };

  const handleLookLongPress = (look: UserLook) => {
    if (look.isDefault) return;
    
    Alert.alert(
      'Manage Look',
      `What would you like to do with "${look.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Set as Default', onPress: () => setAsDefault(look) },
        { text: 'Delete', style: 'destructive', onPress: () => deleteLook(look) },
      ]
    );
  };

  const setAsDefault = (look: UserLook) => {
    const updatedLooks = userLooks.map(item => ({
      ...item,
      isDefault: item.id === look.id,
    }));
    setUserLooks(updatedLooks);
    Alert.alert('Success', `"${look.name}" is now your default look.`);
  };

  const deleteLook = (look: UserLook) => {
    const updatedLooks = userLooks.filter(item => item.id !== look.id);
    setUserLooks(updatedLooks);
    Alert.alert('Deleted', `"${look.name}" has been removed.`);
  };

  const renderLookItem = ({ item }: { item: UserLook }) => (
    <TouchableOpacity
      style={styles.lookItem}
      onPress={() => handleLookPress(item)}
      onLongPress={() => handleLookLongPress(item)}
      accessibilityRole="button"
      accessibilityLabel={item.name}
      accessibilityHint="Opens this look. Long press for more actions."
    >
      <Image source={{ uri: item.imageUri }} style={styles.lookImage} />
      <View style={styles.lookOverlay}>
        <Text style={styles.lookName} numberOfLines={1}>
          {item.name}
        </Text>
        {item.isDefault && (
          <View style={styles.defaultBadge}>
            <Text style={styles.defaultText}>Default</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyEmoji}>📷</Text>
      <Text style={styles.emptyTitle}>No Photos Yet</Text>
      <Text style={styles.emptySubtitle}>
        Add up to {APP_CONFIG.maxUserPhotos} photos to get started with virtual try-on
      </Text>
      <TouchableOpacity
        style={styles.emptyButton}
        onPress={handleAddPhoto}
        accessibilityRole="button"
        accessibilityLabel="Add your first photo"
      >
        <Text style={styles.emptyButtonText}>Add Your First Photo</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Looks</Text>
        <Text style={styles.subtitle}>
          {userLooks.length} of {APP_CONFIG.maxUserPhotos} photos
        </Text>
      </View>

      {userLooks.length === 0 ? (
        renderEmptyState()
      ) : (
        <>
          <FlatList
            data={userLooks}
            renderItem={renderLookItem}
            keyExtractor={(item) => item.id}
            numColumns={numColumns}
            contentContainerStyle={styles.listContainer}
            columnWrapperStyle={styles.row}
            showsVerticalScrollIndicator={false}
          />
          
          {userLooks.length < APP_CONFIG.maxUserPhotos && (
            <View style={styles.addButtonContainer}>
              <TouchableOpacity style={styles.addButton} onPress={handleAddPhoto}>
                <Text style={styles.addButtonText}>+ Add Photo</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  addButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.lg,
    paddingVertical: SPACING.md,
  },
  addButtonContainer: {
    paddingBottom: SPACING.lg,
    paddingHorizontal: SPACING.md,
  },
  addButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  container: {
    backgroundColor: COLORS.neutral[50],
    flex: 1,
  },
  defaultBadge: {
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    position: 'absolute',
    right: SPACING.sm,
    top: -SPACING.sm,
  },
  defaultText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  emptyButton: {
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  emptyButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  emptyContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  emptyEmoji: {
    fontSize: 80,
    marginBottom: SPACING.lg,
  },
  emptySubtitle: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.base,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.base,
    marginBottom: SPACING.xl,
    textAlign: 'center',
  },
  emptyTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  header: {
    borderBottomColor: COLORS.neutral[200],
    borderBottomWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  listContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  lookImage: {
    height: '100%',
    resizeMode: 'cover',
    width: '100%',
  },
  lookItem: {
    backgroundColor: COLORS.neutral[200],
    borderRadius: RADIUS.lg,
    height: itemWidth * 1.3,
    marginBottom: SPACING.md,
    overflow: 'hidden',
    position: 'relative',
    width: itemWidth,
  },
  lookName: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  lookOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    bottom: 0,
    left: 0,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    position: 'absolute',
    right: 0,
  },
  row: {
    justifyContent: 'space-between',
  },
  subtitle: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.base,
  },
  title: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes['2xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    marginBottom: SPACING.xs,
  },
});