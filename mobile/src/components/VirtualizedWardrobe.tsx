import React, { useMemo, useCallback, useState, useRef } from 'react';
import { View, StyleSheet, Dimensions, RefreshControl } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import OptimizedImage from './OptimizedImage';
import { performanceManager } from '../services/performanceManager';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ITEM_MARGIN = 8;
const NUM_COLUMNS = 2;
const ITEM_WIDTH = (SCREEN_WIDTH - (NUM_COLUMNS + 1) * ITEM_MARGIN) / NUM_COLUMNS;

interface WardrobeItem {
  id: string;
  name: string;
  category: string;
  imageUrl: string;
  thumbnailUrl?: string;
  isFavorite: boolean;
  brand?: string;
  color?: string;
  lastUsed?: string;
}

interface VirtualizedWardrobeProps {
  items: WardrobeItem[];
  onItemPress: (item: WardrobeItem) => void;
  onFavoritePress: (item: WardrobeItem) => void;
  onRefresh?: () => Promise<void>;
  loading?: boolean;
  numColumns?: number;
  estimatedItemSize?: number;
}

/**
 * High-performance virtualized wardrobe component
 * Uses FlashList for 60fps scrolling and optimized rendering
 */
const VirtualizedWardrobe: React.FC<VirtualizedWardrobeProps> = ({
  items,
  onItemPress,
  onFavoritePress,
  onRefresh,
  loading = false,
  numColumns = NUM_COLUMNS,
  estimatedItemSize = 200
}) => {
  const [refreshing, setRefreshing] = useState(false);
  const flashListRef = useRef<FlashList<WardrobeItem>>(null);
  const viewabilityConfig = useRef({
    itemVisiblePercentThreshold: 50,
    minimumViewTime: 300
  });

  // Optimize data with memoization
  const optimizedItems = useMemo(() => {
    const settings = performanceManager.getOptimalSettings();
    
    // Sort by priority: favorites first, then by last used
    return [...items].sort((a, b) => {
      if (a.isFavorite && !b.isFavorite) return -1;
      if (!a.isFavorite && b.isFavorite) return 1;
      
      const aLastUsed = new Date(a.lastUsed || 0).getTime();
      const bLastUsed = new Date(b.lastUsed || 0).getTime();
      return bLastUsed - aLastUsed;
    });
  }, [items]);

  const handleRefresh = useCallback(async () => {
    if (!onRefresh) return;
    
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }, [onRefresh]);

  const handleItemPress = useCallback((item: WardrobeItem) => {
    const debouncedPress = performanceManager.debounce(
      onItemPress,
      300,
      `item_press_${item.id}`
    );
    debouncedPress(item);
  }, [onItemPress]);

  const handleFavoritePress = useCallback((item: WardrobeItem) => {
    const debouncedFavorite = performanceManager.debounce(
      onFavoritePress,
      200,
      `favorite_${item.id}`
    );
    debouncedFavorite(item);
  }, [onFavoritePress]);

  const renderItem = useCallback(({ item, index }: { item: WardrobeItem; index: number }) => {
    const settings = performanceManager.getOptimalSettings();
    
    return (
      <WardrobeItemCard
        item={item}
        index={index}
        onPress={() => handleItemPress(item)}
        onFavoritePress={() => handleFavoritePress(item)}
        lazy={index > 10} // Lazy load items beyond first 10
        quality={settings.imageQuality > 0.8 ? 'high' : 'medium'}
      />
    );
  }, [handleItemPress, handleFavoritePress]);

  const getItemType = useCallback((item: WardrobeItem) => {
    // Group similar items for better recycling
    return item.category;
  }, []);

  const keyExtractor = useCallback((item: WardrobeItem) => item.id, []);

  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    // Prefetch images for nearby items
    const visibleItems = viewableItems.map(item => item.item);
    const imagesToPrefetch = visibleItems
      .slice(0, 5)
      .map(item => item.thumbnailUrl || item.imageUrl)
      .filter(Boolean);
      
    if (imagesToPrefetch.length > 0) {
      performanceManager.prefetchCriticalResources(imagesToPrefetch);
    }
  }, []);

  return (
    <View style={styles.container}>
      <FlashList
        ref={flashListRef}
        data={optimizedItems}
        renderItem={renderItem}
        keyExtractor={keyExtractor}
        getItemType={getItemType}
        numColumns={numColumns}
        estimatedItemSize={estimatedItemSize}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={true}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={100}
        initialNumToRender={20}
        windowSize={10}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig.current}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={['#007AFF']}
              tintColor="#007AFF"
            />
          ) : undefined
        }
      />
    </View>
  );
};

interface WardrobeItemCardProps {
  item: WardrobeItem;
  index: number;
  onPress: () => void;
  onFavoritePress: () => void;
  lazy?: boolean;
  quality?: 'low' | 'medium' | 'high';
}

const WardrobeItemCard: React.FC<WardrobeItemCardProps> = React.memo(({
  item,
  index,
  onPress,
  onFavoritePress,
  lazy = false,
  quality = 'medium'
}) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  
  const imageSource = useMemo(() => ({
    uri: item.thumbnailUrl || item.imageUrl
  }), [item.thumbnailUrl, item.imageUrl]);

  const handleImageLoadEnd = useCallback(() => {
    setImageLoaded(true);
  }, []);

  return (
    <View style={[styles.itemContainer, { marginLeft: index % 2 === 0 ? ITEM_MARGIN : ITEM_MARGIN / 2 }]}>
      <View style={styles.imageContainer}>
        <OptimizedImage
          source={imageSource}
          style={styles.itemImage}
          lazy={lazy}
          quality={quality}
          priority={index < 6 ? 'high' : 'normal'}
          onLoadEnd={handleImageLoadEnd}
          cacheKey={`wardrobe_${item.id}`}
          placeholder={<View style={styles.imagePlaceholder} />}
        />
        
        {/* Favorite button overlay */}
        <View style={styles.favoriteContainer}>
          <View style={[
            styles.favoriteButton,
            { backgroundColor: item.isFavorite ? '#FF3B30' : 'rgba(0,0,0,0.3)' }
          ]}>
            <View style={styles.heartIcon} />
          </View>
        </View>
      </View>
      
      {/* Item info */}
      <View style={styles.itemInfo}>
        <View style={styles.itemName} />
        <View style={styles.itemBrand} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  contentContainer: {
    padding: ITEM_MARGIN / 2,
  },
  itemContainer: {
    width: ITEM_WIDTH,
    marginBottom: ITEM_MARGIN,
    marginRight: ITEM_MARGIN / 2,
  },
  imageContainer: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#f5f5f5',
  },
  itemImage: {
    width: '100%',
    aspectRatio: 3/4,
  },
  imagePlaceholder: {
    width: '100%',
    aspectRatio: 3/4,
    backgroundColor: '#e5e5e5',
  },
  favoriteContainer: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  favoriteButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heartIcon: {
    width: 14,
    height: 14,
    backgroundColor: 'white',
    // This would be replaced with an actual heart icon
  },
  itemInfo: {
    paddingTop: 8,
    paddingHorizontal: 4,
  },
  itemName: {
    height: 14,
    backgroundColor: '#e0e0e0',
    borderRadius: 2,
    marginBottom: 4,
  },
  itemBrand: {
    height: 12,
    width: '60%',
    backgroundColor: '#f0f0f0',
    borderRadius: 2,
  },
});

export default VirtualizedWardrobe;