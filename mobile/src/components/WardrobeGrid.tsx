import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  TextInput,
  StyleSheet,
  Dimensions,
  ImageSourcePropType,
  RefreshControl,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  interpolate,
  runOnJS,
  Layout,
  FadeInUp,
  FadeOutDown,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../theme/theme';
import { ShimmerFashion } from './LoadingFashion';

const { width } = Dimensions.get('window');

export interface WardrobeItem {
  id: string;
  image: ImageSourcePropType;
  category: string;
  brand?: string;
  color: string;
  favorite: boolean;
  tags: string[];
  createdAt: Date;
}

interface WardrobeGridProps {
  items: WardrobeItem[];
  onItemPress: (item: WardrobeItem) => void;
  onItemLongPress?: (item: WardrobeItem) => void;
  onFavoriteToggle: (itemId: string) => void;
  onAddItem: () => void;
  loading?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  searchPlaceholder?: string;
}

const CATEGORIES = ['All', 'Tops', 'Bottoms', 'Dresses', 'Shoes', 'Accessories'];
const COLORS = ['All', 'Black', 'White', 'Blue', 'Red', 'Green', 'Pink', 'Yellow', 'Purple', 'Brown'];

export const WardrobeGrid: React.FC<WardrobeGridProps> = ({
  items,
  onItemPress,
  onItemLongPress,
  onFavoriteToggle,
  onAddItem,
  loading = false,
  refreshing = false,
  onRefresh,
  searchPlaceholder = 'Search your wardrobe...',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedColor, setSelectedColor] = useState('All');
  const [showFilters, setShowFilters] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Animation values
  const filterHeight = useSharedValue(0);
  const addButtonScale = useSharedValue(1);

  // Filtered items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch = 
        item.brand?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));
      
      const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesColor = selectedColor === 'All' || item.color === selectedColor;

      return matchesSearch && matchesCategory && matchesColor;
    });
  }, [items, searchQuery, selectedCategory, selectedColor]);

  useEffect(() => {
    filterHeight.value = withSpring(showFilters ? 120 : 0, {
      damping: 15,
      stiffness: 150,
    });
  }, [showFilters]);

  const handleAddPress = () => {
    addButtonScale.value = withSpring(0.9, { damping: 10, stiffness: 200 }, () => {
      addButtonScale.value = withSpring(1, { damping: 10, stiffness: 200 });
      runOnJS(onAddItem)();
    });
  };

  const filterAnimatedStyle = useAnimatedStyle(() => ({
    height: filterHeight.value,
    opacity: interpolate(filterHeight.value, [0, 120], [0, 1]),
  }));

  const addButtonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: addButtonScale.value }],
  }));

  const WardrobeCard = ({ item, index }: { item: WardrobeItem; index: number }) => {
    const cardScale = useSharedValue(1);
    const favoriteScale = useSharedValue(1);

    const handlePress = () => {
      cardScale.value = withSpring(0.95, { damping: 10, stiffness: 200 }, () => {
        cardScale.value = withSpring(1, { damping: 10, stiffness: 200 });
        runOnJS(onItemPress)(item);
      });
    };

    const handleFavoritePress = () => {
      favoriteScale.value = withSpring(1.2, { damping: 10, stiffness: 200 }, () => {
        favoriteScale.value = withSpring(1, { damping: 10, stiffness: 200 });
        runOnJS(onFavoriteToggle)(item.id);
      });
    };

    const cardAnimatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: cardScale.value }],
    }));

    const favoriteAnimatedStyle = useAnimatedStyle(() => ({
      transform: [{ scale: favoriteScale.value }],
    }));

    const cardWidth = viewMode === 'grid' 
      ? (width - theme.spacing.lg * 3) / 2 
      : width - theme.spacing.lg * 2;
    
    const aspectRatio = viewMode === 'grid' ? 3/4 : 16/9;

    return (
      <Animated.View
        entering={FadeInUp.delay(index * 100)}
        exiting={FadeOutDown}
        layout={Layout.springify()}
        style={cardAnimatedStyle}
      >
        <TouchableOpacity
          style={[
            styles.wardrobeCard,
            {
              width: cardWidth,
              flexDirection: viewMode === 'list' ? 'row' : 'column',
            },
          ]}
          onPress={handlePress}
          onLongPress={() => onItemLongPress?.(item)}
          activeOpacity={0.9}
        >
          {/* Image Container */}
          <View
            style={[
              styles.imageContainer,
              {
                width: viewMode === 'list' ? cardWidth * 0.3 : cardWidth,
                aspectRatio,
              },
            ]}
          >
            <Image
              source={item.image}
              style={styles.itemImage}
              resizeMode="cover"
            />
            
            {/* Overlay with favorite button */}
            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.1)']}
              style={styles.imageOverlay}
            >
              <Animated.View style={favoriteAnimatedStyle}>
                <TouchableOpacity
                  style={styles.favoriteButton}
                  onPress={handleFavoritePress}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name={item.favorite ? 'heart' : 'heart-outline'}
                    size={20}
                    color={item.favorite ? theme.colors.error : theme.colors.neutral.white}
                  />
                </TouchableOpacity>
              </Animated.View>
            </LinearGradient>
          </View>

          {/* Content */}
          <View
            style={[
              styles.cardContent,
              {
                flex: viewMode === 'list' ? 1 : 0,
                paddingLeft: viewMode === 'list' ? theme.spacing.base : 0,
              },
            ]}
          >
            <Text style={styles.itemCategory} numberOfLines={1}>
              {item.category}
            </Text>
            {item.brand && (
              <Text style={styles.itemBrand} numberOfLines={1}>
                {item.brand}
              </Text>
            )}
            
            {/* Tags */}
            <View style={styles.tagsContainer}>
              {item.tags.slice(0, 2).map((tag, tagIndex) => (
                <View key={tagIndex} style={styles.tag}>
                  <Text style={styles.tagText}>{tag}</Text>
                </View>
              ))}
              {item.tags.length > 2 && (
                <Text style={styles.moreTagsText}>+{item.tags.length - 2}</Text>
              )}
            </View>
          </View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const FilterChip = ({ 
    title, 
    selected, 
    onPress 
  }: { 
    title: string; 
    selected: boolean; 
    onPress: () => void; 
  }) => (
    <TouchableOpacity
      style={[
        styles.filterChip,
        selected && styles.filterChipSelected,
      ]}
      onPress={onPress}
    >
      <Text
        style={[
          styles.filterChipText,
          selected && styles.filterChipTextSelected,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <View style={styles.gridContainer}>
          {[...Array(6)].map((_, index) => (
            <ShimmerFashion
              key={index}
              width={(width - theme.spacing.lg * 3) / 2}
              height={((width - theme.spacing.lg * 3) / 2) * 1.33}
              borderRadius={theme.radius.lg}
            />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Search and Controls */}
      <View style={styles.headerContainer}>
        <View style={styles.searchContainer}>
          <Ionicons
            name="search"
            size={20}
            color={theme.colors.neutral[500]}
            style={styles.searchIcon}
          />
          <TextInput
            style={styles.searchInput}
            placeholder={searchPlaceholder}
            placeholderTextColor={theme.colors.neutral[500]}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>

        <View style={styles.controlsContainer}>
          <TouchableOpacity
            style={[styles.controlButton, showFilters && styles.controlButtonActive]}
            onPress={() => setShowFilters(!showFilters)}
          >
            <Ionicons
              name="options"
              size={20}
              color={showFilters ? theme.colors.primary[500] : theme.colors.neutral[600]}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.controlButton}
            onPress={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
          >
            <Ionicons
              name={viewMode === 'grid' ? 'list' : 'grid'}
              size={20}
              color={theme.colors.neutral[600]}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Filters */}
      <Animated.View style={[styles.filtersContainer, filterAnimatedStyle]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
        >
          <Text style={styles.filterLabel}>Category:</Text>
          {CATEGORIES.map((category) => (
            <FilterChip
              key={category}
              title={category}
              selected={selectedCategory === category}
              onPress={() => setSelectedCategory(category)}
            />
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
        >
          <Text style={styles.filterLabel}>Color:</Text>
          {COLORS.map((color) => (
            <FilterChip
              key={color}
              title={color}
              selected={selectedColor === color}
              onPress={() => setSelectedColor(color)}
            />
          ))}
        </ScrollView>
      </Animated.View>

      {/* Content */}
      <ScrollView
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          ) : undefined
        }
      >
        {filteredItems.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons
              name="shirt-outline"
              size={64}
              color={theme.colors.neutral[400]}
            />
            <Text style={styles.emptyTitle}>
              {searchQuery ? 'No items found' : 'Your wardrobe is empty'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery 
                ? 'Try adjusting your search or filters'
                : 'Start building your digital wardrobe'
              }
            </Text>
          </View>
        ) : (
          <View
            style={[
              styles.gridContainer,
              viewMode === 'list' && styles.listContainer,
            ]}
          >
            {filteredItems.map((item, index) => (
              <WardrobeCard key={item.id} item={item} index={index} />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Add Button */}
      <Animated.View style={[styles.addButtonContainer, addButtonAnimatedStyle]}>
        <TouchableOpacity
          style={styles.addButton}
          onPress={handleAddPress}
          activeOpacity={0.8}
        >
          <LinearGradient
            colors={[theme.colors.primary[500], theme.colors.primary[600]]}
            style={styles.addButtonGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Ionicons
              name="add"
              size={24}
              color={theme.colors.neutral.white}
            />
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  addButton: {
    borderRadius: theme.radius.full,
    ...theme.shadows.fashion.floating,
  },
  addButtonContainer: {
    bottom: theme.spacing['2xl'],
    position: 'absolute',
    right: theme.spacing.lg,
  },
  addButtonGradient: {
    alignItems: 'center',
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    width: 56,
  },
  cardContent: {
    padding: theme.spacing.sm,
  },
  container: {
    backgroundColor: theme.colors.neutral.white,
    flex: 1,
  },
  controlButton: {
    alignItems: 'center',
    backgroundColor: theme.colors.neutral[100],
    borderRadius: theme.radius.lg,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  controlButtonActive: {
    backgroundColor: theme.colors.primary[100],
  },
  controlsContainer: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  emptyContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing['4xl'],
  },
  emptySubtitle: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.base,
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
    textAlign: 'center',
  },
  emptyTitle: {
    color: theme.colors.neutral[900],
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.semibold,
    marginBottom: theme.spacing.sm,
    marginTop: theme.spacing.lg,
    textAlign: 'center',
  },
  favoriteButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 16,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  filterChip: {
    backgroundColor: theme.colors.neutral[100],
    borderRadius: theme.radius.full,
    marginRight: theme.spacing.sm,
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
  },
  filterChipSelected: {
    backgroundColor: theme.colors.primary[500],
  },
  filterChipText: {
    color: theme.colors.neutral[700],
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.medium,
  },
  filterChipTextSelected: {
    color: theme.colors.neutral.white,
  },
  filterLabel: {
    alignSelf: 'center',
    color: theme.colors.neutral[700],
    fontSize: theme.typography.fontSizes.sm,
    fontWeight: theme.typography.fontWeights.semibold,
    marginRight: theme.spacing.base,
  },
  filterScroll: {
    flexDirection: 'row',
  },
  filtersContainer: {
    gap: theme.spacing.sm,
    overflow: 'hidden',
    paddingHorizontal: theme.spacing.lg,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.base,
    justifyContent: 'space-between',
    padding: theme.spacing.lg,
  },
  headerContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: theme.spacing.base,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
  },
  imageContainer: {
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
    position: 'relative',
  },
  imageOverlay: {
    alignItems: 'flex-end',
    bottom: 0,
    justifyContent: 'flex-start',
    left: 0,
    padding: theme.spacing.sm,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  itemBrand: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.sm,
    marginBottom: theme.spacing.sm,
  },
  itemCategory: {
    color: theme.colors.neutral[900],
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
    marginBottom: theme.spacing.xs,
  },
  itemImage: {
    height: '100%',
    width: '100%',
  },
  listContainer: {
    flexDirection: 'column',
    flexWrap: 'nowrap',
  },
  loadingContainer: {
    backgroundColor: theme.colors.neutral.white,
    flex: 1,
  },
  moreTagsText: {
    color: theme.colors.neutral[500],
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.medium,
  },
  scrollContainer: {
    flex: 1,
  },
  searchContainer: {
    alignItems: 'center',
    backgroundColor: theme.colors.neutral[100],
    borderRadius: theme.radius.xl,
    flex: 1,
    flexDirection: 'row',
    height: 44,
    paddingHorizontal: theme.spacing.base,
  },
  searchIcon: {
    marginRight: theme.spacing.sm,
  },
  searchInput: {
    color: theme.colors.neutral[900],
    flex: 1,
    fontSize: theme.typography.fontSizes.base,
  },
  tag: {
    backgroundColor: theme.colors.primary[100],
    borderRadius: theme.radius.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },
  tagText: {
    color: theme.colors.primary[700],
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.medium,
  },
  tagsContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.xs,
  },
  wardrobeCard: {
    backgroundColor: theme.colors.neutral.white,
    borderRadius: theme.radius.lg,
    overflow: 'hidden',
    ...theme.shadows.fashion.card,
    marginBottom: theme.spacing.base,
  },
});

export default WardrobeGrid;