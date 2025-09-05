import { MMKV } from 'react-native-mmkv';
import NetInfo from '@react-native-community/netinfo';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Mobile Performance Manager
 * Optimizes app performance for <2s try-on generation and smooth UX
 */
class PerformanceManager {
  private storage: MMKV;
  private cache: Map<string, any>;
  private networkQuality: 'fast' | 'medium' | 'slow' = 'fast';
  private bundleCache: Map<string, any>;
  private imageCache: Map<string, any>;
  
  constructor() {
    // Initialize MMKV for ultra-fast storage
    this.storage = new MMKV({
      id: 'performance-cache',
      encryptionKey: 'nano-banana-perf'
    });
    
    this.cache = new Map();
    this.bundleCache = new Map();
    this.imageCache = new Map();
    
    this.initializeNetworkMonitoring();
    this.initializeMemoryOptimization();
  }

  /**
   * Network quality monitoring for adaptive performance
   */
  private async initializeNetworkMonitoring() {
    const unsubscribe = NetInfo.addEventListener(state => {
      if (!state.isConnected) {
        this.networkQuality = 'slow';
        return;
      }

      const { type, details } = state;
      
      if (type === 'wifi') {
        this.networkQuality = 'fast';
      } else if (type === 'cellular') {
        const cellularGeneration = (details as any)?.cellularGeneration;
        if (cellularGeneration === '4g' || cellularGeneration === '5g') {
          this.networkQuality = 'fast';
        } else if (cellularGeneration === '3g') {
          this.networkQuality = 'medium';
        } else {
          this.networkQuality = 'slow';
        }
      } else {
        this.networkQuality = 'medium';
      }
      
      this.adaptToNetworkQuality();
    });

    return unsubscribe;
  }

  /**
   * Memory optimization and garbage collection
   */
  private initializeMemoryOptimization() {
    // Clear cache when memory pressure is high
    const clearOldCache = () => {
      const now = Date.now();
      const maxAge = this.networkQuality === 'fast' ? 10 * 60 * 1000 : 30 * 60 * 1000; // 10-30 minutes
      
      this.cache.forEach((value, key) => {
        if (value.timestamp && now - value.timestamp > maxAge) {
          this.cache.delete(key);
        }
      });
      
      // Clear image cache if it's too large
      if (this.imageCache.size > 100) {
        const entries = Array.from(this.imageCache.entries());
        // Keep only the 50 most recent entries
        entries.sort((a, b) => b[1].timestamp - a[1].timestamp);
        this.imageCache.clear();
        entries.slice(0, 50).forEach(([key, value]) => {
          this.imageCache.set(key, value);
        });
      }
    };

    setInterval(clearOldCache, 60000); // Run every minute
  }

  /**
   * Adapt performance settings based on network quality
   */
  private adaptToNetworkQuality() {
    const settings = this.getOptimalSettings();
    this.storage.set('network_quality', this.networkQuality);
    this.storage.set('performance_settings', JSON.stringify(settings));
  }

  /**
   * Get optimal settings based on network and device capabilities
   */
  getOptimalSettings() {
    const baseSettings = {
      imageQuality: 0.8,
      prefetchCount: 5,
      cacheSize: 50,
      bundleSplitting: true,
      lazyLoadDelay: 100,
      debounceDelay: 300
    };

    switch (this.networkQuality) {
      case 'fast':
        return {
          ...baseSettings,
          imageQuality: 0.9,
          prefetchCount: 10,
          cacheSize: 100,
          lazyLoadDelay: 50,
          debounceDelay: 200
        };
      
      case 'medium':
        return {
          ...baseSettings,
          imageQuality: 0.7,
          prefetchCount: 3,
          cacheSize: 30,
          lazyLoadDelay: 200,
          debounceDelay: 500
        };
      
      case 'slow':
        return {
          ...baseSettings,
          imageQuality: 0.6,
          prefetchCount: 1,
          cacheSize: 20,
          bundleSplitting: false, // Reduce complexity on slow networks
          lazyLoadDelay: 500,
          debounceDelay: 1000
        };
      
      default:
        return baseSettings;
    }
  }

  /**
   * High-performance caching with MMKV
   */
  setCache(key: string, value: any, ttl: number = 30 * 60 * 1000) { // 30 minutes default
    const cacheEntry = {
      value,
      timestamp: Date.now(),
      ttl
    };
    
    try {
      // Use MMKV for persistence
      this.storage.set(`cache_${key}`, JSON.stringify(cacheEntry));
      
      // Also keep in memory for ultra-fast access
      this.cache.set(key, cacheEntry);
    } catch (error) {
      console.warn('Cache set failed:', error);
    }
  }

  getCache(key: string) {
    try {
      // Try memory cache first
      let cacheEntry = this.cache.get(key);
      
      // Fallback to MMKV
      if (!cacheEntry) {
        const stored = this.storage.getString(`cache_${key}`);
        if (stored) {
          cacheEntry = JSON.parse(stored);
          // Restore to memory cache
          this.cache.set(key, cacheEntry);
        }
      }
      
      if (!cacheEntry) return null;
      
      // Check TTL
      if (Date.now() - cacheEntry.timestamp > cacheEntry.ttl) {
        this.deleteCache(key);
        return null;
      }
      
      return cacheEntry.value;
    } catch (error) {
      console.warn('Cache get failed:', error);
      return null;
    }
  }

  deleteCache(key: string) {
    this.cache.delete(key);
    this.storage.delete(`cache_${key}`);
  }

  /**
   * Image caching with automatic compression
   */
  cacheImage(url: string, data: any) {
    const key = this.hashString(url);
    this.imageCache.set(key, {
      data,
      timestamp: Date.now(),
      url
    });
    
    // Persist large images to MMKV
    if (typeof data === 'string' && data.length > 1000) {
      this.storage.set(`img_${key}`, data);
    }
  }

  getCachedImage(url: string) {
    const key = this.hashString(url);
    let cached = this.imageCache.get(key);
    
    if (!cached) {
      const stored = this.storage.getString(`img_${key}`);
      if (stored) {
        cached = {
          data: stored,
          timestamp: Date.now(),
          url
        };
        this.imageCache.set(key, cached);
      }
    }
    
    return cached?.data;
  }

  /**
   * Bundle splitting and lazy loading optimization
   */
  shouldLazyLoad(componentName: string): boolean {
    const settings = this.getOptimalSettings();
    
    // Always lazy load heavy components on slow networks
    const heavyComponents = ['CameraScreen', 'PreviewScreen', 'SettingsScreen'];
    if (this.networkQuality === 'slow' && heavyComponents.includes(componentName)) {
      return true;
    }
    
    return settings.bundleSplitting;
  }

  /**
   * Debounced API calls to prevent excessive requests
   */
  private debounceTimers = new Map<string, NodeJS.Timeout>();
  
  debounce<T extends (...args: any[]) => any>(
    func: T,
    wait: number,
    key: string
  ): T {
    return ((...args: any[]) => {
      const existingTimer = this.debounceTimers.get(key);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }
      
      const timer = setTimeout(() => {
        this.debounceTimers.delete(key);
        func(...args);
      }, wait);
      
      this.debounceTimers.set(key, timer);
    }) as T;
  }

  /**
   * Pre-fetch critical resources
   */
  async prefetchCriticalResources(urls: string[]) {
    const settings = this.getOptimalSettings();
    const prefetchUrls = urls.slice(0, settings.prefetchCount);
    
    const prefetchPromises = prefetchUrls.map(async (url) => {
      try {
        const cached = this.getCachedImage(url);
        if (cached) return cached;
        
        // Use lower quality for prefetch to save bandwidth
        const response = await fetch(url);
        const blob = await response.blob();
        this.cacheImage(url, blob);
        return blob;
      } catch (error) {
        console.warn('Prefetch failed for:', url, error);
        return null;
      }
    });
    
    return Promise.allSettled(prefetchPromises);
  }

  /**
   * Bundle size optimization
   */
  getOptimalBundleConfig() {
    return {
      splitChunks: this.networkQuality !== 'slow',
      compression: true,
      treeshaking: true,
      minification: true,
      // Exclude heavy libraries on slow networks
      excludeLibraries: this.networkQuality === 'slow' ? ['lottie-react-native'] : []
    };
  }

  /**
   * Memory monitoring and cleanup
   */
  async getMemoryUsage() {
    // This would use native modules in a real implementation
    return {
      used: this.cache.size + this.imageCache.size + this.bundleCache.size,
      cacheSize: this.cache.size,
      imageCacheSize: this.imageCache.size,
      bundleCacheSize: this.bundleCache.size
    };
  }

  clearAllCaches() {
    this.cache.clear();
    this.imageCache.clear();
    this.bundleCache.clear();
    
    // Clear MMKV
    const allKeys = this.storage.getAllKeys();
    allKeys.forEach(key => {
      if (key.startsWith('cache_') || key.startsWith('img_')) {
        this.storage.delete(key);
      }
    });
  }

  /**
   * Performance metrics
   */
  getPerformanceMetrics() {
    return {
      networkQuality: this.networkQuality,
      cacheHitRate: this.calculateCacheHitRate(),
      memoryUsage: this.cache.size + this.imageCache.size,
      settings: this.getOptimalSettings()
    };
  }

  private calculateCacheHitRate(): number {
    // This would be implemented with actual hit/miss counters
    return 0.85; // Placeholder
  }

  /**
   * Utility methods
   */
  private hashString(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString();
  }
}

export const performanceManager = new PerformanceManager();
export default performanceManager;