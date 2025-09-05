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

import { RootStackParamList, WardrobeItem, FashionCategory } from '@/types';
import { COLORS, SPACING, TYPOGRAPHY, RADIUS } from '@/constants';

type Props = StackScreenProps<RootStackParamList, 'Wardrobe'>;

const { width: screenWidth } = Dimensions.get('window');
const numColumns = 2;
const itemWidth = (screenWidth - SPACING.md * 3) / numColumns;

const FILTER_OPTIONS = [
  { label: 'All', value: 'all' },
  { label: 'Favorites', value: 'favorites' },
  { label: 'Recent', value: 'recent' },
  { label: 'Tops', value: FashionCategory.TOPS },
  { label: 'Bottoms', value: FashionCategory.BOTTOMS },
  { label: 'Dresses', value: FashionCategory.DRESSES },
];

export default function WardrobeScreen({ navigation }: Props) {
  const [wardrobeItems, setWardrobeItems] = useState<WardrobeItem[]>([]);
  const [filteredItems, setFilteredItems] = useState<WardrobeItem[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<string>('all');

  useEffect(() => {
    // Mock data - in real app, load from storage/API
    const mockItems: WardrobeItem[] = [
      {
        id: '1',
        tryOnResult: {
          id: '1',
          userLookId: 'user1',
          outfitItemId: 'outfit1',
          resultImageUri: 'https://via.placeholder.com/300x400/7B68EE/ffffff?text=Try-On+1',
          confidence: 0.92,
          createdAt: new Date(Date.now() - 86400000),
          saved: true,
          styleRecommendations: [],
        },
        name: 'Summer Casual Look',
        tags: ['casual', 'summer', 'comfortable'],
        favorite: true,
        createdAt: new Date(Date.now() - 86400000),
      },
      {
        id: '2',
        tryOnResult: {
          id: '2',
          userLookId: 'user1',
          outfitItemId: 'outfit2',
          resultImageUri: 'https://via.placeholder.com/300x400/EC4899/ffffff?text=Try-On+2',
          confidence: 0.87,
          createdAt: new Date(Date.now() - 172800000),
          saved: true,
          styleRecommendations: [],
        },
        name: 'Office Professional',
        tags: ['formal', 'work', 'professional'],
        favorite: false,
        createdAt: new Date(Date.now() - 172800000),
      },
      {
        id: '3',
        tryOnResult: {
          id: '3',
          userLookId: 'user1',
          outfitItemId: 'outfit3',
          resultImageUri: 'https://via.placeholder.com/300x400/8B5CF6/ffffff?text=Try-On+3',
          confidence: 0.95,
          createdAt: new Date(Date.now() - 259200000),
          saved: true,
          styleRecommendations: [],
        },
        name: 'Weekend Chic',
        tags: ['weekend', 'chic', 'stylish'],
        favorite: true,
        createdAt: new Date(Date.now() - 259200000),
      },
    ];
    setWardrobeItems(mockItems);
    setFilteredItems(mockItems);
  }, []);

  useEffect(() => {
    filterItems();
  }, [selectedFilter, wardrobeItems]);

  const filterItems = () => {
    let filtered = [...wardrobeItems];

    switch (selectedFilter) {
      case 'favorites':
        filtered = filtered.filter(item => item.favorite);
        break;
      case 'recent':
        filtered = filtered.sort((a, b) => 
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ).slice(0, 10);
        break;
      default:
        break;
    }

    setFilteredItems(filtered);
  };

  const handleItemPress = (item: WardrobeItem) => {
    Alert.alert(
      item.name || 'Wardrobe Item',
      'What would you like to do?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'View Details', onPress: () => viewItemDetails(item) },
        { text: 'Share', onPress: () => shareItem(item) },
        { text: 'Delete', style: 'destructive', onPress: () => deleteItem(item) },
      ]
    );
  };

  const handleItemLongPress = (item: WardrobeItem) => {
    toggleFavorite(item);
  };

  const viewItemDetails = (item: WardrobeItem) => {
    // In a real app, navigate to a detailed view
    Alert.alert(
      'Item Details',
      `Name: ${item.name}\nTags: ${item.tags.join(', ')}\nConfidence: ${Math.round(item.tryOnResult.confidence * 100)}%`,
      [{ text: 'OK' }]
    );
  };

  const shareItem = (item: WardrobeItem) => {
    Alert.alert(
      'Share',
      'Sharing functionality would be implemented here.',
      [{ text: 'OK' }]
    );
  };

  const deleteItem = (item: WardrobeItem) => {
    Alert.alert(
      'Delete Item',
      'Are you sure you want to delete this item from your wardrobe?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive', 
          onPress: () => {
            const updatedItems = wardrobeItems.filter(i => i.id !== item.id);
            setWardrobeItems(updatedItems);
            Alert.alert('Deleted', 'Item removed from wardrobe.');
          }
        },
      ]
    );
  };

  const toggleFavorite = (item: WardrobeItem) => {
    const updatedItems = wardrobeItems.map(i => 
      i.id === item.id ? { ...i, favorite: !i.favorite } : i
    );
    setWardrobeItems(updatedItems);
  };

  const renderFilterButton = (option: { label: string; value: string }) => (
    <TouchableOpacity
      key={option.value}
      style={[
        styles.filterButton,
        selectedFilter === option.value && styles.activeFilterButton,
      ]}
      onPress={() => setSelectedFilter(option.value)}
    >
      <Text
        style={[
          styles.filterButtonText,
          selectedFilter === option.value && styles.activeFilterButtonText,
        ]}
      >
        {option.label}
      </Text>
    </TouchableOpacity>
  );

  const renderWardrobeItem = ({ item }: { item: WardrobeItem }) => (
    <TouchableOpacity
      style={styles.wardrobeItem}
      onPress={() => handleItemPress(item)}
      onLongPress={() => handleItemLongPress(item)}
    >
      <Image 
        source={{ uri: item.tryOnResult.resultImageUri }} 
        style={styles.itemImage} 
      />
      <View style={styles.itemOverlay}>
        <View style={styles.itemHeader}>
          {item.favorite && (
            <View style={styles.favoriteIcon}>
              <Text style={styles.favoriteText}>❤️</Text>
            </View>
          )}
          <View style={styles.confidenceIndicator}>
            <Text style={styles.confidenceText}>
              {Math.round(item.tryOnResult.confidence * 100)}%
            </Text>
          </View>
        </View>
        <View style={styles.itemFooter}>
          <Text style={styles.itemName} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.itemDate}>
            {item.createdAt.toLocaleDateString()}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyEmoji}>👗</Text>
      <Text style={styles.emptyTitle}>No Items Yet</Text>
      <Text style={styles.emptySubtitle}>
        {selectedFilter === 'favorites' 
          ? 'No favorite items found. Long press on items to add them to favorites!'
          : selectedFilter === 'recent'
          ? 'No recent try-ons found.'
          : 'Start creating try-ons to build your wardrobe collection!'
        }
      </Text>
      {selectedFilter === 'all' && (
        <TouchableOpacity 
          style={styles.emptyButton} 
          onPress={() => navigation.navigate('Home')}
        >
          <Text style={styles.emptyButtonText}>Start Try-On</Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>My Wardrobe</Text>
        <Text style={styles.subtitle}>
          {filteredItems.length} item{filteredItems.length !== 1 ? 's' : ''}
        </Text>
      </View>

      {/* Filters */}
      <View style={styles.filtersContainer}>
        <FlatList
          data={FILTER_OPTIONS}
          renderItem={({ item }) => renderFilterButton(item)}
          keyExtractor={(item) => item.value}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filtersList}
        />
      </View>

      {/* Wardrobe Items */}
      {filteredItems.length === 0 ? (
        renderEmptyState()
      ) : (
        <FlatList
          data={filteredItems}
          renderItem={renderWardrobeItem}
          keyExtractor={(item) => item.id}
          numColumns={numColumns}
          contentContainerStyle={styles.listContainer}
          columnWrapperStyle={styles.row}
          showsVerticalScrollIndicator={false}
        />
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
  filtersContainer: {
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.neutral[200],
  },
  filtersList: {
    paddingHorizontal: SPACING.md,
  },
  filterButton: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.neutral[100],
    marginRight: SPACING.sm,
  },
  activeFilterButton: {
    backgroundColor: COLORS.primary[500],
  },
  filterButtonText: {
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
    color: COLORS.neutral[700],
  },
  activeFilterButtonText: {
    color: '#fff',
  },
  listContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  row: {
    justifyContent: 'space-between',
  },
  wardrobeItem: {
    width: itemWidth,
    height: itemWidth * 1.3,
    marginBottom: SPACING.md,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    backgroundColor: COLORS.neutral[200],
    position: 'relative',
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  itemImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  itemOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'space-between',
    padding: SPACING.sm,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  favoriteIcon: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: RADIUS.full,
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteText: {
    fontSize: 14,
  },
  confidenceIndicator: {
    backgroundColor: COLORS.success,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    borderRadius: RADIUS.sm,
  },
  confidenceText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  itemFooter: {
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
  },
  itemName: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: 2,
  },
  itemDate: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: TYPOGRAPHY.fontSizes.xs,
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