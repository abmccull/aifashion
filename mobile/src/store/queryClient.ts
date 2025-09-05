import { QueryClient, DefaultOptions } from '@tanstack/react-query';
import { MMKV } from 'react-native-mmkv';
import NetInfo from '@react-native-community/netinfo';
import { useAppStore } from './index';

// MMKV instance for query cache persistence
const queryStorage = new MMKV({
  id: 'react-query-cache',
  encryptionKey: 'query-cache-key'
});

// Enhanced error handler for queries
const handleQueryError = (error: any, query: any) => {
  console.error('Query Error:', {
    queryKey: query.queryKey,
    error: error.message,
    timestamp: new Date().toISOString()
  });
  
  // Add error to global state
  useAppStore.getState().addError({
    message: `Query failed: ${error.message}`,
    severity: 'medium'
  });
};

// Default query options with advanced configurations
const queryConfig: DefaultOptions = {
  queries: {
    // Cache time: 5 minutes for most queries
    gcTime: 1000 * 60 * 5,
    // Stale time: 1 minute (data considered fresh for 1 minute)
    staleTime: 1000 * 60 * 1,
    // Retry failed requests 3 times with exponential backoff
    retry: (failureCount, error: any) => {
      // Don't retry on 4xx errors (client errors)
      if (error?.status >= 400 && error?.status < 500) return false;
      // Max 3 retries
      return failureCount < 3;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    // Network mode - show cached data while offline
    networkMode: 'offlineFirst',
    // Error handling
    throwOnError: false,
    // Refetch on window focus in development only
    refetchOnWindowFocus: __DEV__,
    // Refetch on reconnect
    refetchOnReconnect: true,
    // Refetch on mount only if data is stale
    refetchOnMount: 'stale'
  },
  mutations: {
    // Retry mutations twice
    retry: 2,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000),
    // Network mode for mutations
    networkMode: 'online',
    // Error handling
    throwOnError: false
  }
};

// Create the query client with advanced configuration
export const queryClient = new QueryClient({
  defaultOptions: queryConfig,
  logger: {
    log: (message) => {
      if (__DEV__) console.log('React Query:', message);
    },
    warn: (message) => {
      console.warn('React Query Warning:', message);
    },
    error: (error) => {
      console.error('React Query Error:', error);
      handleQueryError(error, { queryKey: 'unknown' });
    }
  }
});

// Network-aware query configuration
let isOnline = true;

NetInfo.addEventListener(state => {
  const wasOnline = isOnline;
  isOnline = state.isConnected ?? false;
  
  // Update app store
  useAppStore.getState().setOfflineMode(!isOnline);
  
  // Resume queries when coming back online
  if (!wasOnline && isOnline) {
    queryClient.resumePausedMutations();
    queryClient.invalidateQueries();
  }
  
  // Pause queries when going offline
  if (wasOnline && !isOnline) {
    queryClient.pauseQueries();
  }
});

// Query key factory for consistent key generation
export const queryKeys = {
  // User queries
  user: {
    profile: (userId: string) => ['user', 'profile', userId],
    settings: (userId: string) => ['user', 'settings', userId],
    subscription: (userId: string) => ['user', 'subscription', userId]
  },
  
  // Wardrobe queries
  wardrobe: {
    items: (userId: string, filters?: any) => ['wardrobe', 'items', userId, filters],
    item: (itemId: string) => ['wardrobe', 'item', itemId],
    categories: () => ['wardrobe', 'categories']
  },
  
  // Try-on queries
  tryOn: {
    results: (userId: string) => ['tryOn', 'results', userId],
    result: (resultId: string) => ['tryOn', 'result', resultId],
    history: (userId: string) => ['tryOn', 'history', userId]
  },
  
  // Base looks queries
  baseLooks: {
    list: (category?: string) => ['baseLooks', 'list', category],
    item: (lookId: string) => ['baseLooks', 'item', lookId],
    trending: () => ['baseLooks', 'trending']
  },
  
  // AI/ML queries
  ai: {
    recommendations: (userId: string) => ['ai', 'recommendations', userId],
    styleAnalysis: (imageId: string) => ['ai', 'styleAnalysis', imageId]
  }
};

// Cache management utilities
export const cacheUtils = {
  // Clear all cache
  clearAll: () => {
    queryClient.clear();
    queryStorage.clearAll();
  },
  
  // Clear user-specific cache (on logout)
  clearUserData: (userId: string) => {
    queryClient.removeQueries({ 
      predicate: query => {
        const queryKey = query.queryKey;
        return queryKey.includes(userId);
      }
    });
  },
  
  // Get cache size
  getCacheSize: () => {
    const queries = queryClient.getQueryCache().getAll();
    return queries.length;
  },
  
  // Prefetch critical data
  prefetchEssentials: async (userId: string) => {
    const promises = [
      queryClient.prefetchQuery({
        queryKey: queryKeys.user.profile(userId),
        staleTime: 1000 * 60 * 5 // 5 minutes
      }),
      queryClient.prefetchQuery({
        queryKey: queryKeys.wardrobe.items(userId),
        staleTime: 1000 * 60 * 2 // 2 minutes
      }),
      queryClient.prefetchQuery({
        queryKey: queryKeys.baseLooks.trending(),
        staleTime: 1000 * 60 * 10 // 10 minutes
      })
    ];
    
    await Promise.allSettled(promises);
  },
  
  // Invalidate stale data
  invalidateUserData: (userId: string) => {
    queryClient.invalidateQueries({
      predicate: query => {
        const queryKey = query.queryKey;
        return queryKey.includes(userId);
      }
    });
  }
};

// Performance monitoring for queries
export const queryPerformance = {
  // Track slow queries
  trackSlowQueries: () => {
    queryClient.getQueryCache().subscribe(event => {
      if (event.type === 'updated') {
        const { query } = event;
        const queryTime = Date.now() - (query.state.dataUpdatedAt || 0);
        
        if (queryTime > 5000) { // Queries taking more than 5 seconds
          console.warn('Slow query detected:', {
            queryKey: query.queryKey,
            duration: queryTime,
            timestamp: new Date().toISOString()
          });
        }
      }
    });
  },
  
  // Get query statistics
  getStats: () => {
    const cache = queryClient.getQueryCache();
    const queries = cache.getAll();
    
    return {
      totalQueries: queries.length,
      activeQueries: queries.filter(q => q.getObserversCount() > 0).length,
      staleQueries: queries.filter(q => q.isStale()).length,
      errorQueries: queries.filter(q => q.state.error).length
    };
  }
};

// Initialize performance monitoring in development
if (__DEV__) {
  queryPerformance.trackSlowQueries();
}

export { queryClient as default };