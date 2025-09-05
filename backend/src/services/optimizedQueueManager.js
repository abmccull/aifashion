const Bull = require('bull');
const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');
const cacheService = require('./cache');

/**
 * High-Performance Queue Manager
 * Features: Priority queues, job batching, circuit breakers, and intelligent scheduling
 * Target: <2s try-on generation with efficient job processing
 */
class OptimizedQueueManager {
  constructor() {
    this.redis = null;
    this.queues = {};
    this.isInitialized = false;
    
    // Priority levels (lower number = higher priority)
    this.priorities = {
      CRITICAL: 1,    // Subscriber try-ons
      HIGH: 2,        // Free user try-ons
      MEDIUM: 5,      // Background processing
      LOW: 10,        // Batch operations
      MAINTENANCE: 20 // Cleanup tasks
    };
    
    // Circuit breaker states
    this.circuitBreakers = new Map();
    
    // Job batching configuration
    this.batchConfig = {
      imageProcessing: { size: 5, timeout: 2000 },
      emailNotifications: { size: 10, timeout: 5000 },
      webhookDelivery: { size: 3, timeout: 3000 }
    };
    
    // Performance metrics
    this.metrics = {
      processed: 0,
      failed: 0,
      avgProcessingTime: 0,
      batchesProcessed: 0,
      circuitBreakerTrips: 0
    };
    
    this.batchQueues = new Map();
    this.scheduledCleanup = null;
  }

  /**
   * Initialize with enhanced configuration
   */
  async initialize() {
    if (this.isInitialized) return;

    try {
      await this.initializeRedis();
      await this.initializeQueues();
      await this.setupCircuitBreakers();
      await this.initializeBatching();
      await this.startPerformanceMonitoring();
      
      this.isInitialized = true;
      logger.info('Optimized Queue Manager initialized successfully');
    } catch (error) {
      logger.error('Optimized Queue Manager initialization failed:', error);
      throw error;
    }
  }

  async initializeRedis() {
    this.redis = new Redis({
      host: config.REDIS.HOST,
      port: config.REDIS.PORT,
      password: config.REDIS.PASSWORD,
      db: config.REDIS.DB || 0,
      retryDelayOnFailover: 100,
      enableReadyCheck: false,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      keepAlive: 30000,
      connectTimeout: 10000,
      commandTimeout: 5000,
      // Enhanced configuration for high performance
      maxMemoryPolicy: 'allkeys-lru',
      keyPrefix: 'queue:',
      enableOfflineQueue: false
    });

    await this.redis.connect();
    
    // Enable keyspace notifications for monitoring
    await this.redis.config('SET', 'notify-keyspace-events', 'KEA');
  }

  async initializeQueues() {
    const redisConfig = {
      redis: {
        host: config.REDIS.HOST,
        port: config.REDIS.PORT,
        password: config.REDIS.PASSWORD,
        db: config.REDIS.DB || 0,
        maxRetriesPerRequest: 3
      },
      defaultJobOptions: {
        removeOnComplete: 20,
        removeOnFail: 10,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        }
      }
    };

    // High-priority render queue with optimized settings
    this.queues.render = new Bull('render-priority', {
      ...redisConfig,
      settings: {
        stalledInterval: 15 * 1000,    // Check for stalled jobs every 15s
        maxStalledCount: 1,
        retryProcessDelay: 2 * 1000
      }
    });

    // Image processing queue with batching capability
    this.queues.imageProcessing = new Bull('image-batch', {
      ...redisConfig,
      settings: {
        stalledInterval: 10 * 1000,
        maxStalledCount: 2,
        retryProcessDelay: 1 * 1000
      }
    });

    // Background tasks queue
    this.queues.background = new Bull('background-tasks', {
      ...redisConfig,
      settings: {
        stalledInterval: 60 * 1000,
        maxStalledCount: 3,
        retryProcessDelay: 10 * 1000
      }
    });

    // Notification queue with batching
    this.queues.notifications = new Bull('notifications-batch', {
      ...redisConfig,
      settings: {
        stalledInterval: 30 * 1000,
        maxStalledCount: 2,
        retryProcessDelay: 5 * 1000
      }
    });

    await this.setupQueueProcessors();
    await this.setupQueueMonitoring();
  }

  async setupQueueProcessors() {
    // Render queue with intelligent concurrency
    this.queues.render.process('priority-render', this.getDynamicConcurrency('render'), async (job) => {
      return await this.processRenderJob(job);
    });

    // Image processing with batching
    this.queues.imageProcessing.process('batch-images', 3, async (job) => {
      return await this.processBatchedImages(job);
    });

    // Background tasks with lower priority
    this.queues.background.process('background-task', 2, async (job) => {
      return await this.processBackgroundTask(job);
    });

    // Notifications with batching
    this.queues.notifications.process('batch-notifications', 2, async (job) => {
      return await this.processBatchedNotifications(job);
    });
  }

  /**
   * Dynamic concurrency based on system load
   */
  getDynamicConcurrency(queueType) {
    const baseConfig = {
      render: config.QUEUE.RENDER_CONCURRENCY || 2,
      image: config.QUEUE.IMAGE_CONCURRENCY || 5,
      background: 1,
      notifications: 2
    };

    // Adjust based on current system load
    const currentLoad = this.getCurrentSystemLoad();
    const adjustment = currentLoad > 0.8 ? 0.5 : (currentLoad < 0.3 ? 1.5 : 1.0);
    
    return Math.max(1, Math.floor(baseConfig[queueType] * adjustment));
  }

  getCurrentSystemLoad() {
    // This would integrate with actual system monitoring
    // For now, return a simulated load based on active jobs
    const totalActive = Object.values(this.queues).reduce(async (sum, queue) => {
      const active = await queue.getActive();
      return sum + active.length;
    }, 0);
    
    return Math.min(1.0, totalActive / 20); // Assume 20 is max capacity
  }

  /**
   * Circuit breaker implementation
   */
  async setupCircuitBreakers() {
    const services = ['ai-render', 'image-processor', 'email-service', 'webhook-delivery'];
    
    for (const service of services) {
      this.circuitBreakers.set(service, {
        state: 'CLOSED', // CLOSED, OPEN, HALF_OPEN
        failureCount: 0,
        successCount: 0,
        threshold: 5,
        resetTimeout: 60000, // 1 minute
        monitoringPeriod: 30000, // 30 seconds
        lastFailureTime: null
      });
    }
  }

  async executeWithCircuitBreaker(serviceName, operation) {
    const breaker = this.circuitBreakers.get(serviceName);
    
    if (!breaker) {
      return await operation();
    }

    // Check if circuit is open
    if (breaker.state === 'OPEN') {
      if (Date.now() - breaker.lastFailureTime < breaker.resetTimeout) {
        throw new Error(`Circuit breaker is OPEN for ${serviceName}`);
      } else {
        breaker.state = 'HALF_OPEN';
        breaker.failureCount = 0;
      }
    }

    try {
      const result = await operation();
      
      // Success - reset or close circuit
      breaker.successCount++;
      if (breaker.state === 'HALF_OPEN' && breaker.successCount >= 3) {
        breaker.state = 'CLOSED';
        breaker.failureCount = 0;
      }
      
      return result;
    } catch (error) {
      breaker.failureCount++;
      breaker.lastFailureTime = Date.now();
      
      // Trip circuit if threshold exceeded
      if (breaker.failureCount >= breaker.threshold) {
        breaker.state = 'OPEN';
        this.metrics.circuitBreakerTrips++;
        logger.warn(`Circuit breaker OPENED for ${serviceName}`, {
          failures: breaker.failureCount,
          threshold: breaker.threshold
        });
      }
      
      throw error;
    }
  }

  /**
   * Job batching system
   */
  async initializeBatching() {
    for (const [queueType, config] of Object.entries(this.batchConfig)) {
      const batchQueue = {
        jobs: [],
        timer: null,
        processing: false
      };
      
      this.batchQueues.set(queueType, batchQueue);
    }
  }

  async addToBatch(queueType, jobData, options = {}) {
    const batch = this.batchQueues.get(queueType);
    if (!batch) {
      throw new Error(`Unknown batch queue type: ${queueType}`);
    }

    batch.jobs.push({ data: jobData, options });

    const config = this.batchConfig[queueType];
    
    // Process batch if size limit reached
    if (batch.jobs.length >= config.size) {
      await this.processBatch(queueType);
    } else if (!batch.timer) {
      // Set timeout to process partial batch
      batch.timer = setTimeout(() => {
        this.processBatch(queueType);
      }, config.timeout);
    }
  }

  async processBatch(queueType) {
    const batch = this.batchQueues.get(queueType);
    if (!batch || batch.processing || batch.jobs.length === 0) {
      return;
    }

    batch.processing = true;
    if (batch.timer) {
      clearTimeout(batch.timer);
      batch.timer = null;
    }

    const jobs = [...batch.jobs];
    batch.jobs = [];

    try {
      logger.info(`Processing batch of ${jobs.length} ${queueType} jobs`);
      
      switch (queueType) {
        case 'imageProcessing':
          await this.processBatchedImageJobs(jobs);
          break;
        case 'emailNotifications':
          await this.processBatchedEmailJobs(jobs);
          break;
        case 'webhookDelivery':
          await this.processBatchedWebhookJobs(jobs);
          break;
      }
      
      this.metrics.batchesProcessed++;
    } catch (error) {
      logger.error(`Batch processing failed for ${queueType}:`, error);
      // Re-queue individual jobs on batch failure
      for (const job of jobs) {
        await this.addIndividualJob(queueType, job.data, job.options);
      }
    } finally {
      batch.processing = false;
    }
  }

  /**
   * Intelligent job scheduling
   */
  async addRenderJob(jobData, options = {}) {
    await this.ensureInitialized();

    // Determine priority based on user subscription and system load
    const priority = await this.calculateJobPriority(jobData, 'render');
    
    // Check if similar job is already queued (deduplication)
    const duplicateKey = `render:${jobData.userId}:${jobData.baseLookId}:${jobData.garmentId}`;
    const existing = await cacheService.get(duplicateKey);
    
    if (existing) {
      logger.info('Duplicate render job detected, returning existing job', { existingJobId: existing });
      return await this.queues.render.getJob(existing);
    }

    const enhancedOptions = {
      priority,
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      timeout: 120000, // 2 minutes
      removeOnComplete: priority <= this.priorities.HIGH ? 25 : 10,
      removeOnFail: priority <= this.priorities.HIGH ? 10 : 5,
      ...options
    };

    const job = await this.queues.render.add('priority-render', {
      ...jobData,
      priority,
      queuedAt: Date.now()
    }, enhancedOptions);

    // Cache job to prevent duplicates
    await cacheService.set(duplicateKey, job.id, 300); // 5 minutes

    logger.info('High-priority render job queued', {
      jobId: job.id,
      renderId: jobData.renderId,
      priority,
      estimatedWaitTime: await this.estimateWaitTime('render', priority)
    });

    return job;
  }

  async calculateJobPriority(jobData, jobType) {
    // Premium users get higher priority
    if (jobData.userSubscription === 'premium') {
      return this.priorities.CRITICAL;
    }
    
    // Check user's recent activity
    const recentJobs = await this.getUserRecentJobCount(jobData.userId);
    if (recentJobs < 3) {
      return this.priorities.HIGH;
    }
    
    // Default priority based on job type
    switch (jobType) {
      case 'render': return this.priorities.MEDIUM;
      case 'image': return this.priorities.MEDIUM;
      case 'notification': return this.priorities.LOW;
      default: return this.priorities.LOW;
    }
  }

  async getUserRecentJobCount(userId) {
    const cacheKey = `user_jobs_${userId}`;
    const cached = await cacheService.get(cacheKey);
    
    if (cached) {
      return cached;
    }
    
    // This would query the database for recent job count
    const count = 0; // Placeholder
    await cacheService.set(cacheKey, count, 300); // 5 minutes
    
    return count;
  }

  async estimateWaitTime(queueType, priority) {
    const queue = this.queues[queueType];
    if (!queue) return 0;

    const [waiting, active] = await Promise.all([
      queue.getWaiting(),
      queue.getActive()
    ]);

    // Calculate based on jobs ahead with higher or equal priority
    const jobsAhead = waiting.filter(job => 
      (job.opts?.priority || 10) <= priority
    ).length;

    // Estimate processing time per job based on historical data
    const avgProcessingTime = this.getAverageProcessingTime(queueType);
    const concurrency = this.getDynamicConcurrency(queueType);
    
    return Math.ceil((jobsAhead + active.length) / concurrency) * avgProcessingTime;
  }

  getAverageProcessingTime(queueType) {
    // Historical averages in milliseconds
    const averages = {
      render: 45000,      // 45 seconds
      imageProcessing: 5000,  // 5 seconds
      background: 10000,  // 10 seconds
      notifications: 2000 // 2 seconds
    };
    
    return averages[queueType] || 10000;
  }

  /**
   * Enhanced job processors
   */
  async processRenderJob(job) {
    const startTime = Date.now();
    
    try {
      logger.info(`Processing render job ${job.id}`, {
        jobId: job.id,
        priority: job.data.priority,
        renderId: job.data.renderId
      });

      // Update progress
      await job.progress(10);

      const result = await this.executeWithCircuitBreaker('ai-render', async () => {
        // Load AI pipeline service
        const { virtualTryOn } = require('./virtualTryOn');
        
        await job.progress(30);
        
        // Process the render with caching
        const cacheKey = `render_result_${job.data.renderId}`;
        const cached = await cacheService.getRenderResult(cacheKey);
        
        if (cached) {
          await job.progress(90);
          return cached;
        }
        
        await job.progress(50);
        
        const renderResult = await virtualTryOn.processRender({
          baseLookId: job.data.baseLookId,
          garmentId: job.data.garmentId,
          userId: job.data.userId,
          options: job.data.options
        });
        
        await job.progress(80);
        
        // Cache the result
        await cacheService.cacheRenderResult(cacheKey, renderResult);
        
        await job.progress(90);
        
        return renderResult;
      });

      await job.progress(100);

      const processingTime = Date.now() - startTime;
      this.updateProcessingMetrics(processingTime, true);

      logger.info(`Render job ${job.id} completed in ${processingTime}ms`, {
        jobId: job.id,
        processingTime,
        success: true
      });

      return {
        success: true,
        result,
        processingTime
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      this.updateProcessingMetrics(processingTime, false);

      logger.error(`Render job ${job.id} failed after ${processingTime}ms`, {
        jobId: job.id,
        error: error.message,
        processingTime
      });

      throw error;
    }
  }

  async processBatchedImages(job) {
    const { images } = job.data;
    const results = [];

    for (const imageData of images) {
      try {
        const result = await this.executeWithCircuitBreaker('image-processor', async () => {
          const { imageOptimizer } = require('./imageOptimizer');
          return await imageOptimizer.optimizeImage(imageData.buffer, imageData.options);
        });
        
        results.push({ id: imageData.id, success: true, result });
      } catch (error) {
        results.push({ id: imageData.id, success: false, error: error.message });
      }
    }

    return { batchSize: images.length, results };
  }

  async processBatchedNotifications(job) {
    const { notifications } = job.data;
    const results = [];

    // Group notifications by type for efficient processing
    const grouped = notifications.reduce((acc, notif) => {
      acc[notif.type] = acc[notif.type] || [];
      acc[notif.type].push(notif);
      return acc;
    }, {});

    for (const [type, notifs] of Object.entries(grouped)) {
      try {
        const result = await this.executeWithCircuitBreaker('email-service', async () => {
          // Process notifications of the same type together
          return await this.processNotificationBatch(type, notifs);
        });
        
        results.push({ type, count: notifs.length, success: true, result });
      } catch (error) {
        results.push({ type, count: notifs.length, success: false, error: error.message });
      }
    }

    return { totalNotifications: notifications.length, results };
  }

  async processNotificationBatch(type, notifications) {
    // This would integrate with email/push notification services
    logger.info(`Processing ${notifications.length} ${type} notifications`);
    
    // Simulate batch processing
    return { sent: notifications.length, type };
  }

  /**
   * Performance monitoring and metrics
   */
  async startPerformanceMonitoring() {
    // Monitor queue health every 30 seconds
    setInterval(async () => {
      await this.monitorQueueHealth();
    }, 30000);

    // Clean up completed jobs every hour
    this.scheduledCleanup = setInterval(async () => {
      await this.performMaintenance();
    }, 60 * 60 * 1000);
  }

  async monitorQueueHealth() {
    for (const [name, queue] of Object.entries(this.queues)) {
      try {
        const [waiting, active, completed, failed] = await Promise.all([
          queue.getWaiting(),
          queue.getActive(),
          queue.getCompleted(),
          queue.getFailed()
        ]);

        const health = {
          queue: name,
          waiting: waiting.length,
          active: active.length,
          completed: completed.length,
          failed: failed.length,
          timestamp: Date.now()
        };

        // Alert on unhealthy conditions
        if (waiting.length > 100 || failed.length > 10) {
          logger.warn('Queue health alert', health);
        }

        // Update metrics
        await cacheService.set(`queue_health_${name}`, health, 300);

      } catch (error) {
        logger.error(`Queue health check failed for ${name}:`, error);
      }
    }
  }

  updateProcessingMetrics(processingTime, success) {
    this.metrics.processed++;
    if (!success) this.metrics.failed++;

    // Update rolling average
    this.metrics.avgProcessingTime = 
      (this.metrics.avgProcessingTime * (this.metrics.processed - 1) + processingTime) / 
      this.metrics.processed;
  }

  async performMaintenance() {
    logger.info('Starting queue maintenance...');

    for (const [name, queue] of Object.entries(this.queues)) {
      try {
        // Clean old completed jobs
        await queue.clean(6 * 60 * 60 * 1000, 'completed', 100); // 6 hours, keep 100
        
        // Clean old failed jobs
        await queue.clean(24 * 60 * 60 * 1000, 'failed', 50); // 24 hours, keep 50
        
        logger.info(`Maintenance completed for queue ${name}`);
      } catch (error) {
        logger.error(`Maintenance failed for queue ${name}:`, error);
      }
    }
  }

  /**
   * Health check and metrics
   */
  async healthCheck() {
    try {
      await this.ensureInitialized();
      
      const health = {
        status: 'healthy',
        redis: await this.redis.ping() === 'PONG' ? 'connected' : 'disconnected',
        queues: {},
        circuitBreakers: {},
        metrics: this.metrics,
        timestamp: new Date().toISOString()
      };

      // Check each queue
      for (const [name, queue] of Object.entries(this.queues)) {
        const stats = await this.getSingleQueueStats(queue, name);
        health.queues[name] = stats;
      }

      // Check circuit breakers
      for (const [service, breaker] of this.circuitBreakers.entries()) {
        health.circuitBreakers[service] = {
          state: breaker.state,
          failures: breaker.failureCount,
          lastFailure: breaker.lastFailureTime
        };
      }

      return health;
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  async getSingleQueueStats(queue, name) {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaiting(),
      queue.getActive(),
      queue.getCompleted(),
      queue.getFailed(),
      queue.getDelayed()
    ]);

    return {
      name,
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length,
      delayed: delayed.length,
      total: waiting.length + active.length + completed.length + failed.length + delayed.length
    };
  }

  getMetrics() {
    return {
      ...this.metrics,
      successRate: this.metrics.processed > 0 ? 
        ((this.metrics.processed - this.metrics.failed) / this.metrics.processed * 100).toFixed(2) + '%' : '0%',
      circuitBreakers: Array.from(this.circuitBreakers.entries()).map(([name, breaker]) => ({
        name,
        state: breaker.state,
        failures: breaker.failureCount
      }))
    };
  }

  /**
   * Utility methods
   */
  async ensureInitialized() {
    if (!this.isInitialized) {
      await this.initialize();
    }
  }

  async close() {
    logger.info('Closing Optimized Queue Manager...');

    if (this.scheduledCleanup) {
      clearInterval(this.scheduledCleanup);
    }

    // Close all queues
    for (const [name, queue] of Object.entries(this.queues)) {
      try {
        await queue.close();
        logger.info(`Queue ${name} closed`);
      } catch (error) {
        logger.error(`Failed to close queue ${name}:`, error);
      }
    }

    // Close Redis connection
    if (this.redis) {
      await this.redis.disconnect();
      logger.info('Redis connection closed');
    }

    this.isInitialized = false;
    logger.info('Optimized Queue Manager closed successfully');
  }
}

// Export singleton instance
module.exports = new OptimizedQueueManager();