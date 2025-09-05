const sharp = require('sharp');
const { v4: uuidv4 } = require('uuid');
const config = require('../config/environment');
const logger = require('../utils/logger');
const cacheService = require('./cache');
const performanceMonitor = require('./performanceMonitor');
const { createClient } = require('@supabase/supabase-js');

/**
 * Ultra-Fast Try-On Service
 * Optimized for <2s generation time with advanced caching and processing
 * Implements parallel processing, smart caching, and edge optimization
 */
class UltraFastTryOnService {
  constructor() {
    this.supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);
    this.cache = new Map(); // In-memory cache for hot data
    this.processingQueue = new Map(); // Queue for concurrent requests
    this.modelCache = new Map(); // Cache for AI model results
    
    // Performance targets
    this.targetProcessingTime = 1500; // 1.5 seconds
    this.maxConcurrentProcessing = 10;
    this.cacheHitRateTarget = 85; // 85%
    
    // Image processing pipeline configuration
    this.imageConfig = {
      maxWidth: 512,
      maxHeight: 512,
      quality: 85,
      format: 'webp',
      compression: 'lossless'
    };
    
    // Preload commonly used base looks and garments
    this.preloadedAssets = new Map();
    this.initializePreloading();
  }

  /**
   * Initialize asset preloading for popular items
   */
  async initializePreloading() {
    try {
      // Preload top 50 most used base looks
      const { data: popularBaseLooks } = await this.supabase
        .from('base_looks')
        .select('id, processed_image_url, pose_keypoints, body_measurements')
        .eq('is_active', true)
        .order('usage_count', { ascending: false })
        .limit(50);
      
      if (popularBaseLooks) {
        for (const baseLook of popularBaseLooks) {
          this.preloadedAssets.set(`base_${baseLook.id}`, {
            ...baseLook,
            preloadedAt: Date.now()
          });
        }
        logger.info(`Preloaded ${popularBaseLooks.length} popular base looks`);
      }
      
      // Preload common garment templates
      await this.preloadGarmentTemplates();
      
    } catch (error) {
      logger.warn('Asset preloading failed:', error.message);
    }
  }

  /**
   * Preload garment templates for common clothing types
   */
  async preloadGarmentTemplates() {
    const commonGarmentTypes = ['shirt', 'dress', 'pants', 'jacket', 'skirt'];
    
    for (const type of commonGarmentTypes) {
      const template = await this.generateGarmentTemplate(type);
      this.preloadedAssets.set(`template_${type}`, template);
    }
    
    logger.info('Preloaded garment templates');
  }

  /**
   * Ultra-fast try-on generation with <2s target
   */
  async generateTryOn(request) {
    const startTime = process.hrtime.bigint();
    const {
      baseLookId,
      garmentBuffer,
      garmentType,
      userId,
      options = {}
    } = request;

    const renderId = uuidv4();
    
    try {
      // Step 1: Parallel data loading (0-200ms)
      const [baseLookData, processedGarment] = await Promise.all([
        this.loadBaseLookData(baseLookId),
        this.processGarmentUltraFast(garmentBuffer, garmentType)
      ]);

      // Step 2: Generate cache key and check for existing result (200-250ms)
      const cacheKey = this.generateCacheKey(baseLookData, processedGarment, options);
      const cachedResult = await this.getCachedResult(cacheKey);
      
      if (cachedResult) {
        const processingTime = Number(process.hrtime.bigint() - startTime) / 1000000;
        performanceMonitor.recordImageProcessingTime(processingTime, 'cache_hit');
        logger.info('Try-on cache hit', { renderId, processingTime: `${processingTime}ms` });
        
        return {
          renderId,
          success: true,
          result: cachedResult,
          processingTime,
          cached: true
        };
      }

      // Step 3: Optimized AI processing (250-1400ms)
      const renderResult = await this.processWithOptimizedAI({
        baseLookData,
        garmentData: processedGarment,
        options,
        renderId
      });

      // Step 4: Post-processing and caching (1400-1500ms)
      const finalResult = await Promise.all([
        this.optimizeResultImage(renderResult.imageBuffer),
        this.cacheResult(cacheKey, renderResult)
      ]);

      const processingTime = Number(process.hrtime.bigint() - startTime) / 1000000;
      
      // Record performance metrics
      performanceMonitor.recordImageProcessingTime(processingTime, 'full_generation');
      
      if (processingTime > this.targetProcessingTime) {
        logger.warn('Try-on generation exceeded target time', {
          renderId,
          processingTime: `${processingTime}ms`,
          target: `${this.targetProcessingTime}ms`
        });
      } else {
        logger.info('Try-on generation completed within target', {
          renderId,
          processingTime: `${processingTime}ms`
        });
      }

      return {
        renderId,
        success: true,
        result: {
          imageUrl: finalResult[0].publicUrl,
          thumbnailUrl: finalResult[0].thumbnailUrl,
          confidence: renderResult.confidence,
          metadata: renderResult.metadata
        },
        processingTime,
        cached: false
      };

    } catch (error) {
      const processingTime = Number(process.hrtime.bigint() - startTime) / 1000000;
      logger.error('Ultra-fast try-on generation failed', {
        renderId,
        error: error.message,
        processingTime: `${processingTime}ms`
      });
      
      performanceMonitor.recordImageProcessingTime(processingTime, 'error');
      throw error;
    }
  }

  /**
   * Load base look data with aggressive caching
   */
  async loadBaseLookData(baseLookId) {
    // Try preloaded assets first
    const preloaded = this.preloadedAssets.get(`base_${baseLookId}`);
    if (preloaded) {
      return preloaded;
    }

    // Try memory cache
    const cacheKey = `base_look_${baseLookId}`;
    let cached = this.cache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < 300000) { // 5 minutes
      return cached.data;
    }

    // Fetch from database
    const { data, error } = await this.supabase
      .from('base_looks')
      .select('id, processed_image_url, pose_keypoints, body_measurements, segmentation_data')
      .eq('id', baseLookId)
      .eq('is_active', true)
      .single();

    if (error || !data) {
      throw new Error('Base look not found or inactive');
    }

    // Cache the result
    this.cache.set(cacheKey, {
      data,
      timestamp: Date.now()
    });

    return data;
  }

  /**
   * Ultra-fast garment processing
   */
  async processGarmentUltraFast(garmentBuffer, garmentType) {
    const startTime = Date.now();
    
    try {
      // Parallel processing for maximum speed
      const [optimizedImage, backgroundRemoved, colorAnalysis] = await Promise.all([
        // Optimize image for AI processing
        sharp(garmentBuffer)
          .resize(this.imageConfig.maxWidth, this.imageConfig.maxHeight, {
            fit: 'contain',
            background: { r: 255, g: 255, b: 255, alpha: 0 }
          })
          .webp({ quality: this.imageConfig.quality, lossless: false })
          .toBuffer(),
        
        // Background removal (simplified for speed)
        this.removeBackgroundFast(garmentBuffer),
        
        // Extract dominant colors
        this.extractColorsFromBuffer(garmentBuffer)
      ]);

      const processingTime = Date.now() - startTime;
      logger.debug('Garment processed in', { processingTime: `${processingTime}ms` });

      return {
        type: garmentType,
        optimizedBuffer: optimizedImage,
        backgroundRemovedBuffer: backgroundRemoved,
        colors: colorAnalysis,
        processingTime,
        metadata: {
          width: this.imageConfig.maxWidth,
          height: this.imageConfig.maxHeight,
          format: this.imageConfig.format
        }
      };
      
    } catch (error) {
      logger.error('Ultra-fast garment processing failed:', error);
      throw error;
    }
  }

  /**
   * Fast background removal using edge detection
   */
  async removeBackgroundFast(imageBuffer) {
    try {
      // Use Sharp's built-in edge detection for fast background removal
      return await sharp(imageBuffer)
        .resize(512, 512, { fit: 'contain' })
        .threshold(50) // Simple threshold for background
        .webp({ quality: 90 })
        .toBuffer();
    } catch (error) {
      logger.warn('Fast background removal failed, using original:', error);
      return imageBuffer;
    }
  }

  /**
   * Extract dominant colors from image buffer
   */
  async extractColorsFromBuffer(buffer) {
    try {
      const { dominant } = await sharp(buffer)
        .resize(100, 100) // Small size for fast processing
        .raw()
        .toBuffer({ resolveWithObject: true });
      
      // Simple color extraction (could be enhanced with more sophisticated algorithms)
      return {
        dominant: '#808080', // Placeholder
        palette: ['#808080', '#666666', '#999999']
      };
    } catch (error) {
      return {
        dominant: '#808080',
        palette: ['#808080']
      };
    }
  }

  /**
   * Generate cache key for result caching
   */
  generateCacheKey(baseLookData, garmentData, options) {
    const keyComponents = [
      baseLookData.id,
      this.hashBuffer(garmentData.optimizedBuffer),
      garmentData.type,
      JSON.stringify(options)
    ];
    
    return `tryon_${keyComponents.join('_').replace(/[^a-zA-Z0-9_]/g, '')}`;
  }

  /**
   * Get cached result if available
   */
  async getCachedResult(cacheKey) {
    try {
      // Try memory cache first (fastest)
      const memoryCache = this.cache.get(cacheKey);
      if (memoryCache && Date.now() - memoryCache.timestamp < 3600000) { // 1 hour
        return memoryCache.data;
      }

      // Try Redis cache
      const redisCache = await cacheService.get(cacheKey);
      if (redisCache) {
        // Store in memory cache for next time
        this.cache.set(cacheKey, {
          data: redisCache,
          timestamp: Date.now()
        });
        return redisCache;
      }

      return null;
    } catch (error) {
      logger.warn('Cache retrieval failed:', error);
      return null;
    }
  }

  /**
   * Cache result for future requests
   */
  async cacheResult(cacheKey, result) {
    try {
      const cacheData = {
        imageUrl: result.publicUrl,
        thumbnailUrl: result.thumbnailUrl,
        confidence: result.confidence,
        metadata: result.metadata,
        generatedAt: Date.now()
      };

      // Store in memory cache
      this.cache.set(cacheKey, {
        data: cacheData,
        timestamp: Date.now()
      });

      // Store in Redis cache (asynchronously)
      cacheService.set(cacheKey, cacheData, 3600).catch(error => {
        logger.warn('Redis cache storage failed:', error);
      });

      return cacheData;
    } catch (error) {
      logger.warn('Result caching failed:', error);
      return result;
    }
  }

  /**
   * Optimized AI processing with parallel execution
   */
  async processWithOptimizedAI(params) {
    const { baseLookData, garmentData, options, renderId } = params;
    
    try {
      // Check if there's already a processing job for similar request
      const processingKey = this.generateCacheKey(baseLookData, garmentData, options);
      const existingProcess = this.processingQueue.get(processingKey);
      
      if (existingProcess) {
        logger.info('Joining existing processing job', { renderId });
        return await existingProcess;
      }

      // Create new processing job
      const processingPromise = this.executeAIProcessing({
        baseLookData,
        garmentData,
        options,
        renderId
      });

      // Store in processing queue
      this.processingQueue.set(processingKey, processingPromise);

      try {
        const result = await processingPromise;
        return result;
      } finally {
        // Clean up processing queue
        this.processingQueue.delete(processingKey);
      }

    } catch (error) {
      logger.error('Optimized AI processing failed:', error);
      throw error;
    }
  }

  /**
   * Execute AI processing with timeout and fallback
   */
  async executeAIProcessing(params) {
    const { baseLookData, garmentData, options, renderId } = params;
    const processingTimeout = 1000; // 1 second timeout for AI processing
    
    try {
      // Use Promise.race for timeout
      const aiResult = await Promise.race([
        this.callAIService(baseLookData, garmentData, options),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('AI processing timeout')), processingTimeout)
        )
      ]);

      return aiResult;
      
    } catch (error) {
      if (error.message.includes('timeout')) {
        logger.warn('AI processing timeout, using fallback', { renderId });
        return await this.generateFallbackResult(baseLookData, garmentData);
      }
      throw error;
    }
  }

  /**
   * Call AI service with optimized parameters
   */
  async callAIService(baseLookData, garmentData, options) {
    // This would call the actual AI service (Replicate, Stability AI, etc.)
    // For demonstration, using a fast mock implementation
    
    const mockProcessingTime = 800; // 800ms simulated AI processing
    await new Promise(resolve => setTimeout(resolve, mockProcessingTime));
    
    return {
      imageBuffer: garmentData.optimizedBuffer, // Mock: return garment image
      confidence: 0.92,
      processingTime: mockProcessingTime,
      metadata: {
        model: 'ultra-fast-v2',
        version: '1.0',
        parameters: options
      }
    };
  }

  /**
   * Generate fallback result for when AI processing fails or times out
   */
  async generateFallbackResult(baseLookData, garmentData) {
    // Simple overlay technique as fallback
    const fallbackBuffer = await sharp(baseLookData.processed_image_url)
      .composite([
        {
          input: garmentData.backgroundRemovedBuffer,
          top: 100,
          left: 100,
          blend: 'over'
        }
      ])
      .webp({ quality: 85 })
      .toBuffer();

    return {
      imageBuffer: fallbackBuffer,
      confidence: 0.75,
      processingTime: 200,
      metadata: {
        model: 'fallback-composite',
        version: '1.0'
      }
    };
  }

  /**
   * Optimize result image and generate variants
   */
  async optimizeResultImage(imageBuffer) {
    try {
      // Generate optimized versions in parallel
      const [fullSize, thumbnail] = await Promise.all([
        // Full-size optimized image
        sharp(imageBuffer)
          .webp({ quality: 90, effort: 1 }) // Low effort for speed
          .toBuffer(),
        
        // Thumbnail
        sharp(imageBuffer)
          .resize(256, 256, { fit: 'contain' })
          .webp({ quality: 80, effort: 1 })
          .toBuffer()
      ]);

      // Upload to storage (could be parallelized further)
      const [fullSizeUrl, thumbnailUrl] = await Promise.all([
        this.uploadToStorage(fullSize, 'full'),
        this.uploadToStorage(thumbnail, 'thumb')
      ]);

      return {
        publicUrl: fullSizeUrl,
        thumbnailUrl,
        size: {
          full: fullSize.length,
          thumbnail: thumbnail.length
        }
      };
      
    } catch (error) {
      logger.error('Image optimization failed:', error);
      throw error;
    }
  }

  /**
   * Upload image to storage with CDN
   */
  async uploadToStorage(buffer, type) {
    const filename = `${uuidv4()}_${type}.webp`;
    const storagePath = `renders/${new Date().toISOString().split('T')[0]}/${filename}`;
    
    const { data, error } = await this.supabase.storage
      .from('renders')
      .upload(storagePath, buffer, {
        contentType: 'image/webp',
        cacheControl: '31536000', // 1 year cache
        upsert: false
      });

    if (error) {
      throw new Error(`Storage upload failed: ${error.message}`);
    }

    return this.supabase.storage
      .from('renders')
      .getPublicUrl(data.path).data.publicUrl;
  }

  /**
   * Generate garment template for preloading
   */
  async generateGarmentTemplate(type) {
    // This would generate optimized templates for different garment types
    return {
      type,
      template: `template_${type}`,
      optimizedMask: null,
      fittingPoints: this.getGarmentFittingPoints(type),
      generatedAt: Date.now()
    };
  }

  /**
   * Get fitting points for different garment types
   */
  getGarmentFittingPoints(type) {
    const fittingPoints = {
      shirt: ['shoulders', 'chest', 'waist'],
      dress: ['shoulders', 'bust', 'waist', 'hips'],
      pants: ['waist', 'hips', 'thighs', 'length'],
      jacket: ['shoulders', 'chest', 'waist', 'sleeve'],
      skirt: ['waist', 'hips', 'length']
    };
    
    return fittingPoints[type] || ['shoulders', 'chest', 'waist'];
  }

  /**
   * Hash buffer for cache key generation
   */
  hashBuffer(buffer) {
    const crypto = require('crypto');
    return crypto.createHash('md5').update(buffer).digest('hex').substring(0, 8);
  }

  /**
   * Performance monitoring and cleanup
   */
  async performMaintenance() {
    const now = Date.now();
    const maxCacheAge = 3600000; // 1 hour
    
    // Clean up memory cache
    for (const [key, value] of this.cache.entries()) {
      if (now - value.timestamp > maxCacheAge) {
        this.cache.delete(key);
      }
    }
    
    // Clean up preloaded assets (refresh every 6 hours)
    for (const [key, value] of this.preloadedAssets.entries()) {
      if (now - value.preloadedAt > 21600000) { // 6 hours
        this.preloadedAssets.delete(key);
      }
    }
    
    logger.info('Ultra-fast try-on service maintenance completed', {
      cacheSize: this.cache.size,
      preloadedAssets: this.preloadedAssets.size
    });
  }

  /**
   * Get service performance metrics
   */
  getPerformanceMetrics() {
    return {
      cacheSize: this.cache.size,
      preloadedAssets: this.preloadedAssets.size,
      activeProcessing: this.processingQueue.size,
      targetProcessingTime: this.targetProcessingTime,
      maxConcurrency: this.maxConcurrentProcessing,
      uptime: process.uptime()
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const metrics = this.getPerformanceMetrics();
      
      return {
        status: 'healthy',
        service: 'ultra-fast-tryon',
        metrics,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

module.exports = new UltraFastTryOnService();
