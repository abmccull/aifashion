# ADR-0004: Mobile App Architecture Pattern

**Status:** Accepted  
**Date:** 2024-01-22  
**Decision Makers:** Mobile Team Lead, Technical Lead, Senior Mobile Engineers  
**Consulted:** Full development team, UX/UI team  
**Informed:** Product team, QA team  

## Context and Problem Statement

We need to establish the architectural patterns and state management approach for our React Native mobile application. The app requires:

- **Complex state management**: User data, photos, wardrobe items, try-on results
- **Real-time updates**: Live try-on processing status and notifications
- **Offline capabilities**: Basic functionality when network is unavailable
- **Performance**: Smooth UI interactions and fast image loading
- **Scalability**: Clean architecture that supports feature growth
- **Maintainability**: Easy to debug, test, and extend

The architectural decisions will impact development velocity, app performance, debugging complexity, and long-term maintainability.

## Decision Drivers

- **Developer Experience**: Easy to understand and work with
- **Performance**: Minimal re-renders and smooth UI interactions  
- **TypeScript Support**: Strong typing throughout the application
- **Testing**: Easy to unit test and mock dependencies
- **Real-time Data**: Efficient handling of live updates from backend
- **Offline Support**: Graceful degradation without network
- **State Persistence**: Maintain state across app restarts
- **Team Expertise**: Align with team's current knowledge
- **Bundle Size**: Minimize impact on app download size

## Considered Options

### State Management
1. **Zustand**: Lightweight state management with TypeScript support
2. **Redux Toolkit**: Modern Redux with reduced boilerplate
3. **Jotai**: Atomic state management approach
4. **Context API + useReducer**: React built-in state management
5. **React Query + Local State**: Server state + local state separation

### Navigation
1. **React Navigation 6**: De facto standard for React Native
2. **React Native Navigation**: Native navigation performance
3. **Expo Router**: File-based routing system

### Data Fetching
1. **TanStack Query (React Query)**: Comprehensive data fetching solution
2. **SWR**: Stale-while-revalidate data fetching
3. **Apollo Client**: GraphQL client with caching
4. **Custom fetch with Axios**: Manual data fetching management

## Decision Outcome

**Chosen architecture:**
- **State Management**: Zustand for global state
- **Data Fetching**: TanStack Query (React Query) for server state
- **Navigation**: React Navigation 6
- **Styling**: React Native StyleSheet with theme system
- **Form Management**: React Hook Form
- **Local Storage**: React Native MMKV

### Positive Consequences

- **Simplified State**: Zustand reduces boilerplate and complexity
- **Automatic Caching**: React Query handles server state caching and synchronization
- **Performance**: Minimal re-renders and efficient updates
- **TypeScript First**: Excellent TypeScript support throughout
- **Developer Experience**: Great debugging tools and dev experience
- **Small Bundle**: Lightweight libraries don't bloat app size
- **Real-time Support**: Easy integration with WebSocket updates
- **Offline Support**: Built-in caching provides offline functionality

### Negative Consequences

- **Learning Curve**: Team needs to learn Zustand and React Query patterns
- **Multiple State Layers**: Need to understand separation of server vs client state
- **Library Dependencies**: Reliance on external libraries for core functionality

## Pros and Cons of the Options

### Zustand vs Redux Toolkit

**Zustand Good:**
- Minimal boilerplate and setup
- Excellent TypeScript inference
- Small bundle size (2KB vs 20KB+)
- Can use outside React components
- Easy to test and mock
- Supports middleware for persistence and dev tools

**Redux Toolkit Good:**
- More mature ecosystem and community
- Excellent dev tools and time travel debugging
- Well-established patterns and best practices
- Better for very large, complex applications
- Strong typing with RTK Query

**Why Zustand:** Our app's state complexity doesn't justify Redux's overhead. Zustand provides cleaner code and faster development while maintaining all the benefits we need.

### TanStack Query vs SWR

**TanStack Query Good:**
- More comprehensive feature set (mutations, optimistic updates)
- Better TypeScript support
- Excellent dev tools
- Built-in loading and error states
- Powerful caching and background updates
- Offline support out of the box

**SWR Good:**
- Simpler API and smaller learning curve
- Smaller bundle size
- Good performance for basic use cases
- Built by Vercel team with good support

**Why TanStack Query:** Our app needs advanced features like optimistic updates for try-on results, complex caching strategies, and robust offline support.

## Architecture Implementation

### Folder Structure

```
src/
├── components/           # Reusable UI components
│   ├── common/          # Generic components
│   ├── forms/           # Form-specific components
│   └── screens/         # Screen-specific components
├── screens/             # Screen components
├── navigation/          # Navigation configuration
├── stores/              # Zustand stores
├── services/            # API services and React Query hooks
├── hooks/               # Custom React hooks
├── utils/               # Utility functions
├── types/               # TypeScript type definitions
├── theme/               # Styling and theme
└── constants/           # App constants
```

### State Management Architecture

```typescript
// stores/authStore.ts - Authentication state
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  subscriptionStatus: 'free' | 'active' | 'cancelled';
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  
  // Actions
  setUser: (user: User) => void;
  setToken: (token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      
      setUser: (user) => set({ user, isAuthenticated: true }),
      setToken: (token) => set({ token }),
      logout: () => set({ user: null, token: null, isAuthenticated: false }),
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);

// stores/uiStore.ts - UI state
interface UIState {
  theme: 'light' | 'dark';
  isLoading: boolean;
  activeTab: string;
  
  // Actions  
  setTheme: (theme: 'light' | 'dark') => void;
  setLoading: (loading: boolean) => void;
  setActiveTab: (tab: string) => void;
}

export const useUIStore = create<UIState>()((set) => ({
  theme: 'light',
  isLoading: false,
  activeTab: 'home',
  
  setTheme: (theme) => set({ theme }),
  setLoading: (isLoading) => set({ isLoading }),
  setActiveTab: (activeTab) => set({ activeTab }),
}));
```

### Data Fetching with React Query

```typescript
// services/api.ts - API service layer
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';

export const useUserPhotos = () => {
  return useQuery({
    queryKey: ['userPhotos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('user_photos')
        .select('*')
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      return data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
};

export const useCreateTryOn = () => {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (tryOnData: CreateTryOnData) => {
      const response = await fetch('/api/try-on', {
        method: 'POST',
        body: createFormData(tryOnData),
      });
      
      if (!response.ok) throw new Error('Try-on creation failed');
      return response.json();
    },
    onSuccess: () => {
      // Invalidate and refetch try-on results
      queryClient.invalidateQueries({ queryKey: ['tryOnResults'] });
    },
    // Optimistic update for immediate UI feedback
    onMutate: async (newTryOn) => {
      await queryClient.cancelQueries({ queryKey: ['tryOnResults'] });
      
      const previousResults = queryClient.getQueryData(['tryOnResults']);
      
      queryClient.setQueryData(['tryOnResults'], (old: any) => [
        { ...newTryOn, status: 'processing', id: 'temp-' + Date.now() },
        ...old
      ]);
      
      return { previousResults };
    },
  });
};
```

### Real-time Updates

```typescript
// hooks/useRealTimeUpdates.ts
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../services/supabase';

export const useRealTimeUpdates = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    // Subscribe to try-on result updates
    const subscription = supabase
      .channel('tryOn-updates')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'renders',
        },
        (payload) => {
          // Update the specific try-on result
          queryClient.setQueryData(
            ['tryOnResult', payload.new.id],
            payload.new
          );
          
          // Update the list of results
          queryClient.invalidateQueries({ queryKey: ['tryOnResults'] });
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [queryClient]);
};
```

### Component Architecture

```typescript
// screens/TryOnScreen.tsx
import React from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useCreateTryOn, useUserPhotos, useWardrobeItems } from '../services/api';
import { useRealTimeUpdates } from '../hooks/useRealTimeUpdates';
import { PhotoSelector } from '../components/PhotoSelector';
import { WardrobeItemSelector } from '../components/WardrobeItemSelector';
import { TryOnButton } from '../components/TryOnButton';

export const TryOnScreen: React.FC = () => {
  useRealTimeUpdates(); // Enable real-time updates for this screen
  
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  
  const { data: photos, isLoading: photosLoading } = useUserPhotos();
  const { data: items, isLoading: itemsLoading } = useWardrobeItems();
  const createTryOn = useCreateTryOn();

  const handleCreateTryOn = async () => {
    if (!selectedPhoto || !selectedItem) {
      Alert.alert('Error', 'Please select a photo and wardrobe item');
      return;
    }

    try {
      await createTryOn.mutateAsync({
        userPhotoId: selectedPhoto,
        wardrobeItemId: selectedItem,
        options: { style: 'natural', lighting: 'auto' }
      });
      
      Alert.alert('Success', 'Try-on started! You will be notified when ready.');
    } catch (error) {
      Alert.alert('Error', 'Failed to create try-on. Please try again.');
    }
  };

  if (photosLoading || itemsLoading) {
    return <LoadingSpinner />;
  }

  return (
    <View style={styles.container}>
      <PhotoSelector
        photos={photos}
        selectedPhoto={selectedPhoto}
        onSelectPhoto={setSelectedPhoto}
      />
      
      <WardrobeItemSelector
        items={items}
        selectedItem={selectedItem}
        onSelectItem={setSelectedItem}
      />
      
      <TryOnButton
        onPress={handleCreateTryOn}
        loading={createTryOn.isPending}
        disabled={!selectedPhoto || !selectedItem}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#fff',
  },
});
```

### Testing Strategy

```typescript
// __tests__/stores/authStore.test.ts
import { renderHook, act } from '@testing-library/react-hooks';
import { useAuthStore } from '../../src/stores/authStore';

describe('AuthStore', () => {
  it('should initialize with no user', () => {
    const { result } = renderHook(() => useAuthStore());
    
    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('should set user and authenticate', () => {
    const { result } = renderHook(() => useAuthStore());
    const mockUser = { id: '1', email: 'test@test.com', firstName: 'Test', lastName: 'User' };

    act(() => {
      result.current.setUser(mockUser);
    });

    expect(result.current.user).toEqual(mockUser);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('should logout and clear user', () => {
    const { result } = renderHook(() => useAuthStore());
    
    // First authenticate
    act(() => {
      result.current.setUser({ id: '1', email: 'test@test.com', firstName: 'Test', lastName: 'User' });
    });

    // Then logout
    act(() => {
      result.current.logout();
    });

    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });
});
```

## Performance Considerations

### Optimization Strategies

1. **Selective Re-renders**: Use Zustand's selective subscriptions
2. **Query Optimization**: Implement proper staleTime and cacheTime
3. **Image Optimization**: Use React Native Fast Image with caching
4. **List Performance**: Use FlashList for large lists
5. **Bundle Splitting**: Code split large screens and features

### Memory Management

```typescript
// Cleanup subscriptions and queries when screen unmounts
useEffect(() => {
  return () => {
    // Cancel any pending queries
    queryClient.cancelQueries({ queryKey: ['tryOnResults'] });
  };
}, []);
```

## Migration Path

If we need to change architecture later:

1. **Gradual Migration**: Replace stores/hooks one at a time
2. **Abstraction Layer**: Create service layer to abstract state management
3. **Feature Flags**: Use feature flags to test new architecture
4. **Data Migration**: Ensure smooth data transition between systems

## Links

- [ADR-0001: Technology Stack Selection](./ADR-0001-technology-stack-selection.md) - React Native selection rationale
- [ADR-0005: Authentication Strategy](./ADR-0005-authentication-strategy.md) - Auth integration with mobile app
- [ADR-0007: Caching Strategy](./ADR-0007-caching-strategy.md) - Client-side caching approach