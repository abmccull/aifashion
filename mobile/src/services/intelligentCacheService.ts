import { MMKV } from 'react-native-mmkv';
import NetInfo from '@react-native-community/netinfo';
import FastImage from 'react-native-fast-image';
import { performanceManager } from './performanceManager';

/**
 * Intelligent Image Caching and Preloading Service
 * Implements ML-based preloading, adaptive quality, and efficient memory management
 */
class IntelligentCacheService {
  private storage: MMKV;
  private imageCache: Map<string, CachedImage>;
  private preloadQueue: PreloadQueue;
  private userBehaviorTracker: UserBehaviorTracker;
  private networkQuality: NetworkQuality = 'fast';
  private memoryPressure: MemoryPressure = 'low';
  
  // Performance targets
  private readonly MAX_CACHE_SIZE = 200 * 1024 * 1024; // 200MB
  private readonly MAX_MEMORY_CACHE = 50; // 50 images in memory
  private readonly PRELOAD_BATCH_SIZE = 5;
  private readonly CACHE_HIT_TARGET = 90; // 90%
  
  constructor() {
    this.storage = new MMKV({
      id: 'intelligent-cache',
      encryptionKey: 'nano-banana-cache-2024'
    });
    
    this.imageCache = new Map();
    this.preloadQueue = new PreloadQueue();
    this.userBehaviorTracker = new UserBehaviorTracker(this.storage);
    
    this.initializeNetworkMonitoring();
    this.initializeMemoryMonitoring();
    this.startIntelligentPreloading();
  }

  /**
   * Initialize network quality monitoring
   */
  private async initializeNetworkMonitoring() {
    NetInfo.addEventListener(state => {
      if (!state.isConnected) {
        this.networkQuality = 'offline';
        return;
      }

      const { type, details } = state;
      
      if (type === 'wifi') {
        this.networkQuality = 'fast';
      } else if (type === 'cellular') {
        const generation = (details as any)?.cellularGeneration;
        if (generation === '5g') {
          this.networkQuality = 'fast';
        } else if (generation === '4g') {
          this.networkQuality = 'medium';
        } else {
          this.networkQuality = 'slow';
        }
      } else {
        this.networkQuality = 'medium';
      }
      
      this.adaptToNetworkQuality();
    });
  }

  /**
   * Monitor memory pressure and adapt cache accordingly
   */
  private initializeMemoryMonitoring() {
    // Monitor memory usage every 30 seconds
    setInterval(() => {
      this.checkMemoryPressure();
    }, 30000);
  }

  /**
   * Start intelligent preloading based on user behavior patterns
   */
  private startIntelligentPreloading() {
    setInterval(async () => {
      if (this.networkQuality === 'fast' && this.memoryPressure !== 'high') {
        await this.performIntelligentPreloading();
      }
    }, 10000); // Every 10 seconds
  }

  /**
   * Get image with intelligent caching and preloading
   */
  async getImage(url: string, options: GetImageOptions = {}): Promise<CachedImageResult> {
    const startTime = Date.now();
    
    try {
      // Track user behavior
      this.userBehaviorTracker.recordImageRequest(url, options);
      
      // Check memory cache first
      const memoryCache = this.imageCache.get(url);
      if (memoryCache && this.isValidCache(memoryCache)) {
        this.updateImagePriority(url, 'cache_hit');
        return {
          url: memoryCache.localUri || url,
          cached: true,
          loadTime: Date.now() - startTime,
          source: 'memory'
        };
      }
      
      // Check persistent cache
      const persistentCache = this.getPersistentCache(url);
      if (persistentCache && this.isValidCache(persistentCache)) {
        // Restore to memory cache
        this.imageCache.set(url, persistentCache);
        this.updateImagePriority(url, 'cache_hit');
        
        return {
          url: persistentCache.localUri || url,
          cached: true,
          loadTime: Date.now() - startTime,
          source: 'persistent'
        };
      }
      
      // Fetch and cache image
      const fetchResult = await this.fetchAndCacheImage(url, options);
      
      // Trigger related preloading
      this.triggerRelatedPreloading(url);
      
      return {
        ...fetchResult,
        loadTime: Date.now() - startTime,
        source: 'network'
      };
      
    } catch (error) {
      console.error('Intelligent cache get image failed:', error);
      return {
        url,
        cached: false,
        loadTime: Date.now() - startTime,
        source: 'error',
        error: error.message
      };
    }
  }

  /**
   * Preload images based on user behavior prediction
   */
  async preloadImages(urls: string[], priority: PreloadPriority = 'medium'): Promise<PreloadResult[]> {
    const adaptedUrls = this.adaptUrlsForNetworkQuality(urls);
    const batchSize = this.getBatchSizeForNetwork();
    
    const results: PreloadResult[] = [];
    
    // Process in batches to avoid overwhelming the network
    for (let i = 0; i < adaptedUrls.length; i += batchSize) {
      const batch = adaptedUrls.slice(i, i + batchSize);
      const batchResults = await Promise.allSettled(
        batch.map(url => this.preloadSingleImage(url, priority))
      );
      
      batchResults.forEach((result, index) => {
        const url = batch[index];
        if (result.status === 'fulfilled') {
          results.push({ url, success: true, ...result.value });
        } else {
          results.push({ url, success: false, error: result.reason?.message });
        }
      });
      
      // Delay between batches based on network quality
      if (i + batchSize < adaptedUrls.length) {
        const delay = this.getDelayBetweenBatches();
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
    
    return results;
  }

  /**
   * Perform intelligent preloading based on user patterns
   */
  private async performIntelligentPreloading() {
    try {
      // Get predictions from user behavior tracker
      const predictions = this.userBehaviorTracker.getPredictions();
      
      if (predictions.length === 0) {
        return;
      }
      
      // Filter predictions based on cache status and priority
      const uncachedPredictions = predictions
        .filter(p => !this.imageCache.has(p.url) && !this.getPersistentCache(p.url))
        .sort((a, b) => b.confidence - a.confidence)
        .slice(0, this.PRELOAD_BATCH_SIZE);
      
      if (uncachedPredictions.length > 0) {
        console.log(`Preloading ${uncachedPredictions.length} predicted images`);
        await this.preloadImages(
          uncachedPredictions.map(p => p.url),
          'high'
        );
      }
      
    } catch (error) {
      console.warn('Intelligent preloading failed:', error);
    }
  }

  /**
   * Fetch and cache single image
   */
  private async fetchAndCacheImage(url: string, options: GetImageOptions): Promise<CachedImageResult> {
    const quality = this.getOptimalQuality(options.quality);
    const adaptedUrl = this.adaptUrlForQuality(url, quality);
    
    try {
      // Use FastImage for efficient loading
      const localUri = await this.loadWithFastImage(adaptedUrl, options.priority || 'normal');
      
      const cachedImage: CachedImage = {
        url,
        localUri,
        quality,
        timestamp: Date.now(),
        accessCount: 1,
        lastAccessed: Date.now(),
        size: await this.estimateImageSize(localUri),
        priority: this.calculateImagePriority(url, options)
      };
      
      // Store in memory cache
      this.imageCache.set(url, cachedImage);
      
      // Store in persistent cache
      this.setPersistentCache(url, cachedImage);
      
      // Clean up if needed
      await this.cleanupCacheIfNeeded();
      
      return {
        url: localUri,
        cached: true
      };
      
    } catch (error) {
      console.error('Failed to fetch and cache image:', error);
      throw error;
    }
  }

  /**
   * Preload single image with priority
   */
  private async preloadSingleImage(url: string, priority: PreloadPriority): Promise<PreloadResult> {
    try {
      const quality = this.getOptimalQuality();
      const adaptedUrl = this.adaptUrlForQuality(url, quality);
      
      await FastImage.preload([{
        uri: adaptedUrl,
        priority: this.mapPreloadPriority(priority)
      }]);
      
      const cachedImage: CachedImage = {
        url,
        localUri: adaptedUrl,
        quality,
        timestamp: Date.now(),
        accessCount: 0,
        lastAccessed: Date.now(),
        size: 0, // Unknown for preloaded images
        priority: this.calculateImagePriority(url, { preload: true })
      };
      
      this.imageCache.set(url, cachedImage);
      this.setPersistentCache(url, cachedImage);
      
      return { success: true, quality, priority };
      
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Load image with FastImage
   */
  private async loadWithFastImage(url: string, priority: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Image load timeout'));
      }, this.getLoadTimeout());
      
      FastImage.preload([{
        uri: url,
        priority: priority as any
      }]).then(() => {
        clearTimeout(timeout);
        resolve(url);
      }).catch(error => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  }

  /**
   * Adapt URLs for current network quality
   */
  private adaptUrlsForNetworkQuality(urls: string[]): string[] {
    const quality = this.getOptimalQuality();
    return urls.map(url => this.adaptUrlForQuality(url, quality));
  }

  /**
   * Adapt single URL for quality
   */
  private adaptUrlForQuality(url: string, quality: ImageQuality): string {
    // Add quality parameters to CDN URLs
    if (url.includes('cdn.nanobana.app')) {
      const qualityMap = {
        low: { w: 256, q: 60 },
        medium: { w: 512, q: 75 },
        high: { w: 1024, q: 90 },
        ultra: { w: 2048, q: 95 }
      };
      
      const params = qualityMap[quality] || qualityMap.medium;
      const separator = url.includes('?') ? '&' : '?';
      
      return `${url}${separator}w=${params.w}&q=${params.q}&auto=format,compress`;
    }
    
    return url;
  }

  /**
   * Get optimal image quality based on network and device
   */
  private getOptimalQuality(requestedQuality?: ImageQuality): ImageQuality {
    if (requestedQuality) {
      return requestedQuality;
    }
    
    switch (this.networkQuality) {
      case 'fast':
        return this.memoryPressure === 'high' ? 'medium' : 'high';
      case 'medium':
        return 'medium';
      case 'slow':
        return 'low';
      default:
        return 'low';
    }
  }

  /**
   * Calculate image priority for caching decisions
   */
  private calculateImagePriority(url: string, options: GetImageOptions): number {
    let priority = 50; // Base priority
    
    // Increase priority for user-generated content
    if (url.includes('base-looks') || url.includes('renders')) {
      priority += 30;
    }
    
    // Increase priority for recent requests
    const recentRequests = this.userBehaviorTracker.getRecentRequests(url);
    priority += Math.min(recentRequests * 10, 50);
    
    // Adjust for options
    if (options.priority === 'high') priority += 20;
    if (options.preload) priority -= 10;
    
    return Math.max(0, Math.min(100, priority));
  }

  /**
   * Update image priority based on usage
   */
  private updateImagePriority(url: string, action: 'cache_hit' | 'access' | 'preload') {
    const cached = this.imageCache.get(url);
    if (!cached) return;
    
    switch (action) {
      case 'cache_hit':
      case 'access':
        cached.accessCount += 1;
        cached.lastAccessed = Date.now();
        cached.priority = Math.min(100, cached.priority + 5);
        break;
      case 'preload':
        cached.priority = Math.max(0, cached.priority - 2);
        break;
    }
    
    this.imageCache.set(url, cached);
  }

  /**
   * Trigger preloading of related images
   */
  private triggerRelatedPreloading(url: string) {
    // Get related images from user behavior patterns
    const relatedUrls = this.userBehaviorTracker.getRelatedImages(url);
    
    if (relatedUrls.length > 0) {
      // Preload with low priority to avoid blocking
      this.preloadImages(relatedUrls.slice(0, 3), 'low');
    }
  }

  /**
   * Check if cached image is still valid
   */
  private isValidCache(cached: CachedImage): boolean {
    const maxAge = this.getCacheMaxAge();
    return (Date.now() - cached.timestamp) < maxAge;
  }

  /**
   * Get cache max age based on network quality
   */
  private getCacheMaxAge(): number {
    switch (this.networkQuality) {
      case 'fast': return 24 * 60 * 60 * 1000; // 24 hours
      case 'medium': return 48 * 60 * 60 * 1000; // 48 hours
      case 'slow': return 72 * 60 * 60 * 1000; // 72 hours
      default: return 24 * 60 * 60 * 1000;
    }
  }

  /**
   * Get persistent cache entry
   */
  private getPersistentCache(url: string): CachedImage | null {
    try {
      const cached = this.storage.getString(`cache_${this.hashUrl(url)}`);
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  }

  /**
   * Set persistent cache entry
   */
  private setPersistentCache(url: string, cached: CachedImage) {
    try {
      this.storage.set(`cache_${this.hashUrl(url)}`, JSON.stringify(cached));
    } catch (error) {
      console.warn('Failed to set persistent cache:', error);
    }
  }

  /**
   * Clean up cache if needed
   */
  private async cleanupCacheIfNeeded() {
    const currentSize = this.getCurrentCacheSize();
    
    if (currentSize > this.MAX_CACHE_SIZE || this.imageCache.size > this.MAX_MEMORY_CACHE) {
      await this.performCacheCleanup();
    }
  }

  /**
   * Perform cache cleanup based on LRU and priority
   */
  private async performCacheCleanup() {
    console.log('Performing cache cleanup...');
    
    // Convert to array and sort by priority and access time
    const entries = Array.from(this.imageCache.entries())
      .sort((a, b) => {
        const [, cachedA] = a;
        const [, cachedB] = b;
        
        // First sort by priority (lower priority gets removed first)
        if (cachedA.priority !== cachedB.priority) {
          return cachedA.priority - cachedB.priority;
        }
        
        // Then by last access time (older gets removed first)
        return cachedA.lastAccessed - cachedB.lastAccessed;
      });
    
    // Remove bottom 30% of entries
    const removeCount = Math.floor(entries.length * 0.3);
    const toRemove = entries.slice(0, removeCount);
    
    for (const [url] of toRemove) {
      this.imageCache.delete(url);
      this.storage.delete(`cache_${this.hashUrl(url)}`);
    }
    
    console.log(`Cache cleanup completed: removed ${removeCount} entries`);
  }

  /**
   * Check memory pressure and adapt behavior
   */
  private checkMemoryPressure() {
    const cacheSize = this.getCurrentCacheSize();
    const memoryUsage = this.imageCache.size;
    
    if (cacheSize > this.MAX_CACHE_SIZE * 0.8 || memoryUsage > this.MAX_MEMORY_CACHE * 0.8) {
      this.memoryPressure = 'high';
      this.performCacheCleanup();
    } else if (cacheSize > this.MAX_CACHE_SIZE * 0.6 || memoryUsage > this.MAX_MEMORY_CACHE * 0.6) {
      this.memoryPressure = 'medium';
    } else {
      this.memoryPressure = 'low';
    }
  }

  /**
   * Get current cache size estimate
   */
  private getCurrentCacheSize(): number {
    return Array.from(this.imageCache.values())
      .reduce((total, cached) => total + (cached.size || 0), 0);
  }

  /**
   * Estimate image size from URI
   */
  private async estimateImageSize(uri: string): Promise<number> {
    // This is a rough estimate - in a real implementation,
    // you might use actual file system APIs
    return 500000; // 500KB average
  }

  /**
   * Get batch size based on network quality
   */
  private getBatchSizeForNetwork(): number {
    switch (this.networkQuality) {
      case 'fast': return 8;
      case 'medium': return 4;
      case 'slow': return 2;
      default: return 1;
    }
  }

  /**
   * Get delay between batches
   */
  private getDelayBetweenBatches(): number {
    switch (this.networkQuality) {
      case 'fast': return 100;
      case 'medium': return 500;
      case 'slow': return 1000;
      default: return 1000;
    }
  }

  /**
   * Get load timeout based on network
   */
  private getLoadTimeout(): number {
    switch (this.networkQuality) {
      case 'fast': return 10000; // 10 seconds
      case 'medium': return 20000; // 20 seconds
      case 'slow': return 30000; // 30 seconds
      default: return 15000;
    }
  }

  /**
   * Adapt to network quality changes
   */
  private adaptToNetworkQuality() {
    console.log(`Network quality changed to: ${this.networkQuality}`);
    
    // Update performance manager
    performanceManager.adaptToNetworkQuality();
    
    // Clear preload queue if network became slow
    if (this.networkQuality === 'slow' || this.networkQuality === 'offline') {
      this.preloadQueue.clear();
    }
  }

  /**
   * Map preload priority to FastImage priority
   */
  private mapPreloadPriority(priority: PreloadPriority): any {
    const mapping = {
      low: FastImage.priority.low,
      medium: FastImage.priority.normal,
      high: FastImage.priority.high
    };
    
    return mapping[priority] || FastImage.priority.normal;
  }

  /**
   * Hash URL for cache key
   */
  private hashUrl(url: string): string {
    let hash = 0;
    for (let i = 0; i < url.length; i++) {
      const char = url.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): CacheStats {
    const totalSize = this.getCurrentCacheSize();
    const hitRate = this.userBehaviorTracker.getCacheHitRate();
    
    return {
      memoryCache: {
        size: this.imageCache.size,
        maxSize: this.MAX_MEMORY_CACHE
      },
      persistentCache: {
        size: totalSize,
        maxSize: this.MAX_CACHE_SIZE
      },
      hitRate,
      networkQuality: this.networkQuality,
      memoryPressure: this.memoryPressure,
      preloadQueue: this.preloadQueue.size()
    };
  }

  /**
   * Clear all caches
   */
  clearCache() {
    this.imageCache.clear();
    
    // Clear persistent cache
    const keys = this.storage.getAllKeys();
    keys.forEach(key => {
      if (key.startsWith('cache_')) {
        this.storage.delete(key);
      }
    });
    
    FastImage.clearMemoryCache();
    FastImage.clearDiskCache();
    
    console.log('All caches cleared');
  }
}

/**
 * User Behavior Tracker for predictive preloading
 */
class UserBehaviorTracker {
  private storage: MMKV;
  private behaviorData: Map<string, BehaviorData> = new Map();
  private sessionRequests: ImageRequest[] = [];
  private cacheHits = 0;
  private totalRequests = 0;
  
  constructor(storage: MMKV) {
    this.storage = storage;
    this.loadBehaviorData();
  }
  
  recordImageRequest(url: string, options: GetImageOptions) {
    this.totalRequests++;
    
    const request: ImageRequest = {
      url,
      timestamp: Date.now(),
      options,
      sessionId: this.getCurrentSessionId()
    };
    
    this.sessionRequests.push(request);
    
    // Update behavior data
    const existing = this.behaviorData.get(url) || {
      url,
      requestCount: 0,
      lastRequested: 0,
      relatedImages: [],
      sessionFrequency: 0
    };
    
    existing.requestCount++;
    existing.lastRequested = Date.now();
    existing.sessionFrequency = this.calculateSessionFrequency(url);
    
    this.behaviorData.set(url, existing);
    this.updateRelatedImages(url);
    
    // Persist behavior data periodically
    if (this.sessionRequests.length % 10 === 0) {
      this.persistBehaviorData();
    }
  }
  
  getPredictions(): ImagePrediction[] {
    const predictions: ImagePrediction[] = [];
    
    for (const [url, data] of this.behaviorData.entries()) {
      const confidence = this.calculatePredictionConfidence(data);
      if (confidence > 0.3) { // Only predict if confidence > 30%
        predictions.push({ url, confidence });
      }
    }
    
    return predictions.sort((a, b) => b.confidence - a.confidence);
  }
  
  getRelatedImages(url: string): string[] {
    const data = this.behaviorData.get(url);
    return data?.relatedImages || [];
  }
  
  getRecentRequests(url: string): number {
    const oneHourAgo = Date.now() - 3600000;
    return this.sessionRequests
      .filter(r => r.url === url && r.timestamp > oneHourAgo)
      .length;
  }
  
  getCacheHitRate(): number {
    return this.totalRequests > 0 ? (this.cacheHits / this.totalRequests) * 100 : 0;
  }
  
  private calculatePredictionConfidence(data: BehaviorData): number {
    let confidence = 0;
    
    // Frequency factor (max 40%)
    confidence += Math.min(data.requestCount / 10, 0.4);
    
    // Recency factor (max 30%)
    const hoursSinceLastRequest = (Date.now() - data.lastRequested) / 3600000;
    confidence += Math.max(0, 0.3 - (hoursSinceLastRequest * 0.05));
    
    // Session frequency factor (max 30%)
    confidence += Math.min(data.sessionFrequency / 5, 0.3);
    
    return Math.min(1, confidence);
  }
  
  private calculateSessionFrequency(url: string): number {
    const sessions = new Set(
      this.sessionRequests
        .filter(r => r.url === url)
        .map(r => r.sessionId)
    );
    return sessions.size;
  }
  
  private updateRelatedImages(currentUrl: string) {
    // Find images that are often requested together
    const recentRequests = this.sessionRequests
      .filter(r => Date.now() - r.timestamp < 3600000) // Last hour
      .slice(-20); // Last 20 requests
    
    const coOccurrences = new Map<string, number>();
    
    recentRequests.forEach((request, index) => {
      if (request.url === currentUrl) {
        // Look at nearby requests (±3 positions)
        for (let i = Math.max(0, index - 3); i < Math.min(recentRequests.length, index + 4); i++) {
          if (i !== index) {
            const relatedUrl = recentRequests[i].url;
            coOccurrences.set(relatedUrl, (coOccurrences.get(relatedUrl) || 0) + 1);
          }
        }
      }
    });
    
    // Update related images for current URL
    const currentData = this.behaviorData.get(currentUrl);
    if (currentData) {
      currentData.relatedImages = Array.from(coOccurrences.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5) // Top 5 related images
        .map(([url]) => url);
      
      this.behaviorData.set(currentUrl, currentData);
    }
  }
  
  private getCurrentSessionId(): string {
    // Simple session ID based on app start time
    return Math.floor(Date.now() / 3600000).toString(); // New session every hour
  }
  
  private loadBehaviorData() {
    try {
      const data = this.storage.getString('behavior_data');
      if (data) {
        const parsed = JSON.parse(data);
        this.behaviorData = new Map(parsed);
      }
    } catch {
      // Ignore errors, start with empty data
    }
  }
  
  private persistBehaviorData() {
    try {
      const data = Array.from(this.behaviorData.entries());
      this.storage.set('behavior_data', JSON.stringify(data));
    } catch (error) {
      console.warn('Failed to persist behavior data:', error);
    }
  }
}

/**
 * Preload Queue for managing preload operations
 */
class PreloadQueue {
  private queue: PreloadItem[] = [];
  private processing = false;
  
  add(url: string, priority: PreloadPriority) {
    const existing = this.queue.find(item => item.url === url);
    if (existing) {
      // Update priority if higher
      if (this.getPriorityValue(priority) > this.getPriorityValue(existing.priority)) {
        existing.priority = priority;
      }
    } else {
      this.queue.push({ url, priority, addedAt: Date.now() });
    }
    
    this.sortQueue();
  }
  
  async processNext(): Promise<PreloadItem | null> {
    if (this.processing || this.queue.length === 0) {
      return null;
    }
    
    this.processing = true;
    const item = this.queue.shift();
    
    try {
      return item || null;
    } finally {
      this.processing = false;
    }
  }
  
  clear() {
    this.queue = [];
  }
  
  size(): number {
    return this.queue.length;
  }
  
  private sortQueue() {
    this.queue.sort((a, b) => {
      const priorityDiff = this.getPriorityValue(b.priority) - this.getPriorityValue(a.priority);
      if (priorityDiff !== 0) return priorityDiff;
      
      // If same priority, sort by age (older first)
      return a.addedAt - b.addedAt;
    });
  }
  
  private getPriorityValue(priority: PreloadPriority): number {
    const values = { low: 1, medium: 2, high: 3 };
    return values[priority];
  }
}

// Type definitions
type NetworkQuality = 'fast' | 'medium' | 'slow' | 'offline';
type MemoryPressure = 'low' | 'medium' | 'high';
type ImageQuality = 'low' | 'medium' | 'high' | 'ultra';
type PreloadPriority = 'low' | 'medium' | 'high';

interface GetImageOptions {
  quality?: ImageQuality;
  priority?: string;
  preload?: boolean;
}

interface CachedImage {
  url: string;
  localUri?: string;
  quality: ImageQuality;
  timestamp: number;
  accessCount: number;
  lastAccessed: number;
  size: number;
  priority: number;
}

interface CachedImageResult {
  url: string;
  cached: boolean;
  loadTime?: number;
  source?: 'memory' | 'persistent' | 'network' | 'error';
  error?: string;
}

interface PreloadResult {
  url: string;
  success: boolean;
  error?: string;
  quality?: ImageQuality;
  priority?: PreloadPriority;
}

interface BehaviorData {
  url: string;
  requestCount: number;
  lastRequested: number;
  relatedImages: string[];
  sessionFrequency: number;
}

interface ImageRequest {
  url: string;
  timestamp: number;
  options: GetImageOptions;
  sessionId: string;
}

interface ImagePrediction {
  url: string;
  confidence: number;
}

interface PreloadItem {
  url: string;
  priority: PreloadPriority;
  addedAt: number;
}

interface CacheStats {
  memoryCache: {
    size: number;
    maxSize: number;
  };
  persistentCache: {
    size: number;
    maxSize: number;
  };
  hitRate: number;
  networkQuality: NetworkQuality;
  memoryPressure: MemoryPressure;
  preloadQueue: number;
}

export const intelligentCacheService = new IntelligentCacheService();
export default intelligentCacheService;
