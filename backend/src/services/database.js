const { createClient } = require('@supabase/supabase-js');
const { createPool } = require('generic-pool');
const config = require('../config/environment');
const logger = require('../utils/logger');
const tracingService = require('./tracing');

/**
 * Enterprise Database Service with Connection Pooling and Query Optimization
 * High-performance PostgreSQL connections with intelligent routing and caching
 */
class DatabaseService {
  constructor() {
    this.supabase = null;
    this.readPool = null;
    this.writePool = null;
    this.connectionPools = new Map();
    this.queryCache = new Map();
    this.connectionStats = {
      totalConnections: 0,
      activeConnections: 0,
      idleConnections: 0,
      waitingRequests: 0,
      queryCount: 0,
      slowQueryCount: 0,
      errorCount: 0,
      cacheHits: 0,
      cacheMisses: 0
    };
    
    // Query optimization settings
    this.slowQueryThreshold = 1000; // 1 second
    this.maxQueryCacheSize = 1000;
    this.queryCacheTTL = 300000; // 5 minutes
    
    // Connection pool configurations
    this.poolConfigs = {
      write: {
        min: config.DATABASE.POOL_MIN || 5,
        max: config.DATABASE.POOL_MAX || 20,
        acquireTimeoutMillis: config.DATABASE.TIMEOUT || 30000,
        createTimeoutMillis: 30000,
        destroyTimeoutMillis: 5000,
        idleTimeoutMillis: 30000,
        reapIntervalMillis: 1000,
        createRetryIntervalMillis: 200,
        maxWaitingClients: 50,
        testOnBorrow: true,
        evictionRunIntervalMillis: 30000,
        numTestsPerEvictionRun: 3,
        softIdleTimeoutMillis: 15000
      },
      read: {
        min: config.DATABASE.POOL_MIN || 3,
        max: config.DATABASE.POOL_MAX || 15,
        acquireTimeoutMillis: config.DATABASE.TIMEOUT || 30000,
        createTimeoutMillis: 30000,
        destroyTimeoutMillis: 5000,
        idleTimeoutMillis: 60000,
        reapIntervalMillis: 1000,
        createRetryIntervalMillis: 200,
        maxWaitingClients: 30,
        testOnBorrow: true,
        evictionRunIntervalMillis: 30000,
        numTestsPerEvictionRun: 2,
        softIdleTimeoutMillis: 30000
      }
    };
  }

  /**
   * Initialize database service with connection pooling
   */
  async initialize() {
    try {
      logger.info('Initializing database service with connection pooling...');

      // Initialize Supabase client
      this.supabase = createClient(
        config.SUPABASE.URL,
        config.SUPABASE.SERVICE_KEY,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
            detectSessionInUrl: false
          },
          db: {
            schema: 'public'
          },
          global: {
            headers: {
              'x-application-name': 'nano-banana-api',
              'x-client-version': '1.0.0'
            }
          }
        }
      );

      // Initialize connection pools
      await this.initializeConnectionPools();

      // Start monitoring
      this.startMonitoring();

      logger.info('Database service initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize database service:', error);
      throw error;
    }
  }

  /**
   * Initialize separate read and write connection pools
   */
  async initializeConnectionPools() {
    try {
      // Write pool factory
      const writeFactory = {
        create: async () => {
          const client = createClient(
            config.SUPABASE.URL,
            config.SUPABASE.SERVICE_KEY,
            {
              auth: { autoRefreshToken: false, persistSession: false },
              db: { schema: 'public' }
            }
          );
          
          // Test connection
          const { data, error } = await client.from('_health_check').select('1').limit(1);
          if (error && error.code !== 'PGRST116') { // Ignore table not exists
            throw new Error(`Write connection test failed: ${error.message}`);
          }
          
          this.connectionStats.totalConnections++;
          return { client, type: 'write', created: Date.now() };
        },
        
        destroy: async (resource) => {
          // Supabase client doesn't need explicit cleanup
          this.connectionStats.totalConnections--;
          return Promise.resolve();
        },
        
        validate: async (resource) => {
          try {
            const age = Date.now() - resource.created;
            return age < 3600000; // 1 hour max connection age
          } catch {
            return false;
          }
        }
      };

      // Read pool factory (can point to read replicas if available)
      const readFactory = {
        create: async () => {
          const readUrl = process.env.SUPABASE_READ_URL || config.SUPABASE.URL;
          const client = createClient(
            readUrl,
            config.SUPABASE.SERVICE_KEY,
            {
              auth: { autoRefreshToken: false, persistSession: false },
              db: { schema: 'public' }
            }
          );
          
          // Test connection
          const { data, error } = await client.from('_health_check').select('1').limit(1);
          if (error && error.code !== 'PGRST116') {
            throw new Error(`Read connection test failed: ${error.message}`);
          }
          
          this.connectionStats.totalConnections++;
          return { client, type: 'read', created: Date.now() };
        },
        
        destroy: async (resource) => {
          this.connectionStats.totalConnections--;
          return Promise.resolve();
        },
        
        validate: async (resource) => {
          try {
            const age = Date.now() - resource.created;
            return age < 3600000;
          } catch {
            return false;
          }
        }
      };

      // Create pools
      this.writePool = createPool(writeFactory, this.poolConfigs.write);
      this.readPool = createPool(readFactory, this.poolConfigs.read);

      // Setup pool event listeners
      this.setupPoolEventListeners(this.writePool, 'write');
      this.setupPoolEventListeners(this.readPool, 'read');

      logger.info('Database connection pools initialized');
    } catch (error) {
      logger.error('Failed to initialize connection pools:', error);
      throw error;
    }
  }

  /**
   * Setup event listeners for connection pools
   */
  setupPoolEventListeners(pool, poolType) {
    pool.on('factoryCreateError', (err) => {
      logger.error(`${poolType} pool factory create error:`, err);
      this.connectionStats.errorCount++;
    });

    pool.on('factoryDestroyError', (err) => {
      logger.error(`${poolType} pool factory destroy error:`, err);
    });

    pool.start();
  }

  /**
   * Execute read query with optimizations
   */
  async executeRead(query, params = {}, options = {}) {
    return await this.executeQuery('read', query, params, options);
  }

  /**
   * Execute write query with transaction support
   */
  async executeWrite(query, params = {}, options = {}) {
    return await this.executeQuery('write', query, params, options);
  }

  /**
   * Execute query with intelligent routing and caching
   */
  async executeQuery(poolType, query, params = {}, options = {}) {
    const queryHash = this.hashQuery(query, params);
    const startTime = Date.now();
    let resource = null;

    return await tracingService.traceDBOperation(poolType, query.table || 'unknown', async () => {
      try {
        // Check query cache for read operations
        if (poolType === 'read' && !options.skipCache) {
          const cachedResult = this.getFromQueryCache(queryHash);
          if (cachedResult) {
            this.connectionStats.cacheHits++;
            return cachedResult;
          }
        }

        // Get connection from appropriate pool
        const pool = poolType === 'write' ? this.writePool : this.readPool;
        resource = await pool.acquire();
        this.connectionStats.activeConnections++;
        this.connectionStats.waitingRequests = Math.max(0, this.connectionStats.waitingRequests - 1);

        // Execute query
        let result;
        if (query.type === 'rpc') {
          result = await resource.client.rpc(query.function, params);
        } else if (query.type === 'select') {
          let queryBuilder = resource.client.from(query.table).select(query.select);
          
          // Apply filters
          if (query.filters) {
            queryBuilder = this.applyFilters(queryBuilder, query.filters);
          }
          
          // Apply ordering
          if (query.orderBy) {
            queryBuilder = queryBuilder.order(query.orderBy.column, { 
              ascending: query.orderBy.ascending !== false 
            });
          }
          
          // Apply pagination
          if (query.limit) {
            queryBuilder = queryBuilder.limit(query.limit);
          }
          if (query.offset) {
            queryBuilder = queryBuilder.range(query.offset, query.offset + (query.limit || 100) - 1);
          }
          
          result = await queryBuilder;
        } else if (query.type === 'insert') {
          result = await resource.client.from(query.table).insert(params);
        } else if (query.type === 'update') {
          let queryBuilder = resource.client.from(query.table).update(params);
          if (query.filters) {
            queryBuilder = this.applyFilters(queryBuilder, query.filters);
          }
          result = await queryBuilder;
        } else if (query.type === 'delete') {
          let queryBuilder = resource.client.from(query.table).delete();
          if (query.filters) {
            queryBuilder = this.applyFilters(queryBuilder, query.filters);
          }
          result = await queryBuilder;
        } else {
          throw new Error(`Unsupported query type: ${query.type}`);
        }

        const duration = Date.now() - startTime;
        this.connectionStats.queryCount++;

        // Check for slow queries
        if (duration > this.slowQueryThreshold) {
          this.connectionStats.slowQueryCount++;
          logger.warn('Slow query detected:', {
            type: query.type,
            table: query.table,
            duration,
            queryHash: queryHash.substring(0, 8)
          });
        }

        // Handle errors
        if (result.error) {
          this.connectionStats.errorCount++;
          throw new Error(`Database error: ${result.error.message}`);
        }

        // Cache read results
        if (poolType === 'read' && !options.skipCache && result.data) {
          this.addToQueryCache(queryHash, result, options.cacheTTL);
          this.connectionStats.cacheMisses++;
        }

        // Add query metadata
        result._metadata = {
          queryType: poolType,
          duration,
          cached: false,
          rowCount: result.data ? result.data.length : result.count
        };

        return result;

      } catch (error) {
        this.connectionStats.errorCount++;
        logger.error('Query execution error:', {
          poolType,
          error: error.message,
          queryHash: queryHash.substring(0, 8),
          duration: Date.now() - startTime
        });
        throw error;
      } finally {
        // Return connection to pool
        if (resource) {
          const pool = poolType === 'write' ? this.writePool : this.readPool;
          await pool.release(resource);
          this.connectionStats.activeConnections--;
        }
      }
    });
  }

  /**
   * Execute transaction with automatic retry
   */
  async executeTransaction(queries, options = {}) {
    const maxRetries = options.maxRetries || 3;
    let attempt = 0;

    while (attempt < maxRetries) {
      let resource = null;
      
      try {
        resource = await this.writePool.acquire();
        this.connectionStats.activeConnections++;

        return await tracingService.traceDBOperation('transaction', 'multi', async () => {
          // Start transaction
          const { data: txData, error: txError } = await resource.client.rpc('begin_transaction');
          if (txError) throw new Error(`Transaction start failed: ${txError.message}`);

          try {
            const results = [];
            
            for (const query of queries) {
              const result = await this.executeQueryInTransaction(resource.client, query);
              results.push(result);
            }

            // Commit transaction
            const { error: commitError } = await resource.client.rpc('commit_transaction');
            if (commitError) throw new Error(`Transaction commit failed: ${commitError.message}`);

            return results;

          } catch (error) {
            // Rollback on error
            const { error: rollbackError } = await resource.client.rpc('rollback_transaction');
            if (rollbackError) {
              logger.error('Transaction rollback failed:', rollbackError);
            }
            throw error;
          }
        });

      } catch (error) {
        attempt++;
        
        if (attempt >= maxRetries) {
          this.connectionStats.errorCount++;
          logger.error(`Transaction failed after ${maxRetries} attempts:`, error);
          throw error;
        }
        
        logger.warn(`Transaction attempt ${attempt} failed, retrying:`, error.message);
        await new Promise(resolve => setTimeout(resolve, 100 * attempt)); // Exponential backoff
      } finally {
        if (resource) {
          await this.writePool.release(resource);
          this.connectionStats.activeConnections--;
        }
      }
    }
  }

  /**
   * Execute query within existing transaction
   */
  async executeQueryInTransaction(client, query) {
    if (query.type === 'select') {
      let queryBuilder = client.from(query.table).select(query.select);
      if (query.filters) {
        queryBuilder = this.applyFilters(queryBuilder, query.filters);
      }
      return await queryBuilder;
    } else if (query.type === 'insert') {
      return await client.from(query.table).insert(query.data);
    } else if (query.type === 'update') {
      let queryBuilder = client.from(query.table).update(query.data);
      if (query.filters) {
        queryBuilder = this.applyFilters(queryBuilder, query.filters);
      }
      return await queryBuilder;
    } else if (query.type === 'delete') {
      let queryBuilder = client.from(query.table).delete();
      if (query.filters) {
        queryBuilder = this.applyFilters(queryBuilder, query.filters);
      }
      return await queryBuilder;
    }
  }

  /**
   * Apply filters to query builder
   */
  applyFilters(queryBuilder, filters) {
    for (const filter of filters) {
      switch (filter.operator) {
        case 'eq':
          queryBuilder = queryBuilder.eq(filter.column, filter.value);
          break;
        case 'neq':
          queryBuilder = queryBuilder.neq(filter.column, filter.value);
          break;
        case 'gt':
          queryBuilder = queryBuilder.gt(filter.column, filter.value);
          break;
        case 'gte':
          queryBuilder = queryBuilder.gte(filter.column, filter.value);
          break;
        case 'lt':
          queryBuilder = queryBuilder.lt(filter.column, filter.value);
          break;
        case 'lte':
          queryBuilder = queryBuilder.lte(filter.column, filter.value);
          break;
        case 'like':
          queryBuilder = queryBuilder.like(filter.column, filter.value);
          break;
        case 'ilike':
          queryBuilder = queryBuilder.ilike(filter.column, filter.value);
          break;
        case 'in':
          queryBuilder = queryBuilder.in(filter.column, filter.value);
          break;
        case 'is':
          queryBuilder = queryBuilder.is(filter.column, filter.value);
          break;
        default:
          logger.warn(`Unknown filter operator: ${filter.operator}`);
      }
    }
    return queryBuilder;
  }

  /**
   * Query cache management
   */
  hashQuery(query, params) {
    const crypto = require('crypto');
    const queryString = JSON.stringify({ query, params });
    return crypto.createHash('md5').update(queryString).digest('hex');
  }

  getFromQueryCache(queryHash) {
    const cached = this.queryCache.get(queryHash);
    if (cached && Date.now() < cached.expires) {
      cached.result._metadata = {
        ...cached.result._metadata,
        cached: true,
        cacheAge: Date.now() - cached.timestamp
      };
      return cached.result;
    }
    if (cached) {
      this.queryCache.delete(queryHash);
    }
    return null;
  }

  addToQueryCache(queryHash, result, ttl = this.queryCacheTTL) {
    if (this.queryCache.size >= this.maxQueryCacheSize) {
      // Remove oldest entries
      const entries = Array.from(this.queryCache.entries());
      entries.sort((a, b) => a[1].timestamp - b[1].timestamp);
      for (let i = 0; i < Math.floor(this.maxQueryCacheSize * 0.2); i++) {
        this.queryCache.delete(entries[i][0]);
      }
    }

    this.queryCache.set(queryHash, {
      result: JSON.parse(JSON.stringify(result)), // Deep clone
      timestamp: Date.now(),
      expires: Date.now() + ttl
    });
  }

  /**
   * Clear query cache
   */
  clearQueryCache(pattern) {
    if (pattern) {
      for (const [key] of this.queryCache) {
        if (key.includes(pattern)) {
          this.queryCache.delete(key);
        }
      }
    } else {
      this.queryCache.clear();
    }
  }

  /**
   * Database helper methods for common operations
   */
  async getUser(userId) {
    return await this.executeRead({
      type: 'select',
      table: 'users',
      select: '*',
      filters: [{ column: 'id', operator: 'eq', value: userId }]
    });
  }

  async getUserWardrobe(userId, options = {}) {
    return await this.executeRead({
      type: 'select',
      table: 'wardrobe_items',
      select: '*',
      filters: [{ column: 'user_id', operator: 'eq', value: userId }],
      orderBy: { column: 'created_at', ascending: false },
      limit: options.limit || 50,
      offset: options.offset || 0
    });
  }

  async getUserLooks(userId, options = {}) {
    return await this.executeRead({
      type: 'select',
      table: 'looks',
      select: '*',
      filters: [{ column: 'user_id', operator: 'eq', value: userId }],
      orderBy: { column: 'created_at', ascending: false },
      limit: options.limit || 20,
      offset: options.offset || 0
    });
  }

  async createRender(renderData) {
    return await this.executeWrite({
      type: 'insert',
      table: 'renders'
    }, renderData);
  }

  async updateRenderStatus(renderId, status, resultData = {}) {
    return await this.executeWrite({
      type: 'update',
      table: 'renders',
      filters: [{ column: 'id', operator: 'eq', value: renderId }]
    }, { status, ...resultData, updated_at: new Date().toISOString() });
  }

  /**
   * Performance monitoring
   */
  startMonitoring() {
    setInterval(() => {
      this.updateConnectionStats();
    }, 30000); // Update every 30 seconds

    setInterval(() => {
      this.cleanupQueryCache();
    }, 300000); // Cleanup every 5 minutes
  }

  updateConnectionStats() {
    if (this.writePool) {
      this.connectionStats.activeConnections = this.writePool.borrowed + (this.readPool ? this.readPool.borrowed : 0);
      this.connectionStats.idleConnections = this.writePool.available + (this.readPool ? this.readPool.available : 0);
      this.connectionStats.waitingRequests = this.writePool.pending + (this.readPool ? this.readPool.pending : 0);
    }
  }

  cleanupQueryCache() {
    const now = Date.now();
    let cleanedCount = 0;
    
    for (const [key, value] of this.queryCache.entries()) {
      if (now > value.expires) {
        this.queryCache.delete(key);
        cleanedCount++;
      }
    }
    
    if (cleanedCount > 0) {
      logger.debug(`Cleaned up ${cleanedCount} expired cache entries`);
    }
  }

  /**
   * Get comprehensive database statistics
   */
  getStats() {
    const cacheSize = this.queryCache.size;
    const cacheHitRate = this.connectionStats.cacheHits + this.connectionStats.cacheMisses > 0
      ? ((this.connectionStats.cacheHits / (this.connectionStats.cacheHits + this.connectionStats.cacheMisses)) * 100).toFixed(2)
      : 0;

    return {
      connections: this.connectionStats,
      queryCache: {
        size: cacheSize,
        maxSize: this.maxQueryCacheSize,
        hitRate: `${cacheHitRate}%`,
        ttl: `${this.queryCacheTTL / 1000}s`
      },
      pools: {
        write: this.writePool ? {
          size: this.writePool.size,
          available: this.writePool.available,
          borrowed: this.writePool.borrowed,
          pending: this.writePool.pending,
          min: this.writePool.min,
          max: this.writePool.max
        } : null,
        read: this.readPool ? {
          size: this.readPool.size,
          available: this.readPool.available,
          borrowed: this.readPool.borrowed,
          pending: this.readPool.pending,
          min: this.readPool.min,
          max: this.readPool.max
        } : null
      }
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const startTime = Date.now();
      
      // Test both pools
      const writeTest = this.writePool ? this.executeWrite({
        type: 'select',
        table: 'users',
        select: '1',
        filters: []
      }, {}, { skipCache: true, limit: 1 }) : Promise.resolve({ status: 'ok' });

      const readTest = this.readPool ? this.executeRead({
        type: 'select',
        table: 'users',
        select: '1',
        filters: []
      }, {}, { skipCache: true, limit: 1 }) : Promise.resolve({ status: 'ok' });

      await Promise.all([writeTest, readTest]);
      
      const responseTime = Date.now() - startTime;
      
      return {
        status: 'healthy',
        responseTime: `${responseTime}ms`,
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
   * Graceful shutdown
   */
  async shutdown() {
    try {
      logger.info('Shutting down database service...');
      
      if (this.writePool) {
        await this.writePool.drain();
        await this.writePool.clear();
      }
      
      if (this.readPool) {
        await this.readPool.drain();
        await this.readPool.clear();
      }
      
      this.queryCache.clear();
      
      logger.info('Database service shutdown completed');
    } catch (error) {
      logger.error('Database service shutdown error:', error);
    }
  }
}

// Export singleton instance
const databaseService = new DatabaseService();

module.exports = databaseService;