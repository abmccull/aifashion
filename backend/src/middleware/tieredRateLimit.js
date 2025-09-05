const rateLimit = require('express-rate-limit');
const RedisStore = require('rate-limit-redis');
const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');
const monitoringService = require('../services/monitoringService');
const tracingService = require('../services/tracing');

/**
 * Enterprise Tiered Rate Limiting System
 * Subscription-based rate limiting with intelligent scaling and burst protection
 */
class TieredRateLimitService {
  constructor() {
    this.redis = null;
    this.rateLimiters = new Map();
    this.userTierCache = new Map();
    
    // Rate limit configurations by subscription tier
    this.tierConfigs = {
      free: {
        requests: 100,          // requests per window
        windowMs: 3600000,      // 1 hour
        burstRequests: 10,      // burst allowance
        burstWindowMs: 60000,   // 1 minute
        concurrentRequests: 2,  // max concurrent requests
        dailyLimit: 1000,       // daily limit
        features: {
          tryOn: { requests: 10, windowMs: 3600000 },      // 10 try-ons per hour
          upload: { requests: 50, windowMs: 3600000 },     // 50 uploads per hour
          analytics: { requests: 0, windowMs: 3600000 }    // No analytics access
        }
      },
      premium: {
        requests: 500,
        windowMs: 3600000,      // 1 hour
        burstRequests: 50,
        burstWindowMs: 60000,
        concurrentRequests: 5,
        dailyLimit: 10000,
        features: {
          tryOn: { requests: 100, windowMs: 3600000 },     // 100 try-ons per hour
          upload: { requests: 200, windowMs: 3600000 },    // 200 uploads per hour
          analytics: { requests: 50, windowMs: 3600000 }   // 50 analytics requests per hour
        }
      },
      pro: {
        requests: 2000,
        windowMs: 3600000,
        burstRequests: 200,
        burstWindowMs: 60000,
        concurrentRequests: 10,
        dailyLimit: 50000,
        features: {
          tryOn: { requests: 500, windowMs: 3600000 },     // 500 try-ons per hour
          upload: { requests: 1000, windowMs: 3600000 },   // 1000 uploads per hour
          analytics: { requests: 200, windowMs: 3600000 }  // 200 analytics requests per hour
        }
      },
      enterprise: {
        requests: 10000,
        windowMs: 3600000,
        burstRequests: 1000,
        burstWindowMs: 60000,
        concurrentRequests: 50,
        dailyLimit: 500000,
        features: {
          tryOn: { requests: 5000, windowMs: 3600000 },    // 5000 try-ons per hour
          upload: { requests: 10000, windowMs: 3600000 },  // 10000 uploads per hour
          analytics: { requests: 2000, windowMs: 3600000 } // 2000 analytics requests per hour
        }
      }
    };
    
    // Rate limit bypass rules
    this.bypassRules = {
      healthChecks: ['/health', '/api/health', '/metrics'],
      internal: ['127.0.0.1', '::1'],
      whitelistedIPs: (process.env.RATE_LIMIT_WHITELIST || '').split(',').filter(Boolean)
    };

    // Dynamic scaling factors
    this.scalingFactors = {
      timeOfDay: this.getTimeOfDayScaling(),
      systemLoad: 1.0,
      errorRate: 1.0
    };
  }

  /**
   * Initialize the rate limiting service
   */
  async initialize() {
    try {
      logger.info('Initializing Tiered Rate Limiting Service...');

      // Initialize Redis connection for distributed rate limiting
      this.redis = new Redis({
        host: config.REDIS.HOST,
        port: config.REDIS.PORT,
        password: config.REDIS.PASSWORD,
        db: config.REDIS.DB + 2, // Use separate DB for rate limiting
        keyPrefix: 'rl:',
        maxRetriesPerRequest: 3,
        retryDelayOnFailover: 100,
        enableOfflineQueue: false,
        lazyConnect: true
      });

      // Initialize rate limiters for each tier
      await this.initializeRateLimiters();

      // Start monitoring and scaling
      this.startDynamicScaling();

      logger.info('Tiered Rate Limiting Service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize rate limiting service:', error);
      throw error;
    }
  }

  /**
   * Initialize rate limiters for all tiers and features
   */
  async initializeRateLimiters() {
    for (const [tier, config] of Object.entries(this.tierConfigs)) {
      // General API rate limiter
      this.rateLimiters.set(`${tier}_general`, this.createRateLimiter({
        windowMs: config.windowMs,
        max: config.requests,
        message: this.createRateLimitMessage(tier, 'general', config),
        standardHeaders: true,
        legacyHeaders: false,
        store: new RedisStore({
          client: this.redis,
          prefix: `general_${tier}:`
        }),
        keyGenerator: (req) => this.generateKey(req, tier, 'general'),
        skip: (req) => this.shouldSkipRateLimit(req),
        onLimitReached: (req, res, options) => {
          this.handleRateLimitReached(req, res, tier, 'general');
        }
      }));

      // Burst protection limiter
      this.rateLimiters.set(`${tier}_burst`, this.createRateLimiter({
        windowMs: config.burstWindowMs,
        max: config.burstRequests,
        message: this.createRateLimitMessage(tier, 'burst', config),
        standardHeaders: true,
        legacyHeaders: false,
        store: new RedisStore({
          client: this.redis,
          prefix: `burst_${tier}:`
        }),
        keyGenerator: (req) => this.generateKey(req, tier, 'burst'),
        skip: (req) => this.shouldSkipRateLimit(req)
      }));

      // Daily limit tracker
      this.rateLimiters.set(`${tier}_daily`, this.createRateLimiter({
        windowMs: 24 * 60 * 60 * 1000, // 24 hours
        max: config.dailyLimit,
        message: this.createRateLimitMessage(tier, 'daily', config),
        standardHeaders: true,
        legacyHeaders: false,
        store: new RedisStore({
          client: this.redis,
          prefix: `daily_${tier}:`
        }),
        keyGenerator: (req) => this.generateKey(req, tier, 'daily'),
        skip: (req) => this.shouldSkipRateLimit(req)
      }));

      // Feature-specific rate limiters
      for (const [feature, featureConfig] of Object.entries(config.features)) {
        if (featureConfig.requests > 0) {
          this.rateLimiters.set(`${tier}_${feature}`, this.createRateLimiter({
            windowMs: featureConfig.windowMs,
            max: featureConfig.requests,
            message: this.createRateLimitMessage(tier, feature, featureConfig),
            standardHeaders: true,
            legacyHeaders: false,
            store: new RedisStore({
              client: this.redis,
              prefix: `${feature}_${tier}:`
            }),
            keyGenerator: (req) => this.generateKey(req, tier, feature),
            skip: (req) => this.shouldSkipRateLimit(req) || !this.isFeatureRequest(req, feature)
          }));
        }
      }
    }
  }

  /**
   * Create rate limiter with custom configuration
   */
  createRateLimiter(options) {
    return rateLimit({
      ...options,
      handler: (req, res, next) => {
        const retryAfter = Math.round(options.windowMs / 1000) || 3600;
        
        // Add custom headers
        res.setHeader('Retry-After', retryAfter);
        res.setHeader('X-RateLimit-Tier', req.userTier || 'unknown');
        res.setHeader('X-RateLimit-Type', options.limitType || 'general');
        
        // Record metrics
        monitoringService.recordSecurityEvent('rate_limit_exceeded', 'medium', 'rate_limiter');
        
        // Add tracing
        tracingService.addEvent('rate_limit_exceeded', {
          user_tier: req.userTier,
          limit_type: options.limitType,
          ip: req.ip,
          endpoint: req.path
        });

        res.status(429).json({
          error: 'Too Many Requests',
          message: options.message || 'Rate limit exceeded',
          retryAfter,
          limit: options.max,
          remaining: 0,
          resetTime: new Date(Date.now() + options.windowMs).toISOString(),
          upgradeInfo: this.getUpgradeInfo(req.userTier || 'free'),
          code: 'RATE_LIMIT_EXCEEDED'
        });
      }
    });
  }

  /**
   * Main middleware factory
   */
  getMiddleware(limitType = 'general') {
    return async (req, res, next) => {
      try {
        // Determine user tier
        const userTier = await this.getUserTier(req);
        req.userTier = userTier;

        // Skip rate limiting if conditions met
        if (this.shouldSkipRateLimit(req)) {
          return next();
        }

        // Apply dynamic scaling
        await this.applyDynamicScaling(req, userTier);

        // Apply rate limits in order of priority
        const limiters = this.getLimitersForRequest(req, userTier, limitType);
        
        // Apply each limiter
        for (const limiter of limiters) {
          await new Promise((resolve, reject) => {
            limiter(req, res, (error) => {
              if (error) reject(error);
              else resolve();
            });
          });
        }

        // Track concurrent requests
        await this.trackConcurrentRequest(req, userTier);

        next();
      } catch (error) {
        if (error.statusCode === 429) {
          // Rate limit exceeded, already handled by limiter
          return;
        }
        
        logger.error('Rate limiting error:', error);
        next(); // Continue on rate limiting errors to avoid blocking service
      }
    };
  }

  /**
   * Get user tier from request
   */
  async getUserTier(req) {
    // Check cached tier first
    const userId = req.user?.id;
    if (userId && this.userTierCache.has(userId)) {
      const cached = this.userTierCache.get(userId);
      if (Date.now() - cached.timestamp < 300000) { // 5 minute cache
        return cached.tier;
      }
    }

    // Determine tier from various sources
    let tier = 'free'; // default

    if (req.user?.subscription_tier) {
      tier = req.user.subscription_tier;
    } else if (req.headers['x-subscription-tier']) {
      tier = req.headers['x-subscription-tier'];
    } else if (req.headers['x-api-key']) {
      tier = await this.getTierFromApiKey(req.headers['x-api-key']);
    }

    // Validate tier
    if (!this.tierConfigs[tier]) {
      tier = 'free';
    }

    // Cache the result
    if (userId) {
      this.userTierCache.set(userId, {
        tier,
        timestamp: Date.now()
      });
    }

    return tier;
  }

  /**
   * Get tier from API key (placeholder implementation)
   */
  async getTierFromApiKey(apiKey) {
    // This would typically query a database
    // For now, return default
    return 'free';
  }

  /**
   * Generate rate limit key
   */
  generateKey(req, tier, limitType) {
    const userId = req.user?.id;
    const ip = req.ip;
    
    // Use user ID if authenticated, otherwise IP
    const identifier = userId || ip;
    
    return `${tier}_${limitType}_${identifier}`;
  }

  /**
   * Check if request should skip rate limiting
   */
  shouldSkipRateLimit(req) {
    // Skip health checks
    if (this.bypassRules.healthChecks.includes(req.path)) {
      return true;
    }

    // Skip internal requests
    if (this.bypassRules.internal.includes(req.ip)) {
      return true;
    }

    // Skip whitelisted IPs
    if (this.bypassRules.whitelistedIPs.includes(req.ip)) {
      return true;
    }

    // Skip if rate limiting is disabled
    if (process.env.RATE_LIMIT_DISABLED === 'true') {
      return true;
    }

    return false;
  }

  /**
   * Check if request is for a specific feature
   */
  isFeatureRequest(req, feature) {
    const path = req.path.toLowerCase();
    
    switch (feature) {
      case 'tryOn':
        return path.includes('/tryon') || path.includes('/render');
      case 'upload':
        return req.method === 'POST' && (path.includes('/upload') || path.includes('/images'));
      case 'analytics':
        return path.includes('/analytics') || path.includes('/metrics') || path.includes('/stats');
      default:
        return false;
    }
  }

  /**
   * Get appropriate limiters for request
   */
  getLimitersForRequest(req, userTier, limitType) {
    const limiters = [];
    
    // Always apply daily limit first
    const dailyLimiter = this.rateLimiters.get(`${userTier}_daily`);
    if (dailyLimiter) limiters.push(dailyLimiter);
    
    // Apply general or specific limit type
    if (limitType === 'general') {
      const generalLimiter = this.rateLimiters.get(`${userTier}_general`);
      const burstLimiter = this.rateLimiters.get(`${userTier}_burst`);
      
      if (burstLimiter) limiters.push(burstLimiter);
      if (generalLimiter) limiters.push(generalLimiter);
    } else {
      const specificLimiter = this.rateLimiters.get(`${userTier}_${limitType}`);
      if (specificLimiter) limiters.push(specificLimiter);
    }
    
    return limiters;
  }

  /**
   * Track concurrent requests
   */
  async trackConcurrentRequest(req, userTier) {
    const userId = req.user?.id;
    if (!userId) return;

    const config = this.tierConfigs[userTier];
    const key = `concurrent:${userId}`;
    
    try {
      const current = await this.redis.incr(key);
      await this.redis.expire(key, 300); // 5 minute expiry
      
      if (current > config.concurrentRequests) {
        // Clean up the increment
        await this.redis.decr(key);
        
        throw Object.assign(new Error('Concurrent request limit exceeded'), {
          statusCode: 429
        });
      }

      // Decrement on request completion
      req.on('end', async () => {
        await this.redis.decr(key);
      });

      req.on('close', async () => {
        await this.redis.decr(key);
      });
      
    } catch (error) {
      if (error.statusCode === 429) throw error;
      logger.error('Error tracking concurrent requests:', error);
    }
  }

  /**
   * Handle rate limit reached
   */
  handleRateLimitReached(req, res, tier, limitType) {
    logger.warn('Rate limit exceeded:', {
      tier,
      limitType,
      userId: req.user?.id,
      ip: req.ip,
      path: req.path,
      userAgent: req.get('User-Agent')
    });

    // Record in audit log
    if (req.user?.id) {
      // This would integrate with audit logging service
      logger.info('User rate limited:', {
        userId: req.user.id,
        tier,
        limitType,
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Create rate limit message
   */
  createRateLimitMessage(tier, limitType, config) {
    const maxRequests = config.requests || config.max;
    const windowMs = config.windowMs;
    const windowText = this.formatWindow(windowMs);

    return `Rate limit exceeded for ${tier} tier. ` +
           `Limit: ${maxRequests} requests per ${windowText} for ${limitType} operations. ` +
           `Consider upgrading to increase your limits.`;
  }

  /**
   * Format time window for human readability
   */
  formatWindow(windowMs) {
    const seconds = Math.floor(windowMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days} day${days > 1 ? 's' : ''}`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''}`;
    if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''}`;
    return `${seconds} second${seconds > 1 ? 's' : ''}`;
  }

  /**
   * Get upgrade information
   */
  getUpgradeInfo(currentTier) {
    const tiers = ['free', 'premium', 'pro', 'enterprise'];
    const currentIndex = tiers.indexOf(currentTier);
    
    if (currentIndex >= tiers.length - 1) {
      return null; // Already on highest tier
    }

    const nextTier = tiers[currentIndex + 1];
    const nextConfig = this.tierConfigs[nextTier];

    return {
      currentTier,
      recommendedTier: nextTier,
      benefits: {
        requests: `${nextConfig.requests} requests/hour (vs ${this.tierConfigs[currentTier].requests})`,
        dailyLimit: `${nextConfig.dailyLimit} requests/day (vs ${this.tierConfigs[currentTier].dailyLimit})`,
        concurrent: `${nextConfig.concurrentRequests} concurrent requests (vs ${this.tierConfigs[currentTier].concurrentRequests})`,
        features: Object.keys(nextConfig.features).filter(f => nextConfig.features[f].requests > 0)
      },
      upgradeUrl: `${process.env.FRONTEND_URL || 'https://nano-banana.com'}/upgrade`
    };
  }

  /**
   * Start dynamic scaling based on system metrics
   */
  startDynamicScaling() {
    setInterval(async () => {
      await this.updateScalingFactors();
    }, 60000); // Update every minute
  }

  /**
   * Update scaling factors based on current conditions
   */
  async updateScalingFactors() {
    try {
      // Time of day scaling
      this.scalingFactors.timeOfDay = this.getTimeOfDayScaling();

      // System load scaling (would integrate with system metrics)
      const systemLoad = await this.getSystemLoad();
      this.scalingFactors.systemLoad = systemLoad > 0.8 ? 0.5 : 1.0;

      // Error rate scaling
      const errorRate = await this.getErrorRate();
      this.scalingFactors.errorRate = errorRate > 0.1 ? 0.7 : 1.0;

    } catch (error) {
      logger.error('Error updating scaling factors:', error);
    }
  }

  /**
   * Get time of day scaling factor
   */
  getTimeOfDayScaling() {
    const hour = new Date().getHours();
    
    // Reduce limits during peak hours (9 AM - 9 PM)
    if (hour >= 9 && hour <= 21) {
      return 0.8;
    }
    
    // Normal limits during off-peak hours
    return 1.0;
  }

  /**
   * Apply dynamic scaling to rate limits
   */
  async applyDynamicScaling(req, userTier) {
    // Calculate combined scaling factor
    const combinedFactor = Object.values(this.scalingFactors).reduce((a, b) => a * b, 1.0);
    
    // Apply scaling by adjusting the effective rate limit
    // This would modify the rate limiter configuration dynamically
    if (combinedFactor < 1.0) {
      req.rateLimitScaling = combinedFactor;
    }
  }

  /**
   * Get system load (placeholder)
   */
  async getSystemLoad() {
    // This would integrate with system monitoring
    return 0.5; // Placeholder
  }

  /**
   * Get current error rate (placeholder)
   */
  async getErrorRate() {
    // This would integrate with error monitoring
    return 0.02; // 2% error rate placeholder
  }

  /**
   * Feature-specific middleware factories
   */
  tryOnLimiter() {
    return this.getMiddleware('tryOn');
  }

  uploadLimiter() {
    return this.getMiddleware('upload');
  }

  analyticsLimiter() {
    return this.getMiddleware('analytics');
  }

  /**
   * Get rate limit status for user
   */
  async getRateLimitStatus(userId, tier) {
    const status = {
      tier,
      limits: this.tierConfigs[tier],
      current: {},
      resetTimes: {}
    };

    try {
      for (const limitType of ['general', 'daily', 'tryOn', 'upload', 'analytics']) {
        const key = `${tier}_${limitType}_${userId}`;
        const current = await this.redis.get(key);
        const ttl = await this.redis.ttl(key);
        
        status.current[limitType] = parseInt(current) || 0;
        status.resetTimes[limitType] = ttl > 0 ? 
          new Date(Date.now() + ttl * 1000).toISOString() : null;
      }
    } catch (error) {
      logger.error('Error getting rate limit status:', error);
    }

    return status;
  }

  /**
   * Admin override for rate limits
   */
  async overrideRateLimit(userId, tier, limitType, newLimit, duration) {
    if (!this.tierConfigs[tier] || !userId) {
      throw new Error('Invalid tier or user ID');
    }

    const key = `override:${tier}_${limitType}_${userId}`;
    
    await this.redis.setex(key, duration, JSON.stringify({
      newLimit,
      originalLimit: this.tierConfigs[tier][limitType] || 0,
      overriddenAt: new Date().toISOString(),
      overriddenBy: 'admin' // In real implementation, would be the admin user
    }));

    logger.info('Rate limit overridden:', {
      userId,
      tier,
      limitType,
      newLimit,
      duration
    });
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const redisStatus = this.redis ? 'connected' : 'disconnected';
      const redisPing = await this.redis.ping();
      
      return {
        status: redisPing === 'PONG' ? 'healthy' : 'unhealthy',
        redis: redisStatus,
        limiters: this.rateLimiters.size,
        tiers: Object.keys(this.tierConfigs).length,
        cached_users: this.userTierCache.size
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      logger.info('Shutting down tiered rate limiting service...');
      
      if (this.redis) {
        await this.redis.disconnect();
      }
      
      this.userTierCache.clear();
      this.rateLimiters.clear();
      
      logger.info('Tiered rate limiting service shutdown completed');
    } catch (error) {
      logger.error('Rate limiting service shutdown error:', error);
    }
  }
}

// Export singleton instance
const tieredRateLimitService = new TieredRateLimitService();

module.exports = {
  tieredRateLimitService,
  rateLimitMiddleware: (limitType) => tieredRateLimitService.getMiddleware(limitType),
  tryOnLimiter: () => tieredRateLimitService.tryOnLimiter(),
  uploadLimiter: () => tieredRateLimitService.uploadLimiter(),
  analyticsLimiter: () => tieredRateLimitService.analyticsLimiter()
};