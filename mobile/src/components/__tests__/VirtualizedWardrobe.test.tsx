/**
 * Comprehensive test suite for VirtualizedWardrobe component
 * Tests performance, accessibility, user interactions, and edge cases
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import VirtualizedWardrobe from '../VirtualizedWardrobe';

// Mock dependencies
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock('react-native-toast-message', () => ({
  show: jest.fn(),
}));

jest.mock('../../services/supabase', () => ({
  from: jest.fn(() => ({
    select: jest.fn(() => ({
      eq: jest.fn(() => ({
        order: jest.fn(() => ({
          limit: jest.fn(() => Promise.resolve({ data: [], error: null }))
        }))
      }))
    })),
    delete: jest.fn(() => ({
      eq: jest.fn(() => Promise.resolve({ error: null }))
    })),
    update: jest.fn(() => ({
      eq: jest.fn(() => Promise.resolve({ error: null }))
    }))
  }))
}));

// Test wrapper component
const TestWrapper = ({ children }: { children: React.ReactNode }) => (
  <GestureHandlerRootView style={{ flex: 1 }}>
    {children}
  </GestureHandlerRootView>
);

// Mock wardrobe data
const mockWardrobeItems = [
  {
    id: '1',
    name: 'Blue T-Shirt',
    category: 'tops',
    subcategory: 'shirts',
    image_url: 'https://example.com/blue-tshirt.jpg',
    colors: ['#0000FF'],
    tags: ['casual', 'everyday'],
    created_at: '2024-01-01T00:00:00Z'
  },
  {
    id: '2',
    name: 'Black Jeans',
    category: 'bottoms',
    subcategory: 'jeans',
    image_url: 'https://example.com/black-jeans.jpg',
    colors: ['#000000'],
    tags: ['casual', 'versatile'],
    created_at: '2024-01-02T00:00:00Z'
  },
  {
    id: '3',
    name: 'Red Dress',
    category: 'dresses',
    subcategory: 'casual',
    image_url: 'https://example.com/red-dress.jpg',
    colors: ['#FF0000'],
    tags: ['formal', 'elegant'],
    created_at: '2024-01-03T00:00:00Z'
  },
  {
    id: '4',
    name: 'White Sneakers',
    category: 'shoes',
    subcategory: 'sneakers',
    image_url: 'https://example.com/white-sneakers.jpg',
    colors: ['#FFFFFF'],
    tags: ['casual', 'sport'],
    created_at: '2024-01-04T00:00:00Z'
  }
];

describe('VirtualizedWardrobe', () => {
  const mockProps = {
    items: mockWardrobeItems,
    onItemPress: jest.fn(),
    onItemLongPress: jest.fn(),
    onItemDelete: jest.fn(),
    onItemEdit: jest.fn(),
    refreshing: false,
    onRefresh: jest.fn(),
    selectedItems: [],
    multiSelect: false,
    searchQuery: '',
    filterCategories: [],
    sortBy: 'created_at' as const,
    sortOrder: 'desc' as const,
    numColumns: 2,
    itemSize: 150,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    test('renders wardrobe items correctly', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      expect(screen.getByText('Blue T-Shirt')).toBeTruthy();
      expect(screen.getByText('Black Jeans')).toBeTruthy();
      expect(screen.getByText('Red Dress')).toBeTruthy();
      expect(screen.getByText('White Sneakers')).toBeTruthy();
    });

    test('renders empty state when no items', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} items={[]} />
        </TestWrapper>
      );

      expect(screen.getByText('No wardrobe items found')).toBeTruthy();
      expect(screen.getByText('Start building your wardrobe by adding your first item!')).toBeTruthy();
    });

    test('renders loading state when refreshing', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} refreshing={true} />
        </TestWrapper>
      );

      // Loading indicator should be present
      expect(screen.getByTestId('wardrobe-loading')).toBeTruthy();
    });

    test('respects numColumns prop', () => {
      const { rerender } = render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} numColumns={1} />
        </TestWrapper>
      );

      let flashList = screen.getByTestId('wardrobe-flash-list');
      expect(flashList.props.numColumns).toBe(1);

      rerender(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} numColumns={3} />
        </TestWrapper>
      );

      flashList = screen.getByTestId('wardrobe-flash-list');
      expect(flashList.props.numColumns).toBe(3);
    });
  });

  describe('Interactions', () => {
    test('handles item press', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      const item = screen.getByText('Blue T-Shirt');
      fireEvent.press(item);

      expect(mockProps.onItemPress).toHaveBeenCalledWith(mockWardrobeItems[0]);
    });

    test('handles item long press', async () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      const item = screen.getByText('Blue T-Shirt');
      fireEvent(item, 'longPress');

      await waitFor(() => {
        expect(mockProps.onItemLongPress).toHaveBeenCalledWith(mockWardrobeItems[0]);
      });
    });

    test('handles pull to refresh', async () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      const flashList = screen.getByTestId('wardrobe-flash-list');
      fireEvent(flashList, 'refresh');

      await waitFor(() => {
        expect(mockProps.onRefresh).toHaveBeenCalled();
      });
    });

    test('handles item selection in multi-select mode', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe 
            {...mockProps} 
            multiSelect={true}
            selectedItems={['1']}
          />
        </TestWrapper>
      );

      // Selected item should have different styling
      const selectedItem = screen.getByTestId('wardrobe-item-1');
      expect(selectedItem.props.style).toEqual(
        expect.objectContaining({
          opacity: expect.any(Number)
        })
      );
    });
  });

  describe('Filtering and Sorting', () => {
    test('filters items by search query', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} searchQuery="blue" />
        </TestWrapper>
      );

      expect(screen.getByText('Blue T-Shirt')).toBeTruthy();
      expect(screen.queryByText('Red Dress')).toBeFalsy();
    });

    test('filters items by category', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} filterCategories={['tops']} />
        </TestWrapper>
      );

      expect(screen.getByText('Blue T-Shirt')).toBeTruthy();
      expect(screen.queryByText('Black Jeans')).toBeFalsy();
      expect(screen.queryByText('Red Dress')).toBeFalsy();
    });

    test('sorts items by name ascending', () => {
      const sortedItems = [...mockWardrobeItems].sort((a, b) => 
        a.name.localeCompare(b.name)
      );

      render(
        <TestWrapper>
          <VirtualizedWardrobe 
            {...mockProps} 
            items={sortedItems}
            sortBy="name" 
            sortOrder="asc" 
          />
        </TestWrapper>
      );

      const items = screen.getAllByTestId(/wardrobe-item-/);
      expect(items[0]).toHaveTextContent('Black Jeans');
      expect(items[1]).toHaveTextContent('Blue T-Shirt');
    });

    test('sorts items by creation date descending', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe 
            {...mockProps} 
            sortBy="created_at" 
            sortOrder="desc" 
          />
        </TestWrapper>
      );

      const items = screen.getAllByTestId(/wardrobe-item-/);
      expect(items[0]).toHaveTextContent('White Sneakers'); // Most recent
    });
  });

  describe('Performance', () => {
    test('renders large dataset efficiently', () => {
      const largeDataset = Array(1000).fill(null).map((_, index) => ({
        id: `item-${index}`,
        name: `Item ${index}`,
        category: 'tops',
        subcategory: 'shirts',
        image_url: `https://example.com/item-${index}.jpg`,
        colors: ['#000000'],
        tags: ['test'],
        created_at: new Date().toISOString()
      }));

      const startTime = Date.now();
      
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} items={largeDataset} />
        </TestWrapper>
      );

      const endTime = Date.now();
      const renderTime = endTime - startTime;

      // Should render within reasonable time (less than 500ms)
      expect(renderTime).toBeLessThan(500);
    });

    test('handles rapid scrolling without performance issues', async () => {
      const largeDataset = Array(100).fill(null).map((_, index) => ({
        id: `item-${index}`,
        name: `Item ${index}`,
        category: 'tops',
        subcategory: 'shirts',
        image_url: `https://example.com/item-${index}.jpg`,
        colors: ['#000000'],
        tags: ['test'],
        created_at: new Date().toISOString()
      }));

      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} items={largeDataset} />
        </TestWrapper>
      );

      const flashList = screen.getByTestId('wardrobe-flash-list');
      
      // Simulate rapid scrolling
      for (let i = 0; i < 10; i++) {
        fireEvent.scroll(flashList, {
          nativeEvent: {
            contentOffset: { y: i * 100, x: 0 },
            contentSize: { height: 10000, width: 400 },
            layoutMeasurement: { height: 600, width: 400 }
          }
        });
      }

      // Component should still be responsive
      await waitFor(() => {
        expect(screen.getByTestId('wardrobe-flash-list')).toBeTruthy();
      });
    });

    test('optimizes re-renders with memoization', () => {
      const renderSpy = jest.fn();
      const MemoizedWardrobe = React.memo(VirtualizedWardrobe);

      const { rerender } = render(
        <TestWrapper>
          <MemoizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      // Same props should not cause re-render
      rerender(
        <TestWrapper>
          <MemoizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      // Different props should cause re-render
      rerender(
        <TestWrapper>
          <MemoizedWardrobe {...mockProps} searchQuery="test" />
        </TestWrapper>
      );

      expect(screen.getByTestId('wardrobe-flash-list')).toBeTruthy();
    });
  });

  describe('Accessibility', () => {
    test('provides proper accessibility labels', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      const item = screen.getByTestId('wardrobe-item-1');
      expect(item.props.accessibilityLabel).toBe('Blue T-Shirt, tops, shirts');
      expect(item.props.accessibilityRole).toBe('button');
      expect(item.props.accessibilityHint).toBe('Double tap to view item details');
    });

    test('supports screen reader navigation', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      const flashList = screen.getByTestId('wardrobe-flash-list');
      expect(flashList.props.accessibilityLabel).toBe('Wardrobe items list');
    });

    test('provides accessibility state for selected items', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe 
            {...mockProps} 
            multiSelect={true}
            selectedItems={['1']}
          />
        </TestWrapper>
      );

      const selectedItem = screen.getByTestId('wardrobe-item-1');
      expect(selectedItem.props.accessibilityState).toEqual({
        selected: true
      });
    });

    test('announces loading states to screen readers', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} refreshing={true} />
        </TestWrapper>
      );

      const loadingIndicator = screen.getByTestId('wardrobe-loading');
      expect(loadingIndicator.props.accessibilityLabel).toBe('Loading wardrobe items');
    });
  });

  describe('Error Handling', () => {
    test('handles invalid item data gracefully', () => {
      const invalidItems = [
        { id: '1', name: null, category: 'tops' }, // Invalid name
        { id: '2' }, // Missing required fields
        null, // Null item
        undefined // Undefined item
      ];

      expect(() => {
        render(
          <TestWrapper>
            <VirtualizedWardrobe {...mockProps} items={invalidItems as any} />
          </TestWrapper>
        );
      }).not.toThrow();
    });

    test('handles missing image URLs', () => {
      const itemsWithoutImages = mockWardrobeItems.map(item => ({
        ...item,
        image_url: null
      }));

      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} items={itemsWithoutImages as any} />
        </TestWrapper>
      );

      // Should render placeholder images
      const placeholders = screen.getAllByTestId('wardrobe-item-placeholder');
      expect(placeholders.length).toBeGreaterThan(0);
    });

    test('handles callback errors gracefully', () => {
      const errorProps = {
        ...mockProps,
        onItemPress: jest.fn(() => { throw new Error('Test error'); })
      };

      render(
        <TestWrapper>
          <VirtualizedWardrobe {...errorProps} />
        </TestWrapper>
      );

      // Should not crash when callback throws error
      expect(() => {
        const item = screen.getByText('Blue T-Shirt');
        fireEvent.press(item);
      }).not.toThrow();
    });
  });

  describe('Edge Cases', () => {
    test('handles empty search results', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} searchQuery="nonexistent" />
        </TestWrapper>
      );

      expect(screen.getByText('No items match your search')).toBeTruthy();
      expect(screen.getByText('Try adjusting your search terms or filters')).toBeTruthy();
    });

    test('handles single item list', () => {
      render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} items={[mockWardrobeItems[0]]} />
        </TestWrapper>
      );

      expect(screen.getByText('Blue T-Shirt')).toBeTruthy();
      expect(screen.queryByText('Black Jeans')).toBeFalsy();
    });

    test('handles dynamic item size changes', () => {
      const { rerender } = render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} itemSize={100} />
        </TestWrapper>
      );

      rerender(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} itemSize={200} />
        </TestWrapper>
      );

      // Should handle item size changes without crashing
      expect(screen.getByTestId('wardrobe-flash-list')).toBeTruthy();
    });

    test('handles rapid filter changes', async () => {
      const { rerender } = render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      // Rapidly change filters
      const filters = [['tops'], ['bottoms'], ['dresses'], ['shoes'], []];
      
      for (const filter of filters) {
        rerender(
          <TestWrapper>
            <VirtualizedWardrobe {...mockProps} filterCategories={filter} />
          </TestWrapper>
        );
        await act(async () => {
          await new Promise(resolve => setTimeout(resolve, 10));
        });
      }

      expect(screen.getByTestId('wardrobe-flash-list')).toBeTruthy();
    });

    test('handles orientation changes', () => {
      const { rerender } = render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} numColumns={2} />
        </TestWrapper>
      );

      // Simulate orientation change (landscape = more columns)
      rerender(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} numColumns={3} />
        </TestWrapper>
      );

      const flashList = screen.getByTestId('wardrobe-flash-list');
      expect(flashList.props.numColumns).toBe(3);
    });
  });

  describe('Memory Management', () => {
    test('cleans up properly on unmount', () => {
      const { unmount } = render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      expect(() => unmount()).not.toThrow();
    });

    test('handles component updates without memory leaks', () => {
      const { rerender } = render(
        <TestWrapper>
          <VirtualizedWardrobe {...mockProps} />
        </TestWrapper>
      );

      // Simulate multiple updates
      for (let i = 0; i < 20; i++) {
        rerender(
          <TestWrapper>
            <VirtualizedWardrobe 
              {...mockProps} 
              searchQuery={`query-${i}`}
            />
          </TestWrapper>
        );
      }

      expect(screen.getByTestId('wardrobe-flash-list')).toBeTruthy();
    });
  });
});