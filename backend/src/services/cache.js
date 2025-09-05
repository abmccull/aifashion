const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { promisify } = require('util');

/**
 * Advanced Redis Cache Service for Fashion Try-On App
 * Optimized for <100ms API responses and <2s try-on generation
 */
class CacheService {
  constructor() {
    this.redis = null;
    this.connected = false;
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      errors: 0
    };
    
    // Cache key prefixes for organization
    this.prefixes = {
      baseLook: 'bl:',
      garment: 'gr:',
      geminiResponse: 'gm:',
      userSession: 'us:',
      renderResult: 'rr:',
      apiResponse: 'ar:',
      thumbnail: 'th:',
      wardrobe: 'wd:',
      userStats: 'stats:',
      popular: 'pop:',
      trending: 'trend:'
    };
    
    // TTL configurations (in seconds)
    this.ttls = {
      baseLook: 24 * 60 * 60,        // 24 hours
      garment: 7 * 24 * 60 * 60,     // 7 days
      geminiResponse: 60 * 60,       // 1 hour
      userSession: 30 * 60,          // 30 minutes
      renderResult: 12 * 60 * 60,    // 12 hours
      apiResponse: 5 * 60,           // 5 minutes
      thumbnail: 30 * 24 * 60 * 60,  // 30 days
      wardrobe: 60 * 60,             // 1 hour
      userStats: 15 * 60,            // 15 minutes
      popular: 30 * 60,              // 30 minutes
      trending: 10 * 60              // 10 minutes
    };
  }

  /**
   * Initialize Redis connection with clustering and failover support
   */
  async initialize() {
    try {
      const redisConfig = {
        host: config.REDIS.HOST,
        port: config.REDIS.PORT,
        password: config.REDIS.PASSWORD,
        db: config.REDIS.DB,
        retryDelayOnFailover: 100,
        maxRetriesPerRequest: 3,
        lazyConnect: true,
        keepAlive: 30000,
        connectTimeout: 10000,
        commandTimeout: 5000,
        // Enable keyspace notifications for cache warming
        enableOfflineQueue: false
      };

      this.redis = new Redis(redisConfig);
      
      this.redis.on('connect', () => {
        logger.info('Redis connected successfully');
        this.connected = true;
      });
      
      this.redis.on('error', (err) => {
        logger.error('Redis connection error:', err);
        this.connected = false;
        this.stats.errors++;
      });
      
      this.redis.on('close', () => {
        logger.warn('Redis connection closed');
        this.connected = false;
      });
      
      await this.redis.connect();
      
      // Enable keyspace notifications for cache warming
      await this.redis.config('SET', 'notify-keyspace-events', 'KEA');
      
      logger.info('Cache service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize cache service:', error);
      throw error;
    }
  }

  /**
   * Get cached value with automatic deserialization
   */
  async get(key, prefix = '') {
    if (!this.connected) return null;
    
    try {
      const fullKey = `${prefix}${key}`;
      const value = await this.redis.get(fullKey);
      
      if (value === null) {
        this.stats.misses++;
        return null;
      }
      
      this.stats.hits++;
      
      // Try to parse JSON, return raw string if parsing fails
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    } catch (error) {
      logger.error(`Cache get error for key ${key}:`, error);
      this.stats.errors++;
      return null;
    }
  }

  /**
   * Set cached value with automatic serialization and TTL
   */
  async set(key, value, ttl, prefix = '') {
    if (!this.connected) return false;
    
    try {
      const fullKey = `${prefix}${key}`;
      const serializedValue = typeof value === 'string' ? value : JSON.stringify(value);
      
      if (ttl) {
        await this.redis.setex(fullKey, ttl, serializedValue);
      } else {
        await this.redis.set(fullKey, serializedValue);
      }
      
      this.stats.sets++;
      return true;
    } catch (error) {
      logger.error(`Cache set error for key ${key}:`, error);
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Delete cached value
   */
  async delete(key, prefix = '') {
    if (!this.connected) return false;
    
    try {
      const fullKey = `${prefix}${key}`;
      const result = await this.redis.del(fullKey);
      this.stats.deletes++;
      return result > 0;
    } catch (error) {
      logger.error(`Cache delete error for key ${key}:`, error);
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Cache processed base looks with 24hr TTL
   */
  async cacheBaseLook(userId, baseLookId, processedData) {
    const key = `${userId}:${baseLookId}`;
    return await this.set(key, processedData, this.ttls.baseLook, this.prefixes.baseLook);
  }

  async getBaseLook(userId, baseLookId) {
    const key = `${userId}:${baseLookId}`;
    return await this.get(key, this.prefixes.baseLook);
  }

  /**
   * Cache garment processing with 7 day TTL
   */
  async cacheGarment(garmentId, processedData) {
    return await this.set(garmentId, processedData, this.ttls.garment, this.prefixes.garment);
  }

  async getGarment(garmentId) {
    return await this.get(garmentId, this.prefixes.garment);
  }

  /**
   * Cache Gemini API responses with 1hr TTL
   */
  async cacheGeminiResponse(prompt, response) {
    const key = this.hashKey(prompt);
    return await this.set(key, response, this.ttls.geminiResponse, this.prefixes.geminiResponse);
  }

  async getGeminiResponse(prompt) {
    const key = this.hashKey(prompt);
    return await this.get(key, this.prefixes.geminiResponse);
  }

  /**
   * Cache API responses for quick retrieval
   */
  async cacheApiResponse(endpoint, params, response) {
    const key = `${endpoint}:${this.hashKey(JSON.stringify(params))}`;
    return await this.set(key, response, this.ttls.apiResponse, this.prefixes.apiResponse);
  }

  async getApiResponse(endpoint, params) {
    const key = `${endpoint}:${this.hashKey(JSON.stringify(params))}`;
    return await this.get(key, this.prefixes.apiResponse);
  }

  /**
   * Cache user wardrobe data
   */
  async cacheWardrobe(userId, wardrobeData) {
    return await this.set(userId, wardrobeData, this.ttls.wardrobe, this.prefixes.wardrobe);
  }

  async getWardrobe(userId) {
    return await this.get(userId, this.prefixes.wardrobe);
  }

  /**
   * Cache thumbnails with long TTL
   */
  async cacheThumbnail(imageId, thumbnailData) {
    return await this.set(imageId, thumbnailData, this.ttls.thumbnail, this.prefixes.thumbnail);
  }

  async getThumbnail(imageId) {
    return await this.get(imageId, this.prefixes.thumbnail);
  }

  /**
   * Cache render results
   */
  async cacheRenderResult(renderHash, result) {
    return await this.set(renderHash, result, this.ttls.renderResult, this.prefixes.renderResult);
  }

  async getRenderResult(renderHash) {
    return await this.get(renderHash, this.prefixes.renderResult);
  }

  /**
   * Batch operations for efficiency
   */
  async mget(keys, prefix = '') {
    if (!this.connected || !keys.length) return {};
    
    try {
      const fullKeys = keys.map(key => `${prefix}${key}`);
      const values = await this.redis.mget(...fullKeys);
      
      const result = {};
      keys.forEach((key, index) => {
        if (values[index] !== null) {
          try {
            result[key] = JSON.parse(values[index]);
          } catch {
            result[key] = values[index];
          }
        }
      });
      
      return result;
    } catch (error) {
      logger.error('Cache mget error:', error);
      this.stats.errors++;
      return {};
    }
  }

  async mset(keyValuePairs, ttl, prefix = '') {
    if (!this.connected || !keyValuePairs.length) return false;
    
    try {
      const pipeline = this.redis.pipeline();
      
      keyValuePairs.forEach(({ key, value }) => {
        const fullKey = `${prefix}${key}`;
        const serializedValue = typeof value === 'string' ? value : JSON.stringify(value);
        
        if (ttl) {
          pipeline.setex(fullKey, ttl, serializedValue);
        } else {
          pipeline.set(fullKey, serializedValue);
        }
      });
      
      await pipeline.exec();
      this.stats.sets += keyValuePairs.length;
      return true;
    } catch (error) {
      logger.error('Cache mset error:', error);
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Cache warming strategies
   */
  async warmPopularItems() {
    try {
      // This would typically fetch from database
      logger.info('Warming cache with popular items...');
      
      // Example: Warm popular garments
      const popularGarments = await this.getPopularGarments();
      for (const garment of popularGarments) {
        await this.cacheGarment(garment.id, garment);
      }
      
      logger.info(`Warmed ${popularGarments.length} popular garments`);
    } catch (error) {
      logger.error('Cache warming error:', error);
    }
  }

  async warmUserData(userId) {
    try {
      // Warm frequently accessed user data
      const userWardrobe = await this.getUserWardrobe(userId);
      if (userWardrobe) {
        await this.cacheWardrobe(userId, userWardrobe);
      }
      
      const userBaseLooks = await this.getUserBaseLooks(userId);
      for (const baseLook of userBaseLooks) {
        await this.cacheBaseLook(userId, baseLook.id, baseLook);
      }
    } catch (error) {
      logger.error(`Cache warming error for user ${userId}:`, error);
    }
  }

  /**
   * Cache invalidation strategies
   */
  async invalidateUser(userId) {
    const patterns = [
      `${this.prefixes.baseLook}${userId}:*`,
      `${this.prefixes.wardrobe}${userId}`,
      `${this.prefixes.userSession}${userId}`,
      `${this.prefixes.userStats}${userId}`
    ];
    
    for (const pattern of patterns) {
      await this.deletePattern(pattern);
    }
  }

  async invalidateGarment(garmentId) {
    await this.delete(garmentId, this.prefixes.garment);
    // Also invalidate any renders that might use this garment
    await this.deletePattern(`${this.prefixes.renderResult}*${garmentId}*`);
  }

  async invalidateApiCache(endpoint) {
    await this.deletePattern(`${this.prefixes.apiResponse}${endpoint}:*`);
  }

  /**
   * Utility methods
   */
  async deletePattern(pattern) {
    if (!this.connected) return;
    
    try {
      const keys = await this.redis.keys(pattern);
      if (keys.length > 0) {
        await this.redis.del(...keys);
        this.stats.deletes += keys.length;
      }
    } catch (error) {
      logger.error(`Pattern delete error for ${pattern}:`, error);
      this.stats.errors++;
    }
  }

  hashKey(input) {
    const crypto = require('crypto');
    return crypto.createHash('md5').update(input).digest('hex');
  }

  async exists(key, prefix = '') {
    if (!this.connected) return false;
    
    try {
      const fullKey = `${prefix}${key}`;
      return await this.redis.exists(fullKey);
    } catch (error) {
      logger.error(`Cache exists error for key ${key}:`, error);
      return false;
    }
  }

  async ttl(key, prefix = '') {
    if (!this.connected) return -1;
    
    try {
      const fullKey = `${prefix}${key}`;
      return await this.redis.ttl(fullKey);
    } catch (error) {
      logger.error(`Cache TTL error for key ${key}:`, error);
      return -1;
    }
  }

  /**
   * Performance monitoring
   */
  getStats() {
    const hitRate = this.stats.hits + this.stats.misses > 0 
      ? (this.stats.hits / (this.stats.hits + this.stats.misses) * 100).toFixed(2)
      : 0;
      
    return {
      ...this.stats,
      hitRate: `${hitRate}%`,
      connected: this.connected
    };
  }

  resetStats() {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      errors: 0
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const start = Date.now();
      await this.redis.ping();
      const latency = Date.now() - start;
      
      return {
        status: 'healthy',
        connected: this.connected,
        latency: `${latency}ms`,
        stats: this.getStats()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        connected: false,
        error: error.message,
        stats: this.getStats()
      };
    }
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      if (this.redis && this.connected) {
        await this.redis.disconnect();
        this.connected = false;
        logger.info('Cache service shutdown completed');
      }
    } catch (error) {
      logger.error('Cache service shutdown error:', error);
    }
  }

  // Placeholder methods for database operations (would be implemented elsewhere)
  async getPopularGarments() {
    // This would fetch from database
    return [];
  }

  async getUserWardrobe(userId) {
    // This would fetch from database
    return null;
  }

  async getUserBaseLooks(userId) {
    // This would fetch from database
    return [];
  }
}

// Export singleton instance
const cacheService = new CacheService();

module.exports = cacheService;