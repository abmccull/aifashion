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
    // Wardrobe items load from the API once that client path is connected.
    setWardrobeItems([]);
    setFilteredItems([]);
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

  const shareItem = (_item: WardrobeItem) => {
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
          accessibilityRole="button"
          accessibilityLabel="Start try-on"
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
  activeFilterButton: {
    backgroundColor: COLORS.primary[500],
  },
  activeFilterButtonText: {
    color: '#fff',
  },
  confidenceIndicator: {
    backgroundColor: COLORS.success,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
  },
  confidenceText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.xs,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  container: {
    backgroundColor: COLORS.neutral[50],
    flex: 1,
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
  favoriteIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: RADIUS.full,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  favoriteText: {
    fontSize: 14,
  },
  filterButton: {
    backgroundColor: COLORS.neutral[100],
    borderRadius: RADIUS.full,
    marginRight: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  filterButtonText: {
    color: COLORS.neutral[700],
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
  },
  filtersContainer: {
    borderBottomColor: COLORS.neutral[200],
    borderBottomWidth: 1,
    paddingVertical: SPACING.md,
  },
  filtersList: {
    paddingHorizontal: SPACING.md,
  },
  header: {
    borderBottomColor: COLORS.neutral[200],
    borderBottomWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  itemDate: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: TYPOGRAPHY.fontSizes.xs,
  },
  itemFooter: {
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderRadius: RADIUS.sm,
    padding: SPACING.xs,
  },
  itemHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  itemImage: {
    height: '100%',
    resizeMode: 'cover',
    width: '100%',
  },
  itemName: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: 2,
  },
  itemOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    bottom: 0,
    justifyContent: 'space-between',
    left: 0,
    padding: SPACING.sm,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  listContainer: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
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
  wardrobeItem: {
    backgroundColor: COLORS.neutral[200],
    borderRadius: RADIUS.lg,
    elevation: 3,
    height: itemWidth * 1.3,
    marginBottom: SPACING.md,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: COLORS.neutral[900],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    width: itemWidth,
  },
});