const compression = require('compression');
const logger = require('../utils/logger');
const cacheService = require('../services/cache');
const config = require('../config/environment');

/**
 * API Performance Optimization Middleware
 * Target: <100ms API responses with compression, pagination, and field filtering
 */
class ApiOptimizer {
  constructor() {
    this.responseMetrics = new Map();
    this.compressionStats = {
      totalRequests: 0,
      compressedRequests: 0,
      totalSaved: 0,
      avgCompressionRatio: 0
    };
  }

  /**
   * Response compression middleware
   */
  getCompressionMiddleware() {
    return compression({
      filter: this.shouldCompress,
      threshold: 1024, // Only compress responses > 1KB
      level: 6, // Balance between speed and compression ratio
      memLevel: 8,
      windowBits: 15,
      strategy: compression.constants.Z_DEFAULT_STRATEGY,
      chunkSize: 16 * 1024, // 16KB chunks
    });
  }

  /**
   * Determine if response should be compressed
   */
  shouldCompress(req, res) {
    // Don't compress if response is already compressed
    if (res.getHeader('content-encoding')) {
      return false;
    }

    // Don't compress images, videos, or already compressed files
    const contentType = res.getHeader('content-type');
    if (!contentType) return false;

    const compressibleTypes = [
      'text/',
      'application/json',
      'application/javascript',
      'application/xml',
      'application/rss+xml',
      'application/atom+xml',
      'image/svg+xml'
    ];

    return compressibleTypes.some(type => contentType.includes(type));
  }

  /**
   * Response caching middleware
   */
  getCachingMiddleware() {
    return async (req, res, next) => {
      // Skip caching for non-GET requests
      if (req.method !== 'GET') {
        return next();
      }

      const cacheKey = this.generateCacheKey(req);
      const cached = await cacheService.getApiResponse(req.route?.path || req.path, req.query);

      if (cached) {
        // Set cache headers
        res.set('X-Cache', 'HIT');
        res.set('Cache-Control', 'public, max-age=300'); // 5 minutes
        
        return res.json(cached);
      }

      // Store original json method
      const originalJson = res.json;
      
      // Override json method to cache response
      res.json = function(data) {
        // Cache successful responses
        if (res.statusCode >= 200 && res.statusCode < 300) {
          cacheService.cacheApiResponse(req.route?.path || req.path, req.query, data);
        }
        
        res.set('X-Cache', 'MISS');
        return originalJson.call(this, data);
      };

      next();
    };
  }

  /**
   * Pagination middleware
   */
  getPaginationMiddleware() {
    return (req, res, next) => {
      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
      const offset = (page - 1) * limit;

      // Add pagination to request
      req.pagination = {
        page,
        limit,
        offset,
        sort: req.query.sort || 'created_at',
        order: (req.query.order === 'asc') ? 'asc' : 'desc'
      };

      // Override res.json to add pagination metadata
      const originalJson = res.json;
      res.json = function(data) {
        if (Array.isArray(data)) {
          const response = {
            data,
            pagination: {
              page,
              limit,
              total: res.locals.totalCount || data.length,
              totalPages: Math.ceil((res.locals.totalCount || data.length) / limit),
              hasNext: page * limit < (res.locals.totalCount || data.length),
              hasPrev: page > 1
            }
          };
          return originalJson.call(this, response);
        }
        return originalJson.call(this, data);
      };

      next();
    };
  }

  /**
   * Field filtering middleware (GraphQL-like)
   */
  getFieldFilteringMiddleware() {
    return (req, res, next) => {
      const fields = req.query.fields;
      
      if (!fields) {
        return next();
      }

      const allowedFields = this.parseFieldsParam(fields);
      
      // Override res.json to filter fields
      const originalJson = res.json;
      res.json = function(data) {
        if (allowedFields.length > 0) {
          const filteredData = this.filterResponseFields(data, allowedFields);
          return originalJson.call(this, filteredData);
        }
        return originalJson.call(this, data);
      }.bind(this);

      next();
    };
  }

  /**
   * Request/Response timing middleware
   */
  getTimingMiddleware() {
    return (req, res, next) => {
      const startTime = Date.now();
      
      // Set timeout for long-running requests
      const timeout = setTimeout(() => {
        if (!res.headersSent) {
          res.status(408).json({
            error: 'Request timeout',
            message: 'Request took longer than expected'
          });
        }
      }, 30000); // 30 second timeout

      res.on('finish', () => {
        clearTimeout(timeout);
        const duration = Date.now() - startTime;
        
        // Log slow requests
        if (duration > 1000) {
          logger.warn(`Slow API request: ${req.method} ${req.path} - ${duration}ms`, {
            method: req.method,
            path: req.path,
            duration,
            query: req.query,
            userAgent: req.get('User-Agent')
          });
        }

        // Track metrics
        this.recordResponseMetrics(req, res, duration);
        
        // Set performance headers
        res.set('X-Response-Time', `${duration}ms`);
      });

      next();
    };
  }

  /**
   * Response optimization middleware
   */
  getOptimizationMiddleware() {
    return async (req, res, next) => {
      // Enable HTTP/2 Server Push hints
      if (req.httpVersion === '2.0') {
        this.addServerPushHints(req, res);
      }

      // Set optimal cache headers
      this.setOptimalHeaders(req, res);

      // Add ETag for caching
      res.set('ETag', this.generateETag(req));

      next();
    };
  }

  /**
   * JSON serialization optimization
   */
  getJsonOptimizationMiddleware() {
    return (req, res, next) => {
      const originalJson = res.json;
      
      res.json = function(data) {
        const startTime = Date.now();
        
        try {
          // Use fast JSON stringify for better performance
          const optimizedData = this.optimizeJsonResponse(data);
          const serialized = JSON.stringify(optimizedData);
          
          const serializationTime = Date.now() - startTime;
          
          // Log slow serialization
          if (serializationTime > 100) {
            logger.warn(`Slow JSON serialization: ${serializationTime}ms for ${req.path}`);
          }
          
          res.set('Content-Type', 'application/json; charset=utf-8');
          res.set('X-Serialization-Time', `${serializationTime}ms`);
          
          return res.send(serialized);
        } catch (error) {
          logger.error('JSON serialization error:', error);
          return originalJson.call(this, { error: 'Serialization failed' });
        }
      }.bind(this);

      next();
    };
  }

  /**
   * Error handling with optimization
   */
  getErrorHandlingMiddleware() {
    return (error, req, res, next) => {
      const startTime = Date.now();
      
      // Don't cache error responses
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
      
      let statusCode = 500;
      let message = 'Internal server error';
      
      if (error.status) {
        statusCode = error.status;
      }
      
      if (error.message) {
        message = error.message;
      }

      // Log performance impact of errors
      const errorHandlingTime = Date.now() - startTime;
      
      logger.error('API Error:', {
        error: error.message,
        stack: error.stack,
        method: req.method,
        path: req.path,
        statusCode,
        handlingTime: errorHandlingTime,
        userAgent: req.get('User-Agent'),
        ip: req.ip
      });

      res.status(statusCode).json({
        error: message,
        timestamp: new Date().toISOString(),
        path: req.path,
        method: req.method
      });
    };
  }

  /**
   * Utility methods
   */
  generateCacheKey(req) {
    const key = `${req.method}:${req.path}:${JSON.stringify(req.query)}`;
    return Buffer.from(key).toString('base64');
  }

  parseFieldsParam(fieldsParam) {
    if (!fieldsParam) return [];
    
    return fieldsParam
      .split(',')
      .map(field => field.trim())
      .filter(field => field.length > 0 && /^[a-zA-Z0-9_.]+$/.test(field));
  }

  filterResponseFields(data, allowedFields) {
    if (!data || typeof data !== 'object') return data;

    if (Array.isArray(data)) {
      return data.map(item => this.filterObjectFields(item, allowedFields));
    }

    return this.filterObjectFields(data, allowedFields);
  }

  filterObjectFields(obj, allowedFields) {
    if (!obj || typeof obj !== 'object') return obj;

    const filtered = {};
    
    allowedFields.forEach(field => {
      if (field.includes('.')) {
        // Handle nested fields like 'user.name'
        const [parent, ...children] = field.split('.');
        if (obj[parent] && typeof obj[parent] === 'object') {
          filtered[parent] = filtered[parent] || {};
          const childField = children.join('.');
          filtered[parent] = {
            ...filtered[parent],
            ...this.filterObjectFields(obj[parent], [childField])
          };
        }
      } else if (Object.prototype.hasOwnProperty.call(obj, field)) {
        filtered[field] = obj[field];
      }
    });

    return Object.keys(filtered).length > 0 ? filtered : obj;
  }

  optimizeJsonResponse(data) {
    // Remove null values to reduce payload size
    if (Array.isArray(data)) {
      return data.map(item => this.removeNullValues(item));
    }
    
    return this.removeNullValues(data);
  }

  removeNullValues(obj) {
    if (!obj || typeof obj !== 'object') return obj;

    if (Array.isArray(obj)) {
      return obj.map(item => this.removeNullValues(item)).filter(item => item != null);
    }

    const cleaned = {};
    Object.keys(obj).forEach(key => {
      const value = obj[key];
      if (value != null) {
        if (typeof value === 'object') {
          const cleanedValue = this.removeNullValues(value);
          if (Object.keys(cleanedValue).length > 0) {
            cleaned[key] = cleanedValue;
          }
        } else {
          cleaned[key] = value;
        }
      }
    });

    return cleaned;
  }

  generateETag(req) {
    const crypto = require('crypto');
    const content = `${req.method}:${req.path}:${JSON.stringify(req.query)}`;
    return crypto.createHash('md5').update(content).digest('hex').substring(0, 16);
  }

  setOptimalHeaders(req, res) {
    // Security headers
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    res.set('X-XSS-Protection', '1; mode=block');
    
    // Performance headers
    res.set('X-DNS-Prefetch-Control', 'on');
    res.set('X-Permitted-Cross-Domain-Policies', 'none');
    
    // Cache headers based on endpoint
    if (req.path.includes('/api/wardrobe') || req.path.includes('/api/looks')) {
      res.set('Cache-Control', 'public, max-age=300'); // 5 minutes
    } else if (req.path.includes('/api/user')) {
      res.set('Cache-Control', 'private, max-age=60'); // 1 minute
    } else {
      res.set('Cache-Control', 'no-cache');
    }
  }

  addServerPushHints(req, res) {
    // Add preload hints for critical resources
    if (req.path === '/api/wardrobe') {
      res.set('Link', '</css/wardrobe.css>; rel=preload; as=style, </js/wardrobe.js>; rel=preload; as=script');
    }
  }

  recordResponseMetrics(req, res, duration) {
    const key = `${req.method}:${req.route?.path || req.path}`;
    const existing = this.responseMetrics.get(key) || { count: 0, totalDuration: 0, avgDuration: 0 };
    
    existing.count++;
    existing.totalDuration += duration;
    existing.avgDuration = existing.totalDuration / existing.count;
    
    this.responseMetrics.set(key, existing);
  }

  getMetrics() {
    const metrics = Array.from(this.responseMetrics.entries()).map(([endpoint, stats]) => ({
      endpoint,
      ...stats
    }));

    return {
      endpoints: metrics,
      compression: this.compressionStats,
      slowEndpoints: metrics.filter(m => m.avgDuration > 500).sort((a, b) => b.avgDuration - a.avgDuration)
    };
  }

  resetMetrics() {
    this.responseMetrics.clear();
    this.compressionStats = {
      totalRequests: 0,
      compressedRequests: 0,
      totalSaved: 0,
      avgCompressionRatio: 0
    };
  }
}

const apiOptimizer = new ApiOptimizer();

module.exports = {
  compression: apiOptimizer.getCompressionMiddleware(),
  caching: apiOptimizer.getCachingMiddleware(),
  pagination: apiOptimizer.getPaginationMiddleware(),
  fieldFiltering: apiOptimizer.getFieldFilteringMiddleware(),
  timing: apiOptimizer.getTimingMiddleware(),
  optimization: apiOptimizer.getOptimizationMiddleware(),
  jsonOptimization: apiOptimizer.getJsonOptimizationMiddleware(),
  errorHandling: apiOptimizer.getErrorHandlingMiddleware(),
  getMetrics: () => apiOptimizer.getMetrics(),
  resetMetrics: () => apiOptimizer.resetMetrics()
};