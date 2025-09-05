import { lazy, ComponentType, LazyExoticComponent } from 'react';
import { MMKV } from 'react-native-mmkv';

// Storage for bundle analytics
const bundleStorage = new MMKV({
  id: 'bundle-analytics',
  encryptionKey: 'bundle-key'
});

// Chunk loading analytics
interface ChunkLoadEvent {
  chunkName: string;
  loadTime: number;
  timestamp: number;
  success: boolean;
  error?: string;
}

// Component usage tracking
interface ComponentUsage {
  name: string;
  loadCount: number;
  averageLoadTime: number;
  lastUsed: number;
  priority: 'high' | 'medium' | 'low';
}

class BundleOptimizer {
  private chunkLoadEvents: ChunkLoadEvent[] = [];
  private componentUsage: Map<string, ComponentUsage> = new Map();
  private preloadedChunks: Set<string> = new Set();

  constructor() {
    this.loadAnalytics();
  }

  /**
   * Create a lazy-loaded component with analytics and error handling
   */
  createLazyComponent<T extends ComponentType<any>>(
    importFn: () => Promise<{ default: T }>,
    chunkName: string,
    options?: {
      preload?: boolean;
      priority?: 'high' | 'medium' | 'low';
      fallback?: ComponentType<any>;
      retryCount?: number;
    }
  ): LazyExoticComponent<T> {
    const { preload = false, priority = 'medium', retryCount = 3 } = options || {};

    // Create enhanced import function with analytics and retry logic
    const enhancedImport = async (): Promise<{ default: T }> => {
      const startTime = Date.now();
      let lastError: Error | null = null;

      for (let attempt = 1; attempt <= retryCount; attempt++) {
        try {
          console.log(`Loading chunk: ${chunkName} (attempt ${attempt})`);
          
          const module = await importFn();
          const loadTime = Date.now() - startTime;

          // Track successful load
          this.trackChunkLoad(chunkName, loadTime, true);
          this.updateComponentUsage(chunkName, loadTime, priority);

          console.log(`Chunk loaded successfully: ${chunkName} (${loadTime}ms)`);
          return module;
        } catch (error: any) {
          lastError = error;
          console.warn(`Chunk load attempt ${attempt} failed: ${chunkName}`, error);

          // Wait before retry (exponential backoff)
          if (attempt < retryCount) {
            const delay = Math.min(1000 * Math.pow(2, attempt - 1), 5000);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
        }
      }

      // All attempts failed
      const loadTime = Date.now() - startTime;
      this.trackChunkLoad(chunkName, loadTime, false, lastError?.message);
      
      console.error(`Failed to load chunk after ${retryCount} attempts: ${chunkName}`);
      throw new Error(`Failed to load ${chunkName}: ${lastError?.message}`);
    };

    // Create lazy component
    const LazyComponent = lazy(enhancedImport);

    // Preload if requested
    if (preload) {
      this.preloadChunk(chunkName, enhancedImport);
    }

    return LazyComponent;
  }

  /**
   * Preload a chunk for faster subsequent loading
   */
  async preloadChunk<T>(
    chunkName: string,
    importFn: () => Promise<{ default: T }>
  ): Promise<void> {
    if (this.preloadedChunks.has(chunkName)) {
      return;
    }

    try {
      console.log(`Preloading chunk: ${chunkName}`);
      await importFn();
      this.preloadedChunks.add(chunkName);
      console.log(`Chunk preloaded: ${chunkName}`);
    } catch (error) {
      console.warn(`Failed to preload chunk: ${chunkName}`, error);
    }
  }

  /**
   * Preload chunks based on usage patterns and priority
   */
  async preloadCriticalChunks(): Promise<void> {
    const criticalChunks = this.getCriticalChunks();
    const preloadPromises = criticalChunks.map(chunk => 
      this.preloadChunk(chunk.name, () => import(chunk.path))
    );

    try {
      await Promise.allSettled(preloadPromises);
      console.log(`Preloaded ${criticalChunks.length} critical chunks`);
    } catch (error) {
      console.warn('Error preloading critical chunks:', error);
    }
  }

  /**
   * Get chunks that should be preloaded based on usage patterns
   */
  private getCriticalChunks(): { name: string; path: string }[] {
    const usage = Array.from(this.componentUsage.values());
    
    // Sort by priority and usage frequency
    const critical = usage
      .filter(u => u.priority === 'high' || u.loadCount > 5)
      .sort((a, b) => {
        // Prioritize high priority components
        if (a.priority === 'high' && b.priority !== 'high') return -1;
        if (b.priority === 'high' && a.priority !== 'high') return 1;
        
        // Then sort by load count
        return b.loadCount - a.loadCount;
      })
      .slice(0, 5); // Preload top 5 critical chunks

    // Map to actual chunks (this would need to be configured based on your app structure)
    return critical.map(c => ({
      name: c.name,
      path: this.getChunkPath(c.name)
    }));
  }

  /**
   * Get the import path for a chunk (would need to be configured)
   */
  private getChunkPath(chunkName: string): string {
    // This mapping would be configured based on your app structure
    const chunkPaths: Record<string, string> = {
      'Camera': '../screens/CameraScreen',
      'Wardrobe': '../screens/WardrobeScreen',
      'TryOnResult': '../screens/TryOnResultScreen',
      'Settings': '../screens/SettingsScreen',
      'MyLooks': '../screens/MyLooksScreen',
      'Onboarding': '../screens/OnboardingScreen',
      'Preview': '../screens/PreviewScreen',
      'OutfitCapture': '../screens/OutfitCaptureScreen',
      'Paywall': '../screens/PaywallScreen'
    };

    return chunkPaths[chunkName] || `../screens/${chunkName}Screen`;
  }

  /**
   * Track chunk loading events for analytics
   */
  private trackChunkLoad(
    chunkName: string,
    loadTime: number,
    success: boolean,
    error?: string
  ): void {
    const event: ChunkLoadEvent = {
      chunkName,
      loadTime,
      timestamp: Date.now(),
      success,
      error
    };

    this.chunkLoadEvents.push(event);
    
    // Keep only last 100 events
    if (this.chunkLoadEvents.length > 100) {
      this.chunkLoadEvents = this.chunkLoadEvents.slice(-100);
    }

    this.saveAnalytics();
  }

  /**
   * Update component usage statistics
   */
  private updateComponentUsage(
    name: string,
    loadTime: number,
    priority: ComponentUsage['priority']
  ): void {
    const existing = this.componentUsage.get(name) || {
      name,
      loadCount: 0,
      averageLoadTime: 0,
      lastUsed: 0,
      priority
    };

    // Update statistics
    existing.loadCount++;
    existing.averageLoadTime = (
      (existing.averageLoadTime * (existing.loadCount - 1)) + loadTime
    ) / existing.loadCount;
    existing.lastUsed = Date.now();
    existing.priority = priority;

    this.componentUsage.set(name, existing);
    this.saveAnalytics();
  }

  /**
   * Get bundle analytics
   */
  getBundleAnalytics() {
    const successfulLoads = this.chunkLoadEvents.filter(e => e.success);
    const failedLoads = this.chunkLoadEvents.filter(e => !e.success);
    const totalLoads = this.chunkLoadEvents.length;

    const averageLoadTime = successfulLoads.length > 0
      ? successfulLoads.reduce((sum, e) => sum + e.loadTime, 0) / successfulLoads.length
      : 0;

    const chunkStats = Array.from(this.componentUsage.values())
      .sort((a, b) => b.loadCount - a.loadCount);

    return {
      totalChunkLoads: totalLoads,
      successfulLoads: successfulLoads.length,
      failedLoads: failedLoads.length,
      successRate: totalLoads > 0 ? (successfulLoads.length / totalLoads) * 100 : 0,
      averageLoadTime: Math.round(averageLoadTime),
      preloadedChunks: this.preloadedChunks.size,
      chunkStats: chunkStats.slice(0, 10), // Top 10 most used chunks
      recentEvents: this.chunkLoadEvents.slice(-10) // Last 10 events
    };
  }

  /**
   * Clear old analytics data
   */
  clearOldAnalytics(): void {
    const oneWeekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    
    // Remove old events
    this.chunkLoadEvents = this.chunkLoadEvents.filter(
      e => e.timestamp > oneWeekAgo
    );

    // Remove unused components (not used in last week)
    this.componentUsage.forEach((usage, name) => {
      if (usage.lastUsed < oneWeekAgo) {
        this.componentUsage.delete(name);
      }
    });

    this.saveAnalytics();
    console.log('Old analytics data cleared');
  }

  /**
   * Get recommendations for bundle optimization
   */
  getOptimizationRecommendations(): string[] {
    const recommendations: string[] = [];
    const analytics = this.getBundleAnalytics();

    // Check success rate
    if (analytics.successRate < 95) {
      recommendations.push(
        `Chunk loading success rate is ${analytics.successRate.toFixed(1)}%. Consider improving error handling.`
      );
    }

    // Check average load time
    if (analytics.averageLoadTime > 3000) {
      recommendations.push(
        `Average chunk load time is ${analytics.averageLoadTime}ms. Consider optimizing bundle size.`
      );
    }

    // Check preloading opportunities
    const highUsageChunks = analytics.chunkStats.filter(
      c => c.loadCount > 3 && c.priority === 'high'
    );
    if (highUsageChunks.length > analytics.preloadedChunks) {
      recommendations.push(
        `Consider preloading ${highUsageChunks.length - analytics.preloadedChunks} frequently used chunks.`
      );
    }

    // Check for slow chunks
    const slowChunks = analytics.chunkStats.filter(c => c.averageLoadTime > 5000);
    if (slowChunks.length > 0) {
      recommendations.push(
        `${slowChunks.length} chunks have slow load times (>5s). Consider optimization.`
      );
    }

    return recommendations;
  }

  /**
   * Save analytics to storage
   */
  private saveAnalytics(): void {
    try {
      bundleStorage.set('chunkLoadEvents', JSON.stringify(this.chunkLoadEvents));
      bundleStorage.set('componentUsage', JSON.stringify(Array.from(this.componentUsage.entries())));
    } catch (error) {
      console.warn('Failed to save bundle analytics:', error);
    }
  }

  /**
   * Load analytics from storage
   */
  private loadAnalytics(): void {
    try {
      // Load chunk events
      const events = bundleStorage.getString('chunkLoadEvents');
      if (events) {
        this.chunkLoadEvents = JSON.parse(events);
      }

      // Load component usage
      const usage = bundleStorage.getString('componentUsage');
      if (usage) {
        const entries: [string, ComponentUsage][] = JSON.parse(usage);
        this.componentUsage = new Map(entries);
      }

      console.log('Bundle analytics loaded:', {
        events: this.chunkLoadEvents.length,
        components: this.componentUsage.size
      });
    } catch (error) {
      console.warn('Failed to load bundle analytics:', error);
    }
  }

  /**
   * Clear all analytics data
   */
  clearAllAnalytics(): void {
    this.chunkLoadEvents = [];
    this.componentUsage.clear();
    this.preloadedChunks.clear();
    bundleStorage.clearAll();
    console.log('All bundle analytics cleared');
  }
}

// Export singleton instance
export const bundleOptimizer = new BundleOptimizer();

// Utility function to create optimized lazy components
export const createLazyScreen = <T extends ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
  screenName: string,
  options?: {
    preload?: boolean;
    priority?: 'high' | 'medium' | 'low';
  }
): LazyExoticComponent<T> => {
  return bundleOptimizer.createLazyComponent(importFn, screenName, options);
};

// Pre-configured lazy screens for the app
export const LazyScreens = {
  Camera: createLazyScreen(
    () => import('../screens/CameraScreen'),
    'Camera',
    { priority: 'high', preload: true }
  ),
  
  Wardrobe: createLazyScreen(
    () => import('../screens/WardrobeScreen'),
    'Wardrobe',
    { priority: 'high', preload: true }
  ),
  
  TryOnResult: createLazyScreen(
    () => import('../screens/TryOnResultScreen'),
    'TryOnResult',
    { priority: 'high' }
  ),
  
  MyLooks: createLazyScreen(
    () => import('../screens/MyLooksScreen'),
    'MyLooks',
    { priority: 'medium', preload: true }
  ),
  
  Settings: createLazyScreen(
    () => import('../screens/SettingsScreen'),
    'Settings',
    { priority: 'medium' }
  ),
  
  Onboarding: createLazyScreen(
    () => import('../screens/OnboardingScreen'),
    'Onboarding',
    { priority: 'low' }
  ),
  
  Preview: createLazyScreen(
    () => import('../screens/PreviewScreen'),
    'Preview',
    { priority: 'medium' }
  ),
  
  OutfitCapture: createLazyScreen(
    () => import('../screens/OutfitCaptureScreen'),
    'OutfitCapture',
    { priority: 'medium' }
  ),
  
  Paywall: createLazyScreen(
    () => import('../screens/PaywallScreen'),
    'Paywall',
    { priority: 'low' }
  )
};

// React hook for bundle optimization
export const useBundleOptimization = () => {
  return {
    preloadCriticalChunks: bundleOptimizer.preloadCriticalChunks.bind(bundleOptimizer),
    getAnalytics: bundleOptimizer.getBundleAnalytics.bind(bundleOptimizer),
    getRecommendations: bundleOptimizer.getOptimizationRecommendations.bind(bundleOptimizer),
    clearOldAnalytics: bundleOptimizer.clearOldAnalytics.bind(bundleOptimizer),
    clearAllAnalytics: bundleOptimizer.clearAllAnalytics.bind(bundleOptimizer)
  };
};

export default bundleOptimizer;