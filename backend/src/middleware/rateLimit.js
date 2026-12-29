const rateLimit = require('express-rate-limit');
const slowDown = require('express-slow-down');
let RedisStore;
try {
  RedisStore = require('rate-limit-redis');
} catch (error) {
  RedisStore = null;
}
const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');

class RateLimitMiddleware {
  constructor() {
    this.redis = null;
    this.isRedisAvailable = false;
    this.initializeRedis();
  }

  /**
   * Initialize Redis connection for distributed rate limiting
   */
  async initializeRedis() {
    try {
      if (process.env.NODE_ENV === 'test') {
        this.isRedisAvailable = false;
        return;
      }

      if (config.REDIS?.HOST || config.REDIS?.URL) {
        const redisOptions = config.REDIS.URL ? 
          config.REDIS.URL : 
          {
            host: config.REDIS.HOST,
            port: config.REDIS.PORT,
            password: config.REDIS.PASSWORD,
            db: config.REDIS.DB || 1, // Use different DB for rate limiting
          };
        
        this.redis = new Redis(redisOptions, {
          retryStrategy: (times) => {
            const delay = Math.min(times * 50, 2000);
            return delay;
          },
          reconnectOnError: (err) => {
            const targetError = 'READONLY';
            if (err.message.includes(targetError)) {
              // Only reconnect when the error contains "READONLY"
              return true;
            }
            return false;
          },
          maxRetriesPerRequest: 3,
          enableReadyCheck: true,
          lazyConnect: false,
          keyPrefix: 'rl:',
          connectionName: 'rate-limiter'
        });

        this.redis.on('connect', () => {
          this.isRedisAvailable = true;
          logger.info('Redis rate limit store connected');
        });

        this.redis.on('ready', () => {
          this.isRedisAvailable = true;
          logger.info('Redis rate limit store ready');
        });

        this.redis.on('error', (error) => {
          // Don't set isRedisAvailable to false immediately - let retry strategy handle it
          logger.error('Redis rate limit store error (will retry):', error.message);
        });

        this.redis.on('close', () => {
          this.isRedisAvailable = false;
          logger.warn('Redis rate limit store connection closed');
        });

        // Test the connection
        await this.redis.ping();
        this.isRedisAvailable = true;
      } else {
        logger.warn('Redis not configured, using memory store for rate limiting');
        this.isRedisAvailable = false;
      }
    } catch (error) {
      logger.error('Failed to initialize Redis for rate limiting, falling back to memory store:', error.message);
      this.isRedisAvailable = false;
      // Don't throw - gracefully fallback to memory store
    }
  }

  /**
   * Get Redis store for rate limiting (fallback to memory if Redis unavailable)
   */
  getStore() {
    if (this.isRedisAvailable && this.redis && RedisStore) {
      return new RedisStore({
        sendCommand: (...args) => this.redis.call(...args),
      });
    }
    return undefined; // Use default memory store
  }

  /**
   * Global rate limiting for all API requests
   */
  global(options = {}) {
    const {
      windowMs = 15 * 60 * 1000, // 15 minutes
      max = 1000, // requests per window
      message = 'Too many requests from this IP, please try again later.'
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max: (req) => {
        // Higher limits for authenticated premium users
        if (req.user?.subscription_status === 'active') return max * 2;
        if (req.user) return Math.floor(max * 1.5);
        return max;
      },
      message: {
        error: message,
        code: 'RATE_LIMIT_EXCEEDED'
      },
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => {
        // Skip rate limiting for health checks
        return req.path === '/health';
      },
      handler: (req, res, options) => {
        logger.warn('Global rate limit exceeded', {
          ip: req.ip,
          userAgent: req.get('User-Agent'),
          path: req.path,
          user: req.user?.id
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * Strict rate limiting for sensitive endpoints
   */
  strict(options = {}) {
    const {
      windowMs = 5 * 60 * 1000, // 5 minutes
      max = 10, // requests per window
      message = 'Too many requests to sensitive endpoint'
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      message: {
        error: message,
        code: 'RATE_LIMIT_EXCEEDED_STRICT'
      },
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, options) => {
        logger.error('Strict rate limit exceeded', {
          ip: req.ip,
          userAgent: req.get('User-Agent'),
          path: req.path,
          user: req.user?.id
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * Authentication attempts rate limiting
   */
  auth(options = {}) {
    const {
      windowMs = 15 * 60 * 1000, // 15 minutes
      max = 5, // attempts per window
      skipSuccessfulRequests = true
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      skipSuccessfulRequests,
      keyGenerator: (req) => {
        // Rate limit by IP and email/username combination
        const identifier = req.body?.email || req.body?.username || '';
        return `auth:${req.ip}:${identifier}`;
      },
      message: {
        error: 'Too many authentication attempts, please try again later.',
        code: 'AUTH_RATE_LIMIT_EXCEEDED'
      },
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, options) => {
        logger.error('Auth rate limit exceeded', {
          ip: req.ip,
          identifier: req.body?.email || req.body?.username || 'unknown',
          userAgent: req.get('User-Agent')
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * User-specific rate limiting
   */
  perUser(options = {}) {
    const {
      windowMs = 60 * 60 * 1000, // 1 hour
      max = (req) => {
        // Different limits based on subscription status
        if (req.user?.subscription_status === 'active') return 1000;
        return 100;
      }
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      keyGenerator: (req) => {
        return req.user?.id || req.ip;
      },
      message: {
        error: 'User request limit exceeded',
        code: 'USER_RATE_LIMIT_EXCEEDED'
      },
      standardHeaders: true,
      legacyHeaders: false,
      skip: (req) => {
        return !req.user; // Skip if user not authenticated
      },
      handler: (req, res, options) => {
        logger.warn('User rate limit exceeded', {
          userId: req.user?.id,
          ip: req.ip,
          path: req.path
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * Resource-specific rate limiting (e.g., render requests)
   */
  perResource(resourceType, options = {}) {
    const {
      windowMs = 24 * 60 * 60 * 1000, // 24 hours
      max = (req) => {
        // Different limits based on subscription and resource type
        if (req.user?.subscription_status === 'active') {
          return resourceType === 'render' ? 1000 : 500;
        }
        return resourceType === 'render' ? 10 : 50;
      }
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      keyGenerator: (req) => {
        const userId = req.user?.id || req.ip;
        return `${resourceType}:${userId}`;
      },
      message: {
        error: `Daily ${resourceType} limit exceeded`,
        code: 'RESOURCE_LIMIT_EXCEEDED'
      },
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, options) => {
        logger.warn(`${resourceType} rate limit exceeded`, {
          userId: req.user?.id,
          ip: req.ip,
          resourceType
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000),
          resourceType,
          upgradeMessage: req.user?.subscription_status !== 'active' ? 
            'Upgrade to premium for higher limits' : undefined
        });
      }
    });
  }

  /**
   * Speed limiting (slow down responses instead of blocking)
   */
  speedLimit(options = {}) {
    const {
      windowMs = 15 * 60 * 1000, // 15 minutes
      delayAfter = 100, // Allow 100 requests per windowMs without delay
      delayMs = 500, // Add 500ms delay per request after delayAfter
      maxDelayMs = 5000 // Maximum delay of 5 seconds
    } = options;

    return slowDown({
      store: this.getStore(),
      windowMs,
      delayAfter,
      delayMs,
      maxDelayMs,
      skipFailedRequests: false,
      skipSuccessfulRequests: false,
      onLimitReached: (req, res, options) => {
        logger.warn('Speed limit activated', {
          ip: req.ip,
          path: req.path,
          user: req.user?.id
        });
      }
    });
  }

  /**
   * File upload rate limiting
   */
  fileUpload(options = {}) {
    const {
      windowMs = 60 * 60 * 1000, // 1 hour
      max = (req) => {
        if (req.user?.subscription_status === 'active') return 100;
        return 20;
      }
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      keyGenerator: (req) => {
        return `upload:${req.user?.id || req.ip}`;
      },
      message: {
        error: 'File upload limit exceeded',
        code: 'UPLOAD_LIMIT_EXCEEDED'
      },
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, options) => {
        logger.warn('File upload rate limit exceeded', {
          userId: req.user?.id,
          ip: req.ip,
          fileSize: req.file?.size || req.files?.length
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * API key rate limiting (for external API usage)
   */
  apiKey(options = {}) {
    const {
      windowMs = 60 * 60 * 1000, // 1 hour
      max = 10000 // High limit for API keys
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      keyGenerator: (req) => {
        const apiKey = req.headers['x-api-key'] || req.query.api_key;
        return `apikey:${apiKey}`;
      },
      message: {
        error: 'API key rate limit exceeded',
        code: 'API_KEY_LIMIT_EXCEEDED'
      },
      skip: (req) => {
        // Only apply to requests with API keys
        return !req.headers['x-api-key'] && !req.query.api_key;
      },
      handler: (req, res, options) => {
        logger.warn('API key rate limit exceeded', {
          apiKey: req.headers['x-api-key'] || req.query.api_key,
          ip: req.ip
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * WebSocket connection rate limiting
   */
  websocket(options = {}) {
    const {
      windowMs = 60 * 1000, // 1 minute
      max = 10 // connections per minute
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      keyGenerator: (req) => {
        return `ws:${req.ip}`;
      },
      message: {
        error: 'WebSocket connection limit exceeded',
        code: 'WS_LIMIT_EXCEEDED'
      },
      handler: (req, res, options) => {
        logger.warn('WebSocket rate limit exceeded', {
          ip: req.ip,
          userAgent: req.get('User-Agent')
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * Custom rate limiter factory
   */
  custom(keyGenerator, options = {}) {
    const {
      windowMs = 15 * 60 * 1000,
      max = 100,
      message = 'Rate limit exceeded'
    } = options;

    return rateLimit({
      store: this.getStore(),
      windowMs,
      max,
      keyGenerator,
      message: {
        error: message,
        code: 'CUSTOM_RATE_LIMIT_EXCEEDED'
      },
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, options) => {
        logger.warn('Custom rate limit exceeded', {
          key: keyGenerator(req),
          ip: req.ip,
          path: req.path
        });
        
        res.status(options.statusCode).json({
          error: options.message.error,
          code: options.message.code,
          retryAfter: Math.round(options.windowMs / 1000)
        });
      }
    });
  }

  /**
   * Get current rate limit status for a key
   */
  async getStatus(key, windowMs = 15 * 60 * 1000) {
    if (!this.isRedisAvailable) {
      return { requests: 0, resetTime: Date.now() + windowMs };
    }

    try {
      const current = await this.redis.get(`rl:${key}`);
      const ttl = await this.redis.ttl(`rl:${key}`);
      
      return {
        requests: parseInt(current) || 0,
        resetTime: Date.now() + (ttl * 1000)
      };
    } catch (error) {
      logger.error('Failed to get rate limit status:', error);
      return { requests: 0, resetTime: Date.now() + windowMs };
    }
  }

  /**
   * Reset rate limit for a specific key (admin function)
   */
  async reset(key) {
    if (!this.isRedisAvailable) {
      return false;
    }

    try {
      const deleted = await this.redis.del(`rl:${key}`);
      logger.info(`Rate limit reset for key: ${key}`, { deleted: deleted > 0 });
      return deleted > 0;
    } catch (error) {
      logger.error('Failed to reset rate limit:', error);
      return false;
    }
  }

  /**
   * Health check for rate limiting system
   */
  async healthCheck() {
    const health = {
      status: 'healthy',
      redis: this.isRedisAvailable ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString()
    };

    if (!this.isRedisAvailable) {
      health.status = 'degraded';
      health.fallback = 'memory_store';
    }

    try {
      if (this.redis && this.isRedisAvailable) {
        await this.redis.ping();
        health.redis = 'connected';
      }
    } catch (error) {
      health.status = 'degraded';
      health.redis = 'error';
      health.error = error.message;
    }

    return health;
  }

  /**
   * Close Redis connection
   */
  async close() {
    if (this.redis) {
      await this.redis.disconnect();
      this.isRedisAvailable = false;
      logger.info('Rate limit Redis connection closed');
    }
  }
}

// Export singleton instance
module.exports = new RateLimitMiddleware();