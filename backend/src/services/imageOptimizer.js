const sharp = require('sharp');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');
const logger = require('../utils/logger');
const cacheService = require('./cache');
const config = require('../config/environment');

/**
 * High-Performance Image Optimization Service
 * Optimized for fashion try-on app with <2s generation times
 */
class ImageOptimizer {
  constructor() {
    this.defaultOptions = {
      // Main image dimensions optimized for fashion try-on
      targetWidth: 1024,
      targetHeight: 1536,
      quality: 85,
      
      // Thumbnail dimensions
      thumbnailWidth: 200,
      thumbnailHeight: 300,
      thumbnailQuality: 75,
      
      // Preview dimensions for quick loading
      previewWidth: 512,
      previewHeight: 768,
      previewQuality: 70,
      
      // WebP settings for modern browsers
      webpQuality: 80,
      webpAlphaQuality: 80,
      
      // AVIF settings for best compression
      avifQuality: 75,
      avifSpeed: 4, // Balance between speed and compression
      
      // Processing settings
      progressive: true,
      optimizeScans: true,
      mozjpeg: true,
      
      // Cache TTL for processed images
      cacheTtl: 30 * 24 * 60 * 60 // 30 days
    };
    
    // Supported formats for output
    this.supportedFormats = ['jpeg', 'webp', 'avif', 'png'];
    
    // CDN configuration
    this.cdnConfig = {
      baseUrl: process.env.CDN_BASE_URL || '',
      enabled: !!process.env.CDN_BASE_URL,
      regions: ['us-east-1', 'eu-west-1', 'ap-southeast-1'],
      cacheTtl: 31536000 // 1 year for CDN caching
    };
    
    // Processing queues for different priorities
    this.processingQueues = {
      high: [], // Real-time user uploads
      medium: [], // Background processing
      low: [] // Batch optimization
    };
    
    this.isProcessing = false;
    this.processingStats = {
      processed: 0,
      errors: 0,
      totalSaved: 0,
      avgProcessingTime: 0
    };
  }

  /**
   * Main entry point for image optimization
   */
  async optimizeImage(inputBuffer, options = {}) {
    const startTime = Date.now();
    const opts = { ...this.defaultOptions, ...options };
    
    try {
      // Validate input
      if (!Buffer.isBuffer(inputBuffer)) {
        throw new Error('Input must be a Buffer');
      }
      
      // Create image hash for caching
      const imageHash = this.createHash(inputBuffer);
      
      // Check cache first
      const cacheKey = `${imageHash}_${JSON.stringify(opts)}`;
      const cached = await cacheService.get(cacheKey, 'img:');
      if (cached) {
        logger.debug(`Image served from cache: ${cacheKey}`);
        return cached;
      }
      
      // Get image metadata
      const metadata = await this.getImageMetadata(inputBuffer);
      
      // Optimize for the target format
      const results = await this.processImageMultiFormat(inputBuffer, metadata, opts);
      
      // Cache the results
      await cacheService.set(cacheKey, results, opts.cacheTtl, 'img:');
      
      // Update stats
      const processingTime = Date.now() - startTime;
      this.updateStats(processingTime, results);
      
      logger.info(`Image optimized in ${processingTime}ms, formats: ${Object.keys(results).join(', ')}`);
      
      return results;
    } catch (error) {
      this.processingStats.errors++;
      logger.error('Image optimization failed:', error);
      throw error;
    }
  }

  /**
   * Process image into multiple optimized formats
   */
  async processImageMultiFormat(inputBuffer, metadata, options) {
    const results = {
      original: {
        width: metadata.width,
        height: metadata.height,
        format: metadata.format,
        size: inputBuffer.length
      },
      formats: {}
    };

    // Calculate optimal dimensions maintaining aspect ratio
    const dimensions = this.calculateDimensions(
      metadata.width, 
      metadata.height, 
      options.targetWidth, 
      options.targetHeight
    );

    // Generate main image in multiple formats
    const formats = ['jpeg', 'webp'];
    if (options.includeAvif) {
      formats.push('avif');
    }

    for (const format of formats) {
      try {
        const processed = await this.processFormat(inputBuffer, format, {
          ...options,
          ...dimensions
        });
        
        results.formats[format] = {
          buffer: processed.buffer,
          size: processed.buffer.length,
          width: processed.info.width,
          height: processed.info.height,
          compressionRatio: (inputBuffer.length / processed.buffer.length).toFixed(2),
          url: this.generateCdnUrl(processed.hash, format, 'main')
        };
      } catch (error) {
        logger.warn(`Failed to process ${format} format:`, error);
      }
    }

    // Generate thumbnails
    results.thumbnails = await this.generateThumbnails(inputBuffer, options);
    
    // Generate progressive preview
    results.preview = await this.generatePreview(inputBuffer, options);
    
    return results;
  }

  /**
   * Process image for specific format
   */
  async processFormat(inputBuffer, format, options) {
    let pipeline = sharp(inputBuffer)
      .resize(options.width, options.height, {
        fit: 'inside',
        withoutEnlargement: true,
        kernel: sharp.kernel.lanczos3
      });

    // Apply format-specific optimizations
    switch (format) {
      case 'jpeg':
        pipeline = pipeline.jpeg({
          quality: options.quality,
          progressive: options.progressive,
          mozjpeg: options.mozjpeg,
          optimizeScans: options.optimizeScans,
          trellisQuantisation: true,
          overshootDeringing: true
        });
        break;
        
      case 'webp':
        pipeline = pipeline.webp({
          quality: options.webpQuality,
          alphaQuality: options.webpAlphaQuality,
          lossless: false,
          nearLossless: false,
          smartSubsample: true,
          effort: 6
        });
        break;
        
      case 'avif':
        pipeline = pipeline.avif({
          quality: options.avifQuality,
          speed: options.avifSpeed,
          chromaSubsampling: '4:2:0'
        });
        break;
        
      case 'png':
        pipeline = pipeline.png({
          quality: options.quality,
          progressive: true,
          compressionLevel: 9,
          adaptiveFiltering: true,
          palette: true
        });
        break;
        
      default:
        throw new Error(`Unsupported format: ${format}`);
    }

    const { data: buffer, info } = await pipeline.toBuffer({ resolveWithObject: true });
    const hash = this.createHash(buffer);
    
    return { buffer, info, hash };
  }

  /**
   * Generate optimized thumbnails
   */
  async generateThumbnails(inputBuffer, options) {
    const thumbnails = {};
    
    // Standard thumbnail
    const thumb = await sharp(inputBuffer)
      .resize(options.thumbnailWidth, options.thumbnailHeight, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({
        quality: options.thumbnailQuality,
        progressive: true
      })
      .toBuffer();
    
    thumbnails.standard = {
      buffer: thumb,
      size: thumb.length,
      width: options.thumbnailWidth,
      height: options.thumbnailHeight,
      url: this.generateCdnUrl(this.createHash(thumb), 'jpeg', 'thumb')
    };
    
    // WebP thumbnail for modern browsers
    const thumbWebp = await sharp(inputBuffer)
      .resize(options.thumbnailWidth, options.thumbnailHeight, {
        fit: 'cover',
        position: 'center'
      })
      .webp({
        quality: options.thumbnailQuality,
        effort: 6
      })
      .toBuffer();
    
    thumbnails.webp = {
      buffer: thumbWebp,
      size: thumbWebp.length,
      width: options.thumbnailWidth,
      height: options.thumbnailHeight,
      url: this.generateCdnUrl(this.createHash(thumbWebp), 'webp', 'thumb')
    };
    
    // Micro thumbnail for instant loading (64x96)
    const micro = await sharp(inputBuffer)
      .resize(64, 96, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({
        quality: 60,
        progressive: false
      })
      .blur(0.5) // Slight blur for better compression
      .toBuffer();
    
    thumbnails.micro = {
      buffer: micro,
      size: micro.length,
      width: 64,
      height: 96,
      url: this.generateCdnUrl(this.createHash(micro), 'jpeg', 'micro')
    };
    
    return thumbnails;
  }

  /**
   * Generate progressive preview image
   */
  async generatePreview(inputBuffer, options) {
    const preview = await sharp(inputBuffer)
      .resize(options.previewWidth, options.previewHeight, {
        fit: 'inside',
        withoutEnlargement: true
      })
      .jpeg({
        quality: options.previewQuality,
        progressive: true
      })
      .toBuffer();
    
    return {
      buffer: preview,
      size: preview.length,
      width: options.previewWidth,
      height: options.previewHeight,
      url: this.generateCdnUrl(this.createHash(preview), 'jpeg', 'preview')
    };
  }

  /**
   * Optimize image for fashion try-on specific requirements
   */
  async optimizeForTryOn(inputBuffer, options = {}) {
    const tryOnOptions = {
      ...this.defaultOptions,
      ...options,
      // Try-on specific optimizations
      targetWidth: 1024,
      targetHeight: 1536,
      quality: 90, // Higher quality for try-on accuracy
      includeAvif: true,
      preserveMetadata: false // Remove EXIF for privacy
    };
    
    const results = await this.optimizeImage(inputBuffer, tryOnOptions);
    
    // Add try-on specific processing
    results.processed = await this.enhanceForAI(inputBuffer, tryOnOptions);
    
    return results;
  }

  /**
   * Enhance image for AI processing
   */
  async enhanceForAI(inputBuffer, options) {
    // Apply AI-friendly enhancements
    const enhanced = await sharp(inputBuffer)
      .resize(options.targetWidth, options.targetHeight, {
        fit: 'inside',
        withoutEnlargement: true,
        kernel: sharp.kernel.lanczos3
      })
      .normalize() // Normalize contrast and brightness
      .sharpen({
        sigma: 1.0,
        flat: 1.0,
        jagged: 2.0
      })
      .removeAlpha() // Remove alpha channel for consistency
      .jpeg({
        quality: 95,
        progressive: false, // Non-progressive for faster AI processing
        chromaSubsampling: '4:4:4' // Full chroma sampling for AI accuracy
      })
      .toBuffer();
    
    return {
      buffer: enhanced,
      size: enhanced.length,
      optimizedForAI: true,
      url: this.generateCdnUrl(this.createHash(enhanced), 'jpeg', 'ai')
    };
  }

  /**
   * Batch process multiple images with priority queue
   */
  async batchOptimize(images, priority = 'medium', options = {}) {
    const results = [];
    
    for (const image of images) {
      try {
        const result = await this.optimizeImage(image.buffer, {
          ...options,
          ...image.options
        });
        results.push({
          id: image.id,
          success: true,
          result
        });
      } catch (error) {
        results.push({
          id: image.id,
          success: false,
          error: error.message
        });
      }
    }
    
    return results;
  }

  /**
   * Generate responsive image set
   */
  async generateResponsiveSet(inputBuffer, breakpoints = [320, 640, 768, 1024, 1536]) {
    const responsiveSet = {};
    const metadata = await this.getImageMetadata(inputBuffer);
    
    for (const width of breakpoints) {
      const height = Math.round((width / metadata.width) * metadata.height);
      
      try {
        const resized = await sharp(inputBuffer)
          .resize(width, height, {
            fit: 'inside',
            withoutEnlargement: true
          })
          .jpeg({
            quality: this.getQualityForSize(width),
            progressive: true
          })
          .toBuffer();
        
        responsiveSet[`${width}w`] = {
          buffer: resized,
          size: resized.length,
          width,
          height,
          url: this.generateCdnUrl(this.createHash(resized), 'jpeg', `${width}w`)
        };
      } catch (error) {
        logger.warn(`Failed to generate ${width}w variant:`, error);
      }
    }
    
    return responsiveSet;
  }

  /**
   * Utility methods
   */
  async getImageMetadata(inputBuffer) {
    const metadata = await sharp(inputBuffer).metadata();
    return {
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
      space: metadata.space,
      channels: metadata.channels,
      density: metadata.density,
      hasAlpha: metadata.hasAlpha,
      hasProfile: metadata.hasProfile
    };
  }

  calculateDimensions(originalWidth, originalHeight, targetWidth, targetHeight) {
    const aspectRatio = originalWidth / originalHeight;
    const targetAspectRatio = targetWidth / targetHeight;
    
    let width, height;
    
    if (aspectRatio > targetAspectRatio) {
      width = targetWidth;
      height = Math.round(targetWidth / aspectRatio);
    } else {
      height = targetHeight;
      width = Math.round(targetHeight * aspectRatio);
    }
    
    return { width, height };
  }

  createHash(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex').substring(0, 16);
  }

  getQualityForSize(width) {
    if (width <= 320) return 70;
    if (width <= 640) return 75;
    if (width <= 768) return 80;
    if (width <= 1024) return 85;
    return 90;
  }

  generateCdnUrl(hash, format, variant) {
    if (!this.cdnConfig.enabled) {
      return null;
    }
    
    return `${this.cdnConfig.baseUrl}/${variant}/${hash}.${format}`;
  }

  updateStats(processingTime, results) {
    this.processingStats.processed++;
    this.processingStats.avgProcessingTime = 
      (this.processingStats.avgProcessingTime * (this.processingStats.processed - 1) + processingTime) / 
      this.processingStats.processed;
    
    // Calculate total bytes saved
    const originalSize = results.original.size;
    const optimizedSizes = Object.values(results.formats).map(f => f.size);
    const bestOptimizedSize = Math.min(...optimizedSizes);
    this.processingStats.totalSaved += (originalSize - bestOptimizedSize);
  }

  getStats() {
    return {
      ...this.processingStats,
      hitRate: this.processingStats.processed > 0 ? 
        ((this.processingStats.processed - this.processingStats.errors) / this.processingStats.processed * 100).toFixed(2) + '%' : '0%',
      avgSavings: this.processingStats.processed > 0 ? 
        (this.processingStats.totalSaved / this.processingStats.processed / 1024).toFixed(2) + 'KB' : '0KB'
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      // Test processing with a small test image
      const testBuffer = await sharp({
        create: {
          width: 100,
          height: 100,
          channels: 3,
          background: { r: 255, g: 255, b: 255 }
        }
      }).jpeg().toBuffer();
      
      const start = Date.now();
      await this.optimizeImage(testBuffer, { quality: 80 });
      const latency = Date.now() - start;
      
      return {
        status: 'healthy',
        latency: `${latency}ms`,
        cdnEnabled: this.cdnConfig.enabled,
        stats: this.getStats()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        stats: this.getStats()
      };
    }
  }

  /**
   * Memory cleanup
   */
  async cleanup() {
    // Clear processing queues
    this.processingQueues.high = [];
    this.processingQueues.medium = [];
    this.processingQueues.low = [];
    
    // Force garbage collection if available
    if (global.gc) {
      global.gc();
    }
    
    logger.info('Image optimizer cleanup completed');
  }
}

// Export singleton instance
const imageOptimizer = new ImageOptimizer();

module.exports = imageOptimizer;