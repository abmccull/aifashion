const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const cacheService = require('./cache');
const performanceMonitor = require('./performanceMonitor');

/**
 * Database Optimizer Service
 * Implements sub-50ms query optimization with intelligent caching,
 * connection pooling, and query optimization techniques
 */
class DatabaseOptimizer {
  constructor() {
    this.supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY, {
      db: {
        schema: 'public'
      },
      auth: {
        persistSession: false
      },
      global: {
        headers: {
          'x-client-info': 'nano-banana-backend'
        }
      }
    });
    
    // Query cache with intelligent TTL
    this.queryCache = new Map();
    this.queryStats = new Map();
    
    // Performance targets
    this.targetQueryTime = 50; // 50ms target
    this.slowQueryThreshold = 100; // Log queries > 100ms
    this.cacheHitRateTarget = 85; // 85% cache hit rate
    
    // Connection pool configuration
    this.connectionConfig = {
      maxConnections: 20,
      idleTimeout: 30000,
      connectionTimeout: 10000
    };
    
    // Query optimization patterns
    this.optimizationPatterns = new Map([
      ['user_dashboard', this.optimizeUserDashboard.bind(this)],
      ['wardrobe_items', this.optimizeWardrobeQueries.bind(this)],
      ['base_looks', this.optimizeBaseLookQueries.bind(this)],
      ['renders', this.optimizeRenderQueries.bind(this)],
      ['subscriptions', this.optimizeSubscriptionQueries.bind(this)]
    ]);
    
    this.initializeOptimizer();
  }

  /**
   * Initialize the database optimizer
   */
  async initializeOptimizer() {
    try {
      // Test database connection
      await this.testConnection();
      
      // Initialize query monitoring
      this.startQueryMonitoring();
      
      // Set up cache cleanup
      this.startCacheCleanup();
      
      // Initialize performance baselines
      await this.establishPerformanceBaselines();
      
      logger.info('Database optimizer initialized successfully');
    } catch (error) {
      logger.error('Database optimizer initialization failed:', error);
      throw error;
    }
  }

  /**
   * Execute optimized query with caching and monitoring
   */
  async executeOptimizedQuery(queryConfig) {
    const {
      query,
      params = {},
      cacheKey,
      cacheTTL = 300, // 5 minutes default
      forceRefresh = false,
      queryType = 'select'
    } = queryConfig;
    
    const startTime = process.hrtime.bigint();
    const queryId = this.generateQueryId(query, params);
    
    try {
      // Check cache first (for SELECT queries)
      if (queryType === 'select' && !forceRefresh) {
        const cached = await this.getCachedResult(cacheKey || queryId);
        if (cached) {
          const executionTime = Number(process.hrtime.bigint() - startTime) / 1000000;
          this.recordQueryStats(queryId, executionTime, true);
          return {
            data: cached,
            cached: true,
            executionTime
          };
        }
      }
      
      // Apply query optimizations
      const optimizedQuery = this.applyQueryOptimizations(query, queryType);
      
      // Execute query with monitoring
      const result = await this.executeWithMonitoring(optimizedQuery, params, queryType);
      
      const executionTime = Number(process.hrtime.bigint() - startTime) / 1000000;
      
      // Cache result if applicable
      if (queryType === 'select' && result.data) {
        await this.cacheResult(cacheKey || queryId, result.data, cacheTTL);
      }
      
      // Record performance metrics
      this.recordQueryStats(queryId, executionTime, false);
      
      // Alert on slow queries
      if (executionTime > this.slowQueryThreshold) {
        this.handleSlowQuery(query, params, executionTime);
      }
      
      return {
        ...result,
        cached: false,
        executionTime
      };
      
    } catch (error) {
      const executionTime = Number(process.hrtime.bigint() - startTime) / 1000000;
      this.recordQueryStats(queryId, executionTime, false, error);
      
      logger.error('Optimized query execution failed:', {
        query: query.substring(0, 100),
        error: error.message,
        executionTime
      });
      
      throw error;
    }
  }

  /**
   * Optimize user dashboard queries
   */
  async optimizeUserDashboard(userId, options = {}) {
    const cacheKey = `dashboard_${userId}_${JSON.stringify(options)}`;
    
    return await this.executeOptimizedQuery({
      query: `
        SELECT 
          r.id,
          r.status,
          r.created_at,
          r.thumbnail_url,
          r.is_favorite,
          r.compute_ms
        FROM renders r
        WHERE r.user_id = $1
          AND NOT r.is_archived
          AND r.created_at > NOW() - INTERVAL '30 days'
        ORDER BY r.created_at DESC
        LIMIT $2
      `,
      params: [userId, options.limit || 20],
      cacheKey,
      cacheTTL: 60, // 1 minute for dashboard
      queryType: 'select'
    });
  }

  /**
   * Optimize wardrobe queries
   */
  async optimizeWardrobeQueries(userId, filters = {}) {
    const { type, isFavorite, search, limit = 50, offset = 0 } = filters;
    const cacheKey = `wardrobe_${userId}_${JSON.stringify(filters)}`;
    
    let whereConditions = ['w.user_id = $1', 'NOT w.is_archived'];
    let params = [userId];
    let paramIndex = 2;
    
    if (type) {
      whereConditions.push(`w.type = $${paramIndex}`);
      params.push(type);
      paramIndex++;
    }
    
    if (isFavorite !== undefined) {
      whereConditions.push(`w.is_favorite = $${paramIndex}`);
      params.push(isFavorite);
      paramIndex++;
    }
    
    if (search) {
      whereConditions.push(`(
        to_tsvector('english', COALESCE(w.name, '') || ' ' || COALESCE(w.brand, '') || ' ' || COALESCE(w.color, ''))
        @@ plainto_tsquery('english', $${paramIndex})
      )`);
      params.push(search);
      paramIndex++;
    }
    
    params.push(limit, offset);
    
    return await this.executeOptimizedQuery({
      query: `
        SELECT 
          w.id,
          w.type,
          w.name,
          w.brand,
          w.color,
          w.thumbnail_url,
          w.is_favorite,
          w.created_at
        FROM wardrobe_items w
        WHERE ${whereConditions.join(' AND ')}
        ORDER BY w.is_favorite DESC, w.created_at DESC
        LIMIT $${paramIndex - 2} OFFSET $${paramIndex - 1}
      `,
      params,
      cacheKey,
      cacheTTL: 300, // 5 minutes
      queryType: 'select'
    });
  }

  /**
   * Optimize base look queries
   */
  async optimizeBaseLookQueries(userId, options = {}) {
    const { includeInactive = false, limit = 10 } = options;
    const cacheKey = `base_looks_${userId}_${JSON.stringify(options)}`;
    
    const whereCondition = includeInactive ? 'b.user_id = $1' : 'b.user_id = $1 AND NOT b.is_archived';
    
    return await this.executeOptimizedQuery({
      query: `
        SELECT 
          b.id,
          b.thumbnail_url,
          b.is_primary,
          b.created_at
        FROM base_looks b
        WHERE ${whereCondition}
        ORDER BY b.is_primary DESC, b.created_at DESC
        LIMIT $2
      `,
      params: [userId, limit],
      cacheKey,
      cacheTTL: 600, // 10 minutes
      queryType: 'select'
    });
  }

  /**
   * Optimize render queries with status filtering
   */
  async optimizeRenderQueries(userId, status = null, options = {}) {
    const { limit = 20, includeArchived = false } = options;
    const cacheKey = `renders_${userId}_${status}_${JSON.stringify(options)}`;
    
    let whereConditions = ['r.user_id = $1'];
    let params = [userId];
    let paramIndex = 2;
    
    if (!includeArchived) {
      whereConditions.push('NOT r.is_archived');
    }
    
    if (status) {
      whereConditions.push(`r.status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }
    
    params.push(limit);
    
    return await this.executeOptimizedQuery({
      query: `
        SELECT 
          r.id,
          r.status,
          r.result_url,
          r.thumbnail_url,
          r.created_at,
          r.compute_ms,
          r.is_favorite
        FROM renders r
        WHERE ${whereConditions.join(' AND ')}
        ORDER BY r.created_at DESC
        LIMIT $${paramIndex}
      `,
      params,
      cacheKey,
      cacheTTL: 120, // 2 minutes
      queryType: 'select'
    });
  }

  /**
   * Optimize subscription queries
   */
  async optimizeSubscriptionQueries(userId) {
    const cacheKey = `subscription_${userId}`;
    
    return await this.executeOptimizedQuery({
      query: `
        SELECT 
          s.id,
          s.status,
          s.plan,
          s.platform,
          s.renews_at,
          s.created_at
        FROM subscriptions s
        WHERE s.user_id = $1 AND s.status = 'active'
        ORDER BY s.created_at DESC
        LIMIT 1
      `,
      params: [userId],
      cacheKey,
      cacheTTL: 1800, // 30 minutes
      queryType: 'select'
    });
  }

  /**
   * Execute batch operations with transaction optimization
   */
  async executeBatchOperation(operations) {
    const startTime = process.hrtime.bigint();
    
    try {
      // Group operations by type for optimization
      const groupedOps = this.groupOperationsByType(operations);
      
      // Execute in optimized batches
      const results = [];
      
      for (const [type, ops] of Object.entries(groupedOps)) {
        const batchResult = await this.executeBatchByType(type, ops);
        results.push(...batchResult);
      }
      
      const executionTime = Number(process.hrtime.bigint() - startTime) / 1000000;
      
      logger.info('Batch operation completed', {
        operationCount: operations.length,
        executionTime,
        types: Object.keys(groupedOps)
      });
      
      return {
        success: true,
        results,
        executionTime,
        operationCount: operations.length
      };
      
    } catch (error) {
      const executionTime = Number(process.hrtime.bigint() - startTime) / 1000000;
      
      logger.error('Batch operation failed:', {
        error: error.message,
        executionTime,
        operationCount: operations.length
      });
      
      throw error;
    }
  }

  /**
   * Apply query optimizations based on patterns
   */
  applyQueryOptimizations(query, queryType) {
    let optimizedQuery = query;
    
    // Add query hints for better performance
    if (queryType === 'select') {
      // Add LIMIT hints if missing on large table queries
      if (this.isLargeTableQuery(query) && !query.toLowerCase().includes('limit')) {
        optimizedQuery += ' LIMIT 1000';
      }
      
      // Add index hints for complex joins
      if (this.hasComplexJoins(query)) {
        optimizedQuery = this.addIndexHints(optimizedQuery);
      }
    }
    
    return optimizedQuery;
  }

  /**
   * Execute query with monitoring and error handling
   */
  async executeWithMonitoring(query, params, queryType) {
    const startTime = Date.now();
    
    try {
      let result;
      
      switch (queryType) {
        case 'select':
          result = await this.supabase
            .rpc('execute_optimized_query', { 
              query_text: query, 
              query_params: params 
            });
          break;
          
        case 'insert':
        case 'update':
        case 'delete':
          // For write operations, use direct SQL execution
          result = await this.supabase
            .rpc('execute_write_query', { 
              query_text: query, 
              query_params: params 
            });
          break;
          
        default:
          throw new Error(`Unsupported query type: ${queryType}`);
      }
      
      if (result.error) {
        throw result.error;
      }
      
      const executionTime = Date.now() - startTime;
      
      // Record performance metrics
      performanceMonitor.recordImageProcessingTime(executionTime, `db_${queryType}`);
      
      return result;
      
    } catch (error) {
      const executionTime = Date.now() - startTime;
      
      // Record failed query metrics
      performanceMonitor.recordImageProcessingTime(executionTime, `db_${queryType}_error`);
      
      throw error;
    }
  }

  /**
   * Get cached query result
   */
  async getCachedResult(cacheKey) {
    try {
      // Try memory cache first
      const memoryCache = this.queryCache.get(cacheKey);
      if (memoryCache && Date.now() - memoryCache.timestamp < memoryCache.ttl * 1000) {
        return memoryCache.data;
      }
      
      // Try Redis cache
      const redisCache = await cacheService.get(cacheKey);
      if (redisCache) {
        // Restore to memory cache
        this.queryCache.set(cacheKey, {
          data: redisCache,
          timestamp: Date.now(),
          ttl: 300 // Default 5 minutes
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
   * Cache query result
   */
  async cacheResult(cacheKey, data, ttl) {
    try {
      // Store in memory cache
      this.queryCache.set(cacheKey, {
        data,
        timestamp: Date.now(),
        ttl
      });
      
      // Store in Redis cache (async)
      cacheService.set(cacheKey, data, ttl).catch(error => {
        logger.warn('Redis cache storage failed:', error);
      });
      
    } catch (error) {
      logger.warn('Query result caching failed:', error);
    }
  }

  /**
   * Record query performance statistics
   */
  recordQueryStats(queryId, executionTime, cached, error = null) {
    const stats = this.queryStats.get(queryId) || {
      queryId,
      executionCount: 0,
      totalExecutionTime: 0,
      cacheHits: 0,
      errors: 0,
      avgExecutionTime: 0,
      lastExecuted: Date.now()
    };
    
    stats.executionCount++;
    stats.lastExecuted = Date.now();
    
    if (cached) {
      stats.cacheHits++;
    } else {
      stats.totalExecutionTime += executionTime;
      stats.avgExecutionTime = stats.totalExecutionTime / (stats.executionCount - stats.cacheHits);
    }
    
    if (error) {
      stats.errors++;
    }
    
    this.queryStats.set(queryId, stats);
  }

  /**
   * Handle slow query detection and optimization
   */
  handleSlowQuery(query, params, executionTime) {
    logger.warn('Slow query detected', {
      query: query.substring(0, 200),
      executionTime,
      threshold: this.slowQueryThreshold,
      params: Object.keys(params)
    });
    
    // Trigger query analysis and optimization suggestions
    this.analyzeSlowQuery(query, params, executionTime);
  }

  /**
   * Analyze slow query and suggest optimizations
   */
  async analyzeSlowQuery(query, params, executionTime) {
    try {
      // Get query execution plan
      const plan = await this.getQueryExecutionPlan(query, params);
      
      // Analyze for common performance issues
      const analysis = this.analyzeExecutionPlan(plan);
      
      if (analysis.suggestions.length > 0) {
        logger.info('Query optimization suggestions:', {
          query: query.substring(0, 100),
          suggestions: analysis.suggestions,
          executionTime
        });
      }
      
    } catch (error) {
      logger.error('Query analysis failed:', error);
    }
  }

  /**
   * Get query execution plan for analysis
   */
  async getQueryExecutionPlan(query, params) {
    try {
      const result = await this.supabase
        .rpc('get_query_plan', {
          query_text: `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${query}`,
          query_params: params
        });
      
      return result.data;
    } catch (error) {
      logger.warn('Failed to get query execution plan:', error);
      return null;
    }
  }

  /**
   * Analyze execution plan for optimization opportunities
   */
  analyzeExecutionPlan(plan) {
    const suggestions = [];
    
    if (!plan) {
      return { suggestions };
    }
    
    // Check for sequential scans on large tables
    if (this.hasSequentialScans(plan)) {
      suggestions.push('Consider adding indexes for sequential scans');
    }
    
    // Check for high cost operations
    if (this.hasHighCostOperations(plan)) {
      suggestions.push('High-cost operations detected, consider query restructuring');
    }
    
    // Check for missing indexes
    if (this.hasMissingIndexes(plan)) {
      suggestions.push('Missing indexes detected for join conditions');
    }
    
    return { suggestions };
  }

  /**
   * Group batch operations by type for optimization
   */
  groupOperationsByType(operations) {
    return operations.reduce((groups, op) => {
      const type = op.type || 'generic';
      groups[type] = groups[type] || [];
      groups[type].push(op);
      return groups;
    }, {});
  }

  /**
   * Execute batch operations by type
   */
  async executeBatchByType(type, operations) {
    switch (type) {
      case 'insert':
        return await this.executeBatchInsert(operations);
      case 'update':
        return await this.executeBatchUpdate(operations);
      case 'delete':
        return await this.executeBatchDelete(operations);
      default:
        return await this.executeGenericBatch(operations);
    }
  }

  /**
   * Execute batch insert operations
   */
  async executeBatchInsert(operations) {
    // Group by table for bulk inserts
    const tableGroups = operations.reduce((groups, op) => {
      groups[op.table] = groups[op.table] || [];
      groups[op.table].push(op.data);
      return groups;
    }, {});
    
    const results = [];
    
    for (const [table, data] of Object.entries(tableGroups)) {
      const result = await this.supabase
        .from(table)
        .insert(data)
        .select();
      
      if (result.error) {
        throw result.error;
      }
      
      results.push(...result.data);
    }
    
    return results;
  }

  /**
   * Start query monitoring
   */
  startQueryMonitoring() {
    setInterval(() => {
      this.analyzeQueryPerformance();
    }, 60000); // Every minute
  }

  /**
   * Start cache cleanup
   */
  startCacheCleanup() {
    setInterval(() => {
      this.cleanupExpiredCache();
    }, 300000); // Every 5 minutes
  }

  /**
   * Clean up expired cache entries
   */
  cleanupExpiredCache() {
    const now = Date.now();
    const expired = [];
    
    for (const [key, value] of this.queryCache.entries()) {
      if (now - value.timestamp > value.ttl * 1000) {
        expired.push(key);
      }
    }
    
    expired.forEach(key => this.queryCache.delete(key));
    
    if (expired.length > 0) {
      logger.debug('Cleaned up expired cache entries:', expired.length);
    }
  }

  /**
   * Analyze overall query performance
   */
  analyzeQueryPerformance() {
    const stats = Array.from(this.queryStats.values());
    
    if (stats.length === 0) return;
    
    const slowQueries = stats.filter(s => s.avgExecutionTime > this.targetQueryTime);
    const totalCacheHits = stats.reduce((sum, s) => sum + s.cacheHits, 0);
    const totalExecutions = stats.reduce((sum, s) => sum + s.executionCount, 0);
    const cacheHitRate = totalExecutions > 0 ? (totalCacheHits / totalExecutions) * 100 : 0;
    
    if (slowQueries.length > 0 || cacheHitRate < this.cacheHitRateTarget) {
      logger.info('Query performance analysis', {
        totalQueries: stats.length,
        slowQueries: slowQueries.length,
        cacheHitRate: Math.round(cacheHitRate * 100) / 100,
        target: this.cacheHitRateTarget
      });
    }
  }

  /**
   * Establish performance baselines
   */
  async establishPerformanceBaselines() {
    try {
      // Test basic query performance
      const testQueries = [
        'SELECT COUNT(*) FROM profiles',
        'SELECT COUNT(*) FROM renders WHERE created_at > NOW() - INTERVAL \'1 day\'',
        'SELECT COUNT(*) FROM wardrobe_items'
      ];
      
      const baselines = [];
      
      for (const query of testQueries) {
        const startTime = Date.now();
        await this.supabase.rpc('execute_test_query', { query_text: query });
        const executionTime = Date.now() - startTime;
        baselines.push({ query, executionTime });
      }
      
      logger.info('Performance baselines established', { baselines });
      
    } catch (error) {
      logger.warn('Failed to establish performance baselines:', error);
    }
  }

  /**
   * Test database connection
   */
  async testConnection() {
    const startTime = Date.now();
    
    try {
      const result = await this.supabase
        .from('profiles')
        .select('count')
        .limit(1);
      
      if (result.error) {
        throw result.error;
      }
      
      const connectionTime = Date.now() - startTime;
      
      if (connectionTime > 1000) {
        logger.warn('Slow database connection detected', { connectionTime });
      }
      
      logger.info('Database connection test successful', { connectionTime });
      
    } catch (error) {
      logger.error('Database connection test failed:', error);
      throw error;
    }
  }

  /**
   * Generate unique query ID for tracking
   */
  generateQueryId(query, params) {
    const crypto = require('crypto');
    const content = query + JSON.stringify(params);
    return crypto.createHash('md5').update(content).digest('hex').substring(0, 12);
  }

  /**
   * Check if query operates on large tables
   */
  isLargeTableQuery(query) {
    const largeTables = ['renders', 'wardrobe_items', 'audit_logs'];
    return largeTables.some(table => query.toLowerCase().includes(table));
  }

  /**
   * Check if query has complex joins
   */
  hasComplexJoins(query) {
    const joinCount = (query.match(/join/gi) || []).length;
    return joinCount >= 2;
  }

  /**
   * Add index hints to query
   */
  addIndexHints(query) {
    // This would add database-specific index hints
    // For now, return the original query
    return query;
  }

  /**
   * Check for sequential scans in execution plan
   */
  hasSequentialScans(plan) {
    // Analyze execution plan for sequential scans
    return JSON.stringify(plan).includes('Seq Scan');
  }

  /**
   * Check for high-cost operations
   */
  hasHighCostOperations(plan) {
    // Check for operations with high cost
    return JSON.stringify(plan).includes('cost=');
  }

  /**
   * Check for missing indexes
   */
  hasMissingIndexes(plan) {
    // Analyze for potential missing indexes
    return JSON.stringify(plan).includes('Nested Loop');
  }

  /**
   * Get performance metrics
   */
  getPerformanceMetrics() {
    const stats = Array.from(this.queryStats.values());
    const totalExecutions = stats.reduce((sum, s) => sum + s.executionCount, 0);
    const totalCacheHits = stats.reduce((sum, s) => sum + s.cacheHits, 0);
    const avgExecutionTime = stats.length > 0 
      ? stats.reduce((sum, s) => sum + s.avgExecutionTime, 0) / stats.length 
      : 0;
    
    return {
      totalQueries: stats.length,
      totalExecutions,
      cacheHitRate: totalExecutions > 0 ? (totalCacheHits / totalExecutions) * 100 : 0,
      avgExecutionTime: Math.round(avgExecutionTime * 100) / 100,
      targetQueryTime: this.targetQueryTime,
      slowQueries: stats.filter(s => s.avgExecutionTime > this.targetQueryTime).length,
      memoryCacheSize: this.queryCache.size
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      await this.testConnection();
      const metrics = this.getPerformanceMetrics();
      
      return {
        status: 'healthy',
        service: 'database-optimizer',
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

module.exports = new DatabaseOptimizer();
