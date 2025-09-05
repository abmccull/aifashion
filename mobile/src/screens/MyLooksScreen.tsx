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
  const [selectedLook, setSelectedLook] = useState<UserLook | null>(null);

  useEffect(() => {
    // Mock data - in real app, load from storage/API
    const mockLooks: UserLook[] = [
      {
        id: '1',
        imageUri: 'https://via.placeholder.com/300x400/7B68EE/ffffff?text=Look+1',
        name: 'My Default Look',
        isDefault: true,
        createdAt: new Date(Date.now() - 86400000),
      },
      {
        id: '2',
        imageUri: 'https://via.placeholder.com/300x400/EC4899/ffffff?text=Look+2',
        name: 'Casual Friday',
        isDefault: false,
        createdAt: new Date(Date.now() - 172800000),
      },
    ];
    setUserLooks(mockLooks);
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
      <TouchableOpacity style={styles.emptyButton} onPress={handleAddPhoto}>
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
  container: {
    flex: 1,
    backgroundColor: COLORS.neutral[50],
  },
  header: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.neutral[200],
  },
  title: {
    fontSize: TYPOGRAPHY.fontSizes['2xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.xs,
  },
  subtitle: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[600],
  },
  listContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  row: {
    justifyContent: 'space-between',
  },
  lookItem: {
    width: itemWidth,
    height: itemWidth * 1.3,
    marginBottom: SPACING.md,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    backgroundColor: COLORS.neutral[200],
    position: 'relative',
  },
  lookImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  lookOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  lookName: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  defaultBadge: {
    position: 'absolute',
    top: -SPACING.sm,
    right: SPACING.sm,
    backgroundColor: COLORS.primary[500],
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  defaultText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  addButtonContainer: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  addButton: {
    backgroundColor: COLORS.primary[500],
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
  },
  addButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.xl,
  },
  emptyEmoji: {
    fontSize: 80,
    marginBottom: SPACING.lg,
  },
  emptyTitle: {
    fontSize: TYPOGRAPHY.fontSizes.xl,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.sm,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    color: COLORS.neutral[600],
    textAlign: 'center',
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.base,
    marginBottom: SPACING.xl,
  },
  emptyButton: {
    backgroundColor: COLORS.primary[500],
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  emptyButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
});