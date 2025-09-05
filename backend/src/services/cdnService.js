const axios = require('axios');
const sharp = require('sharp');
const config = require('../config/environment');
const logger = require('../utils/logger');
const cacheService = require('./cache');
const { createClient } = require('@supabase/supabase-js');

/**
 * Global CDN Service for Ultra-Fast Asset Delivery
 * Implements multi-tier caching, edge optimization, and intelligent routing
 */
class CDNService {
  constructor() {
    this.supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);
    this.cdnConfig = {
      provider: process.env.CDN_PROVIDER || 'cloudflare', // cloudflare, aws, fastly
      baseUrl: process.env.CDN_BASE_URL || '',
      apiKey: process.env.CDN_API_KEY || '',
      zoneId: process.env.CDN_ZONE_ID || '',
      purgeKey: process.env.CDN_PURGE_KEY || ''
    };
    
    // Edge locations for optimal routing
    this.edgeLocations = new Map([
      ['us-east', { url: 'https://us-east.cdn.nanobana.app', priority: 1 }],
      ['us-west', { url: 'https://us-west.cdn.nanobana.app', priority: 1 }],
      ['eu-central', { url: 'https://eu.cdn.nanobana.app', priority: 1 }],
      ['asia-pacific', { url: 'https://apac.cdn.nanobana.app', priority: 1 }]
    ]);
    
    // Image optimization presets
    this.imagePresets = {
      thumbnail: { width: 256, height: 256, quality: 80 },
      mobile: { width: 512, height: 512, quality: 85 },
      desktop: { width: 1024, height: 1024, quality: 90 },
      hd: { width: 2048, height: 2048, quality: 95 }
    };
    
    // Cache configuration
    this.cacheSettings = {
      images: { ttl: 31536000, public: true }, // 1 year
      renders: { ttl: 2592000, public: true }, // 30 days
      assets: { ttl: 86400, public: true }, // 1 day
      api: { ttl: 300, public: false } // 5 minutes
    };
    
    this.isInitialized = false;
    this.initialize();
  }

  /**
   * Initialize CDN service with provider configuration
   */
  async initialize() {
    if (this.isInitialized) return;
    
    try {
      // Initialize CDN provider
      switch (this.cdnConfig.provider) {
        case 'cloudflare':
          await this.initializeCloudflare();
          break;
        case 'aws':
          await this.initializeAWS();
          break;
        case 'fastly':
          await this.initializeFastly();
          break;
        default:
          logger.warn('No CDN provider configured, using fallback');
      }
      
      // Test edge locations
      await this.testEdgeLocations();
      
      this.isInitialized = true;
      logger.info('CDN service initialized successfully', {
        provider: this.cdnConfig.provider,
        edgeLocations: this.edgeLocations.size
      });
      
    } catch (error) {
      logger.error('CDN service initialization failed:', error);
      // Continue with fallback mode
      this.isInitialized = true;
    }
  }

  /**
   * Initialize Cloudflare CDN
   */
  async initializeCloudflare() {
    if (!this.cdnConfig.apiKey || !this.cdnConfig.zoneId) {
      throw new Error('Cloudflare CDN credentials not configured');
    }
    
    try {
      // Test Cloudflare API connectivity
      const response = await axios.get(
        `https://api.cloudflare.com/client/v4/zones/${this.cdnConfig.zoneId}`,
        {
          headers: {
            'Authorization': `Bearer ${this.cdnConfig.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );
      
      if (response.data.success) {
        logger.info('Cloudflare CDN connected successfully');
        return true;
      }
      
    } catch (error) {
      logger.error('Cloudflare CDN connection failed:', error.message);
      throw error;
    }
  }

  /**
   * Initialize AWS CloudFront
   */
  async initializeAWS() {
    // AWS SDK initialization would go here
    logger.info('AWS CloudFront CDN initialized (placeholder)');
  }

  /**
   * Initialize Fastly CDN
   */
  async initializeFastly() {
    // Fastly API initialization would go here
    logger.info('Fastly CDN initialized (placeholder)');
  }

  /**
   * Test edge location connectivity and latency
   */
  async testEdgeLocations() {
    const testPromises = Array.from(this.edgeLocations.entries()).map(async ([location, config]) => {
      try {
        const startTime = Date.now();
        await axios.head(config.url + '/health', { timeout: 5000 });
        const latency = Date.now() - startTime;
        
        this.edgeLocations.set(location, {
          ...config,
          latency,
          status: 'healthy',
          lastChecked: Date.now()
        });
        
        return { location, latency, status: 'healthy' };
      } catch (error) {
        this.edgeLocations.set(location, {
          ...config,
          status: 'unhealthy',
          lastChecked: Date.now()
        });
        
        return { location, status: 'unhealthy', error: error.message };
      }
    });
    
    const results = await Promise.allSettled(testPromises);
    logger.info('Edge location test completed', {
      results: results.map(r => r.status === 'fulfilled' ? r.value : r.reason)
    });
  }

  /**
   * Upload and optimize image for CDN delivery
   */
  async uploadImageToCDN(imageBuffer, options = {}) {
    const {
      type = 'renders',
      filename = null,
      generateVariants = true,
      optimization = 'auto'
    } = options;
    
    try {
      const imageId = filename || this.generateImageId();
      const variants = {};
      
      if (generateVariants) {
        // Generate multiple variants for different devices/use cases
        const variantPromises = Object.entries(this.imagePresets).map(async ([preset, config]) => {
          const optimizedBuffer = await this.optimizeImage(imageBuffer, config, optimization);
          const url = await this.uploadToStorage(optimizedBuffer, `${type}/${preset}/${imageId}.webp`);
          return [preset, url];
        });
        
        const variantResults = await Promise.all(variantPromises);
        variantResults.forEach(([preset, url]) => {
          variants[preset] = url;
        });
      } else {
        // Upload single optimized version
        const optimizedBuffer = await this.optimizeImage(imageBuffer, this.imagePresets.desktop, optimization);
        variants.original = await this.uploadToStorage(optimizedBuffer, `${type}/${imageId}.webp`);
      }
      
      // Cache URLs for fast retrieval
      const cacheKey = `cdn_urls_${imageId}`;
      await cacheService.set(cacheKey, variants, this.cacheSettings[type].ttl);
      
      logger.info('Image uploaded to CDN', {
        imageId,
        variants: Object.keys(variants),
        type
      });
      
      return {
        imageId,
        variants,
        cdnUrls: this.addCDNHeaders(variants)
      };
      
    } catch (error) {
      logger.error('CDN image upload failed:', error);
      throw error;
    }
  }

  /**
   * Optimize image based on preset and optimization level
   */
  async optimizeImage(buffer, preset, optimization = 'auto') {
    try {
      let sharpInstance = sharp(buffer)
        .resize(preset.width, preset.height, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 0 }
        });
      
      // Apply optimization based on level
      switch (optimization) {
        case 'aggressive':
          return await sharpInstance
            .webp({ quality: preset.quality - 10, effort: 6 })
            .toBuffer();
            
        case 'balanced':
          return await sharpInstance
            .webp({ quality: preset.quality, effort: 4 })
            .toBuffer();
            
        case 'quality':
          return await sharpInstance
            .webp({ quality: preset.quality + 5, effort: 6 })
            .toBuffer();
            
        case 'auto':
        default:
          // Determine optimal settings based on image characteristics
          const metadata = await sharp(buffer).metadata();
          const hasTransparency = metadata.hasAlpha;
          const isPhoto = metadata.channels >= 3;
          
          if (hasTransparency) {
            return await sharpInstance
              .png({ quality: preset.quality, effort: 4 })
              .toBuffer();
          } else if (isPhoto) {
            return await sharpInstance
              .webp({ quality: preset.quality, effort: 4 })
              .toBuffer();
          } else {
            return await sharpInstance
              .webp({ quality: preset.quality + 10, effort: 6 })
              .toBuffer();
          }
      }
      
    } catch (error) {
      logger.error('Image optimization failed:', error);
      // Return original buffer as fallback
      return buffer;
    }
  }

  /**
   * Upload optimized image to storage with CDN configuration
   */
  async uploadToStorage(buffer, path) {
    try {
      const { data, error } = await this.supabase.storage
        .from('cdn-assets')
        .upload(path, buffer, {
          contentType: this.getContentType(path),
          cacheControl: `public, max-age=${this.cacheSettings.images.ttl}, immutable`,
          upsert: true
        });
      
      if (error) {
        throw new Error(`Storage upload failed: ${error.message}`);
      }
      
      const publicUrl = this.supabase.storage
        .from('cdn-assets')
        .getPublicUrl(data.path).data.publicUrl;
      
      // Add CDN-specific headers and routing
      return this.wrapWithCDN(publicUrl, path);
      
    } catch (error) {
      logger.error('Storage upload failed:', error);
      throw error;
    }
  }

  /**
   * Wrap URL with CDN routing and optimization parameters
   */
  wrapWithCDN(originalUrl, path) {
    if (!this.cdnConfig.baseUrl) {
      return originalUrl;
    }
    
    // Use CDN base URL with optimization parameters
    const cdnUrl = `${this.cdnConfig.baseUrl}/${path}`;
    
    // Add CDN-specific optimization parameters
    const params = new URLSearchParams({
      auto: 'format,compress',
      quality: '85',
      dpr: '1.0'
    });
    
    return `${cdnUrl}?${params.toString()}`;
  }

  /**
   * Get optimal CDN endpoint based on client location
   */
  getOptimalCDNEndpoint(clientLocation = 'us-east') {
    // Simple geolocation routing (would be enhanced with actual GeoIP)
    const locationMappings = {
      'us': 'us-east',
      'ca': 'us-east',
      'eu': 'eu-central',
      'asia': 'asia-pacific',
      'au': 'asia-pacific'
    };
    
    const mappedLocation = locationMappings[clientLocation] || 'us-east';
    const endpoint = this.edgeLocations.get(mappedLocation);
    
    if (endpoint && endpoint.status === 'healthy') {
      return endpoint.url;
    }
    
    // Fallback to fastest healthy endpoint
    const healthyEndpoints = Array.from(this.edgeLocations.values())
      .filter(e => e.status === 'healthy' && e.latency)
      .sort((a, b) => a.latency - b.latency);
    
    return healthyEndpoints.length > 0 ? healthyEndpoints[0].url : this.cdnConfig.baseUrl;
  }

  /**
   * Add CDN-specific headers for optimization
   */
  addCDNHeaders(urls) {
    const cdnUrls = {};
    
    for (const [variant, url] of Object.entries(urls)) {
      cdnUrls[variant] = {
        url,
        headers: {
          'Cache-Control': `public, max-age=${this.cacheSettings.images.ttl}, immutable`,
          'Vary': 'Accept, Accept-Encoding',
          'X-Content-Type-Options': 'nosniff',
          'Access-Control-Allow-Origin': '*'
        }
      };
    }
    
    return cdnUrls;
  }

  /**
   * Purge CDN cache for specific URLs
   */
  async purgeCDNCache(urls) {
    if (!Array.isArray(urls)) {
      urls = [urls];
    }
    
    try {
      switch (this.cdnConfig.provider) {
        case 'cloudflare':
          return await this.purgeCloudflareCache(urls);
        case 'aws':
          return await this.purgeAWSCache(urls);
        case 'fastly':
          return await this.purgeFastlyCache(urls);
        default:
          logger.warn('Cache purge not implemented for provider:', this.cdnConfig.provider);
          return true;
      }
    } catch (error) {
      logger.error('CDN cache purge failed:', error);
      return false;
    }
  }

  /**
   * Purge Cloudflare cache
   */
  async purgeCloudflareCache(urls) {
    try {
      const response = await axios.post(
        `https://api.cloudflare.com/client/v4/zones/${this.cdnConfig.zoneId}/purge_cache`,
        {
          files: urls
        },
        {
          headers: {
            'Authorization': `Bearer ${this.cdnConfig.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );
      
      if (response.data.success) {
        logger.info('Cloudflare cache purged', { urls: urls.length });
        return true;
      } else {
        logger.error('Cloudflare cache purge failed:', response.data.errors);
        return false;
      }
    } catch (error) {
      logger.error('Cloudflare cache purge error:', error);
      return false;
    }
  }

  /**
   * Intelligent image preloading based on user patterns
   */
  async preloadImagesForUser(userId, baseLocation = 'us-east') {
    try {
      // Get user's most used base looks and garments
      const [recentBaseLooks, popularGarments] = await Promise.all([
        this.getUserRecentBaseLooks(userId, 5),
        this.getPopularGarments(10)
      ]);
      
      const optimalEndpoint = this.getOptimalCDNEndpoint(baseLocation);
      
      // Preload images to user's nearest edge location
      const preloadPromises = [];
      
      // Preload base look thumbnails
      recentBaseLooks.forEach(baseLook => {
        if (baseLook.thumbnail_url) {
          preloadPromises.push(
            this.preloadToEdge(baseLook.thumbnail_url, optimalEndpoint)
          );
        }
      });
      
      // Preload popular garment images
      popularGarments.forEach(garment => {
        if (garment.thumbnail_url) {
          preloadPromises.push(
            this.preloadToEdge(garment.thumbnail_url, optimalEndpoint)
          );
        }
      });
      
      const results = await Promise.allSettled(preloadPromises);
      const successful = results.filter(r => r.status === 'fulfilled').length;
      
      logger.info('Image preloading completed', {
        userId,
        total: preloadPromises.length,
        successful,
        endpoint: optimalEndpoint
      });
      
      return { total: preloadPromises.length, successful };
      
    } catch (error) {
      logger.error('Image preloading failed:', error);
      return { total: 0, successful: 0 };
    }
  }

  /**
   * Preload specific image to edge location
   */
  async preloadToEdge(imageUrl, edgeEndpoint) {
    try {
      // Make a HEAD request to warm up the cache
      await axios.head(imageUrl, {
        timeout: 5000,
        headers: {
          'X-Preload': 'true',
          'X-Edge-Location': edgeEndpoint
        }
      });
      
      return true;
    } catch (error) {
      logger.debug('Preload failed for:', imageUrl, error.message);
      return false;
    }
  }

  /**
   * Get user's recent base looks for preloading
   */
  async getUserRecentBaseLooks(userId, limit = 5) {
    try {
      const { data, error } = await this.supabase
        .from('base_looks')
        .select('id, thumbnail_url')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(limit);
      
      return data || [];
    } catch (error) {
      logger.error('Failed to get user base looks:', error);
      return [];
    }
  }

  /**
   * Get popular garments for preloading
   */
  async getPopularGarments(limit = 10) {
    try {
      // This would query a garments table or use analytics data
      // For now, return empty array as placeholder
      return [];
    } catch (error) {
      logger.error('Failed to get popular garments:', error);
      return [];
    }
  }

  /**
   * Generate unique image ID
   */
  generateImageId() {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `${timestamp}_${random}`;
  }

  /**
   * Get content type from file path
   */
  getContentType(path) {
    const extension = path.split('.').pop().toLowerCase();
    const contentTypes = {
      'webp': 'image/webp',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'svg': 'image/svg+xml'
    };
    
    return contentTypes[extension] || 'application/octet-stream';
  }

  /**
   * Get CDN performance metrics
   */
  async getPerformanceMetrics() {
    const metrics = {
      provider: this.cdnConfig.provider,
      edgeLocations: {},
      cacheSettings: this.cacheSettings,
      timestamp: new Date().toISOString()
    };
    
    // Collect edge location metrics
    for (const [location, config] of this.edgeLocations.entries()) {
      metrics.edgeLocations[location] = {
        status: config.status,
        latency: config.latency || null,
        lastChecked: config.lastChecked || null
      };
    }
    
    return metrics;
  }

  /**
   * Health check for CDN service
   */
  async healthCheck() {
    try {
      await this.testEdgeLocations();
      const metrics = await this.getPerformanceMetrics();
      
      const healthyLocations = Object.values(metrics.edgeLocations)
        .filter(loc => loc.status === 'healthy').length;
      
      return {
        status: healthyLocations > 0 ? 'healthy' : 'degraded',
        provider: this.cdnConfig.provider,
        healthyEdgeLocations: healthyLocations,
        totalEdgeLocations: Object.keys(metrics.edgeLocations).length,
        metrics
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

module.exports = new CDNService();
