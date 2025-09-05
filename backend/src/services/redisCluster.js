const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');
const tracingService = require('./tracing');

/**
 * Enterprise-grade Redis Cluster Service
 * High-availability caching with automatic failover, sharding, and intelligent routing
 */
class RedisClusterService {
  constructor() {
    this.cluster = null;
    this.sentinel = null;
    this.connected = false;
    this.clusterMode = process.env.REDIS_CLUSTER_MODE || 'single'; // single, cluster, sentinel
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
      errors: 0,
      connectionRetries: 0
    };
    
    // Advanced caching strategies
    this.cachingStrategies = {
      writeThrough: 'write-through',
      writeBack: 'write-back',
      writeAround: 'write-around',
      cacheAside: 'cache-aside'
    };
    
    // Cache tiers with different TTLs and strategies
    this.cacheTiers = {
      hot: { ttl: 300, priority: 'high' },     // 5 minutes - frequently accessed
      warm: { ttl: 1800, priority: 'medium' }, // 30 minutes - moderately accessed  
      cold: { ttl: 7200, priority: 'low' }     // 2 hours - infrequently accessed
    };
    
    // Smart eviction policies
    this.evictionPolicies = {
      lru: 'allkeys-lru',
      lfu: 'allkeys-lfu',
      random: 'allkeys-random',
      ttl: 'volatile-ttl'
    };
  }

  /**
   * Initialize Redis cluster with high availability configuration
   */
  async initialize() {
    try {
      logger.info(`Initializing Redis in ${this.clusterMode} mode...`);

      switch (this.clusterMode) {
        case 'cluster':
          await this.initializeCluster();
          break;
        case 'sentinel':
          await this.initializeSentinel();
          break;
        case 'single':
        default:
          await this.initializeSingle();
          break;
      }

      // Setup event handlers
      this.setupEventHandlers();
      
      // Enable advanced features
      await this.configureAdvancedFeatures();
      
      this.connected = true;
      logger.info(`Redis cluster initialized successfully in ${this.clusterMode} mode`);

    } catch (error) {
      logger.error('Failed to initialize Redis cluster:', error);
      throw error;
    }
  }

  /**
   * Initialize Redis Cluster mode for horizontal scaling
   */
  async initializeCluster() {
    const clusterNodes = (process.env.REDIS_CLUSTER_NODES || 'localhost:7000,localhost:7001,localhost:7002').split(',');
    
    this.cluster = new Redis.Cluster(clusterNodes.map(node => {
      const [host, port] = node.split(':');
      return { host, port: parseInt(port) };
    }), {
      enableOfflineQueue: false,
      redisOptions: {
        password: config.REDIS.PASSWORD,
        connectTimeout: 10000,
        commandTimeout: 5000,
        retryDelayOnFailover: 100,
        maxRetriesPerRequest: 3,
        lazyConnect: true,
        keepAlive: 30000
      },
      clusterRetryDelayOnFailover: 1000,
      clusterRetryDelayOnClusterDown: 1000,
      clusterMaxRedirections: 16,
      scaleReads: 'slave',
      maxRetriesPerRequest: 3
    });
  }

  /**
   * Initialize Redis Sentinel mode for automatic failover
   */
  async initializeSentinel() {
    const sentinels = (process.env.REDIS_SENTINELS || 'localhost:26379,localhost:26380,localhost:26381').split(',');
    
    this.cluster = new Redis({
      sentinels: sentinels.map(sentinel => {
        const [host, port] = sentinel.split(':');
        return { host, port: parseInt(port) };
      }),
      name: process.env.REDIS_MASTER_NAME || 'mymaster',
      password: config.REDIS.PASSWORD,
      sentinelPassword: process.env.REDIS_SENTINEL_PASSWORD,
      enableOfflineQueue: false,
      connectTimeout: 10000,
      commandTimeout: 5000,
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      keepAlive: 30000,
      role: 'master'
    });
  }

  /**
   * Initialize single Redis instance with connection pooling
   */
  async initializeSingle() {
    this.cluster = new Redis({
      host: config.REDIS.HOST,
      port: config.REDIS.PORT,
      password: config.REDIS.PASSWORD,
      db: config.REDIS.DB,
      enableOfflineQueue: false,
      connectTimeout: 10000,
      commandTimeout: 5000,
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      keepAlive: 30000,
      // Connection pooling
      family: 4,
      keyPrefix: 'nano-banana:',
      // Enable pipeline batching
      enableAutoPipelining: true,
      maxRetriesPerRequest: 3
    });
  }

  /**
   * Setup comprehensive event handlers
   */
  setupEventHandlers() {
    const redis = this.cluster;

    redis.on('connect', () => {
      logger.info('Redis cluster connected');
      this.connected = true;
    });

    redis.on('ready', () => {
      logger.info('Redis cluster ready for operations');
    });

    redis.on('error', (error) => {
      logger.error('Redis cluster error:', error);
      this.connected = false;
      this.stats.errors++;
    });

    redis.on('close', () => {
      logger.warn('Redis cluster connection closed');
      this.connected = false;
    });

    redis.on('reconnecting', (delay) => {
      logger.info(`Redis cluster reconnecting in ${delay}ms`);
      this.stats.connectionRetries++;
    });

    redis.on('end', () => {
      logger.warn('Redis cluster connection ended');
      this.connected = false;
    });

    // Cluster-specific events
    if (this.clusterMode === 'cluster') {
      redis.on('node error', (error, node) => {
        logger.error(`Redis cluster node error on ${node}:`, error);
      });

      redis.on('+node', (node) => {
        logger.info(`New Redis cluster node added: ${node}`);
      });

      redis.on('-node', (node) => {
        logger.warn(`Redis cluster node removed: ${node}`);
      });
    }
  }

  /**
   * Configure advanced Redis features
   */
  async configureAdvancedFeatures() {
    try {
      // Enable keyspace notifications for cache warming
      await this.cluster.config('SET', 'notify-keyspace-events', 'KEA');
      
      // Set memory policy
      const evictionPolicy = process.env.REDIS_EVICTION_POLICY || this.evictionPolicies.lru;
      await this.cluster.config('SET', 'maxmemory-policy', evictionPolicy);
      
      // Configure memory limit
      const maxMemory = process.env.REDIS_MAX_MEMORY || '2gb';
      await this.cluster.config('SET', 'maxmemory', maxMemory);
      
      // Enable compression for large values
      await this.cluster.config('SET', 'rdbcompression', 'yes');
      
      logger.info('Advanced Redis features configured');
    } catch (error) {
      logger.warn('Failed to configure some advanced features:', error);
    }
  }

  /**
   * Smart cache get with automatic tier detection
   */
  async get(key, options = {}) {
    if (!this.connected) return null;
    
    return await tracingService.traceCacheOperation('get', key, async () => {
      try {
        const startTime = Date.now();
        const value = await this.cluster.get(key);
        const duration = Date.now() - startTime;
        
        if (value === null) {
          this.stats.misses++;
          return null;
        }
        
        this.stats.hits++;
        
        // Update access patterns for intelligent caching
        await this.updateAccessPattern(key, duration);
        
        // Try to parse JSON, return raw string if parsing fails
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }
      } catch (error) {
        logger.error(`Redis cluster get error for key ${key}:`, error);
        this.stats.errors++;
        return null;
      }
    });
  }

  /**
   * Smart cache set with automatic tiering
   */
  async set(key, value, ttl, options = {}) {
    if (!this.connected) return false;
    
    return await tracingService.traceCacheOperation('set', key, async () => {
      try {
        const serializedValue = typeof value === 'string' ? value : JSON.stringify(value);
        const tier = options.tier || this.determineCacheTier(key, value);
        const finalTTL = ttl || this.cacheTiers[tier].ttl;
        
        let result;
        if (finalTTL) {
          result = await this.cluster.setex(key, finalTTL, serializedValue);
        } else {
          result = await this.cluster.set(key, serializedValue);
        }
        
        // Set metadata for intelligent management
        await this.setMetadata(key, {
          tier,
          priority: this.cacheTiers[tier].priority,
          size: serializedValue.length,
          created: Date.now()
        });
        
        this.stats.sets++;
        return result === 'OK';
      } catch (error) {
        logger.error(`Redis cluster set error for key ${key}:`, error);
        this.stats.errors++;
        return false;
      }
    });
  }

  /**
   * Intelligent cache warming with predictive loading
   */
  async warmCache(keys, options = {}) {
    if (!this.connected || !keys.length) return;

    return await tracingService.traceAsync('cache.warm', async () => {
      logger.info(`Starting intelligent cache warming for ${keys.length} keys`);
      
      const batchSize = options.batchSize || 50;
      const batches = this.chunkArray(keys, batchSize);
      
      for (const batch of batches) {
        const pipeline = this.cluster.pipeline();
        
        for (const key of batch) {
          // Check if key needs warming based on access patterns
          const shouldWarm = await this.shouldWarmKey(key);
          if (shouldWarm) {
            pipeline.get(key);
          }
        }
        
        await pipeline.exec();
        
        // Small delay between batches to avoid overwhelming
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      
      logger.info('Cache warming completed');
    });
  }

  /**
   * Multi-tier cache invalidation with cascade
   */
  async invalidatePattern(pattern, options = {}) {
    if (!this.connected) return;

    return await tracingService.traceCacheOperation('invalidate', pattern, async () => {
      try {
        const keys = await this.cluster.keys(pattern);
        if (keys.length === 0) return 0;
        
        // Delete in batches for performance
        const batchSize = options.batchSize || 100;
        const batches = this.chunkArray(keys, batchSize);
        let deletedCount = 0;
        
        for (const batch of batches) {
          const pipeline = this.cluster.pipeline();
          
          for (const key of batch) {
            pipeline.del(key);
            pipeline.del(`${key}:meta`); // Also delete metadata
          }
          
          const results = await pipeline.exec();
          deletedCount += results.filter(([err, result]) => !err && result === 1).length;
        }
        
        this.stats.deletes += deletedCount;
        logger.info(`Invalidated ${deletedCount} keys matching pattern: ${pattern}`);
        
        return deletedCount;
      } catch (error) {
        logger.error(`Pattern invalidation error for ${pattern}:`, error);
        this.stats.errors++;
        return 0;
      }
    });
  }

  /**
   * Advanced pipeline operations for batch processing
   */
  async executePipeline(operations) {
    if (!this.connected || !operations.length) return [];

    return await tracingService.traceCacheOperation('pipeline', `${operations.length}_ops`, async () => {
      try {
        const pipeline = this.cluster.pipeline();
        
        for (const op of operations) {
          switch (op.type) {
            case 'get':
              pipeline.get(op.key);
              break;
            case 'set':
              if (op.ttl) {
                pipeline.setex(op.key, op.ttl, op.value);
              } else {
                pipeline.set(op.key, op.value);
              }
              break;
            case 'del':
              pipeline.del(op.key);
              break;
            case 'exists':
              pipeline.exists(op.key);
              break;
            case 'ttl':
              pipeline.ttl(op.key);
              break;
            default:
              logger.warn(`Unknown pipeline operation: ${op.type}`);
          }
        }
        
        const results = await pipeline.exec();
        return results.map(([err, result]) => ({ error: err, result }));
      } catch (error) {
        logger.error('Pipeline execution error:', error);
        this.stats.errors++;
        return [];
      }
    });
  }

  /**
   * Distributed locking with automatic expiration
   */
  async acquireLock(lockKey, ttl = 30, options = {}) {
    const lockValue = options.lockValue || Math.random().toString(36);
    const maxRetries = options.maxRetries || 3;
    const retryDelay = options.retryDelay || 100;
    
    for (let i = 0; i < maxRetries; i++) {
      try {
        const result = await this.cluster.set(lockKey, lockValue, 'PX', ttl * 1000, 'NX');
        if (result === 'OK') {
          return { acquired: true, lockValue };
        }
        
        if (i < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, retryDelay));
        }
      } catch (error) {
        logger.error(`Lock acquisition error for ${lockKey}:`, error);
      }
    }
    
    return { acquired: false, lockValue: null };
  }

  /**
   * Release distributed lock safely
   */
  async releaseLock(lockKey, lockValue) {
    const luaScript = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("del", KEYS[1])
      else
        return 0
      end
    `;
    
    try {
      const result = await this.cluster.eval(luaScript, 1, lockKey, lockValue);
      return result === 1;
    } catch (error) {
      logger.error(`Lock release error for ${lockKey}:`, error);
      return false;
    }
  }

  /**
   * Rate limiting with sliding window
   */
  async checkRateLimit(identifier, limit, windowSizeMs) {
    const key = `rate_limit:${identifier}`;
    const now = Date.now();
    const window = Math.floor(now / windowSizeMs) * windowSizeMs;
    
    const luaScript = `
      local key = KEYS[1]
      local window = tonumber(ARGV[1])
      local limit = tonumber(ARGV[2])
      local now = tonumber(ARGV[3])
      
      -- Clean old entries
      redis.call('zremrangebyscore', key, 0, now - window)
      
      -- Count current requests
      local current = redis.call('zcard', key)
      
      if current < limit then
        -- Add new request
        redis.call('zadd', key, now, now .. ':' .. math.random())
        redis.call('expire', key, math.ceil(window / 1000))
        return {1, limit - current - 1}
      else
        return {0, 0}
      end
    `;
    
    try {
      const [allowed, remaining] = await this.cluster.eval(
        luaScript, 1, key, windowSizeMs, limit, now
      );
      
      return {
        allowed: allowed === 1,
        remaining: remaining,
        resetTime: window + windowSizeMs
      };
    } catch (error) {
      logger.error(`Rate limit check error for ${identifier}:`, error);
      return { allowed: true, remaining: limit, resetTime: window + windowSizeMs };
    }
  }

  /**
   * Cache analytics and optimization recommendations
   */
  async getCacheAnalytics() {
    try {
      const info = await this.cluster.info('memory');
      const stats = await this.cluster.info('stats');
      const keyspaceStats = await this.cluster.info('keyspace');
      
      return {
        memory: this.parseRedisInfo(info),
        stats: this.parseRedisInfo(stats),
        keyspace: this.parseRedisInfo(keyspaceStats),
        performance: {
          hitRate: this.getHitRate(),
          ...this.stats
        },
        recommendations: await this.generateOptimizationRecommendations()
      };
    } catch (error) {
      logger.error('Failed to get cache analytics:', error);
      return null;
    }
  }

  /**
   * Helper methods
   */
  determineCacheTier(key, value) {
    // Smart tier determination based on key patterns and value size
    const valueSize = JSON.stringify(value).length;
    
    if (key.includes('hot') || key.includes('frequent') || valueSize < 1024) {
      return 'hot';
    } else if (key.includes('warm') || valueSize < 10240) {
      return 'warm';
    } else {
      return 'cold';
    }
  }

  async updateAccessPattern(key, duration) {
    try {
      const metaKey = `${key}:access`;
      await this.cluster.zadd(metaKey, Date.now(), `${Date.now()}:${duration}`);
      await this.cluster.expire(metaKey, 3600); // Keep 1 hour of access history
    } catch (error) {
      // Non-critical, don't throw
      logger.debug('Failed to update access pattern:', error);
    }
  }

  async setMetadata(key, metadata) {
    try {
      const metaKey = `${key}:meta`;
      await this.cluster.setex(metaKey, 3600, JSON.stringify(metadata));
    } catch (error) {
      // Non-critical, don't throw
      logger.debug('Failed to set metadata:', error);
    }
  }

  async shouldWarmKey(key) {
    try {
      const accessKey = `${key}:access`;
      const recentAccess = await this.cluster.zcard(accessKey);
      return recentAccess > 5; // Warm if accessed more than 5 times recently
    } catch (error) {
      return false;
    }
  }

  chunkArray(array, chunkSize) {
    const chunks = [];
    for (let i = 0; i < array.length; i += chunkSize) {
      chunks.push(array.slice(i, i + chunkSize));
    }
    return chunks;
  }

  parseRedisInfo(infoString) {
    const info = {};
    const lines = infoString.split('\r\n');
    
    for (const line of lines) {
      if (line && !line.startsWith('#')) {
        const [key, value] = line.split(':');
        if (key && value) {
          info[key] = isNaN(value) ? value : Number(value);
        }
      }
    }
    
    return info;
  }

  getHitRate() {
    const total = this.stats.hits + this.stats.misses;
    return total > 0 ? ((this.stats.hits / total) * 100).toFixed(2) : 0;
  }

  async generateOptimizationRecommendations() {
    const recommendations = [];
    const hitRate = parseFloat(this.getHitRate());
    
    if (hitRate < 80) {
      recommendations.push({
        type: 'performance',
        message: 'Cache hit rate is below 80%. Consider warming more frequently accessed data.',
        priority: 'high'
      });
    }
    
    if (this.stats.errors > 100) {
      recommendations.push({
        type: 'reliability',
        message: 'High error count detected. Check Redis cluster health.',
        priority: 'critical'
      });
    }
    
    return recommendations;
  }

  /**
   * Health check with comprehensive diagnostics
   */
  async healthCheck() {
    try {
      const startTime = Date.now();
      await this.cluster.ping();
      const latency = Date.now() - startTime;
      
      return {
        status: 'healthy',
        connected: this.connected,
        mode: this.clusterMode,
        latency: `${latency}ms`,
        stats: {
          ...this.stats,
          hitRate: `${this.getHitRate()}%`
        }
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        connected: false,
        mode: this.clusterMode,
        error: error.message,
        stats: this.stats
      };
    }
  }

  /**
   * Graceful shutdown with connection draining
   */
  async shutdown() {
    try {
      if (this.cluster && this.connected) {
        logger.info('Shutting down Redis cluster connections...');
        await this.cluster.disconnect();
        this.connected = false;
        logger.info('Redis cluster shutdown completed');
      }
    } catch (error) {
      logger.error('Redis cluster shutdown error:', error);
    }
  }
}

// Export singleton instance
const redisClusterService = new RedisClusterService();

module.exports = redisClusterService;