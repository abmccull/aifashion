const Bull = require('bull');
const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');
const tracingService = require('./tracing');
const auditLogger = require('./auditLogger');

/**
 * Enterprise Queue Management System
 * High-performance job processing with priority handling, dead letter queues, and intelligent scaling
 */
class EnterpriseQueueManager {
  constructor() {
    this.redis = null;
    this.queues = new Map();
    this.workers = new Map();
    this.schedulers = new Map();
    
    // Queue definitions with priority and configuration
    this.queueConfigs = {
      'render-priority': {
        priority: 10,
        concurrency: 3,
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 50,
        removeOnFail: 100,
        jobTimeoutMs: 300000, // 5 minutes
        delayedRetry: true,
        rateLimiter: { max: 10, duration: 60000 } // 10 jobs per minute
      },
      'render-standard': {
        priority: 5,
        concurrency: 5,
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 25,
        removeOnFail: 50,
        jobTimeoutMs: 180000, // 3 minutes
        rateLimiter: { max: 20, duration: 60000 } // 20 jobs per minute
      },
      'render-bulk': {
        priority: 2,
        concurrency: 2,
        attempts: 3,
        backoff: { type: 'fixed', delay: 5000 },
        removeOnComplete: 10,
        removeOnFail: 25,
        jobTimeoutMs: 600000, // 10 minutes
        rateLimiter: { max: 5, duration: 60000 } // 5 jobs per minute
      },
      'email-notifications': {
        priority: 7,
        concurrency: 10,
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
        removeOnComplete: 100,
        removeOnFail: 50,
        jobTimeoutMs: 30000, // 30 seconds
        rateLimiter: { max: 100, duration: 60000 } // 100 emails per minute
      },
      'webhook-delivery': {
        priority: 6,
        concurrency: 8,
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 50,
        removeOnFail: 100,
        jobTimeoutMs: 60000, // 1 minute
        rateLimiter: { max: 50, duration: 60000 } // 50 webhooks per minute
      },
      'analytics-processing': {
        priority: 3,
        concurrency: 3,
        attempts: 2,
        backoff: { type: 'fixed', delay: 10000 },
        removeOnComplete: 20,
        removeOnFail: 10,
        jobTimeoutMs: 120000, // 2 minutes
        rateLimiter: { max: 10, duration: 60000 } // 10 jobs per minute
      },
      'cache-warming': {
        priority: 1,
        concurrency: 2,
        attempts: 1,
        backoff: { type: 'fixed', delay: 30000 },
        removeOnComplete: 5,
        removeOnFail: 5,
        jobTimeoutMs: 300000, // 5 minutes
        rateLimiter: { max: 5, duration: 300000 } // 5 jobs per 5 minutes
      },
      'dead-letter': {
        priority: 1,
        concurrency: 1,
        attempts: 1,
        removeOnComplete: 1000,
        removeOnFail: 1000,
        jobTimeoutMs: 60000 // 1 minute
      }
    };
    
    // Performance metrics
    this.metrics = {
      totalJobs: 0,
      completedJobs: 0,
      failedJobs: 0,
      activeJobs: 0,
      waitingJobs: 0,
      delayedJobs: 0,
      stuckJobs: 0,
      processingTimes: new Map(),
      errorRates: new Map(),
      throughput: new Map()
    };
    
    // Circuit breaker state
    this.circuitBreakers = new Map();
    
    // Job routing rules
    this.routingRules = this.initializeRoutingRules();
  }

  /**
   * Initialize the queue management system
   */
  async initialize() {
    try {
      logger.info('Initializing Enterprise Queue Management System...');

      // Initialize Redis connection
      this.redis = new Redis({
        host: config.REDIS.HOST,
        port: config.REDIS.PORT,
        password: config.REDIS.PASSWORD,
        db: config.REDIS.DB + 1, // Use separate DB for queues
        maxRetriesPerRequest: 3,
        retryDelayOnFailover: 100,
        enableReadyCheck: false,
        lazyConnect: true,
        keepAlive: 30000
      });

      // Initialize all queues
      await this.initializeQueues();
      
      // Setup queue monitoring
      this.setupQueueMonitoring();
      
      // Start queue processors
      await this.startQueueProcessors();
      
      // Setup queue schedulers
      this.setupSchedulers();
      
      // Start metrics collection
      this.startMetricsCollection();

      logger.info('Enterprise Queue Management System initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize queue management system:', error);
      throw error;
    }
  }

  /**
   * Initialize all queues with their configurations
   */
  async initializeQueues() {
    for (const [queueName, config] of Object.entries(this.queueConfigs)) {
      const queue = new Bull(queueName, {
        redis: {
          host: this.redis.options.host,
          port: this.redis.options.port,
          password: this.redis.options.password,
          db: this.redis.options.db
        },
        defaultJobOptions: {
          attempts: config.attempts,
          backoff: config.backoff,
          removeOnComplete: config.removeOnComplete,
          removeOnFail: config.removeOnFail,
          delay: 0
        },
        settings: {
          stalledInterval: 30000, // 30 seconds
          maxStalledCount: 1,
          retryProcessDelay: 5000
        }
      });

      // Setup rate limiting
      if (config.rateLimiter) {
        queue.setRateLimiter(config.rateLimiter);
      }

      this.queues.set(queueName, queue);
      
      // Initialize circuit breaker for this queue
      this.circuitBreakers.set(queueName, {
        failures: 0,
        lastFailureTime: null,
        state: 'CLOSED', // CLOSED, OPEN, HALF_OPEN
        threshold: 5,
        timeout: 60000 // 1 minute
      });

      logger.info(`Queue '${queueName}' initialized with concurrency: ${config.concurrency}`);
    }
  }

  /**
   * Setup comprehensive queue monitoring
   */
  setupQueueMonitoring() {
    for (const [queueName, queue] of this.queues.entries()) {
      // Job completion events
      queue.on('completed', (job, result) => {
        this.metrics.completedJobs++;
        this.recordJobCompletion(queueName, job, result);
        
        auditLogger.logSystemEvent('queue_job_completed', {
          queue_name: queueName,
          job_id: job.id,
          job_type: job.name,
          processing_time: job.processedOn ? Date.now() - job.processedOn : 0,
          result_size: JSON.stringify(result).length
        });
      });

      // Job failure events
      queue.on('failed', (job, err) => {
        this.metrics.failedJobs++;
        this.recordJobFailure(queueName, job, err);
        
        auditLogger.logSystemEvent('queue_job_failed', {
          queue_name: queueName,
          job_id: job.id,
          job_type: job.name,
          error_message: err.message,
          attempt_number: job.attemptsMade,
          max_attempts: job.opts.attempts
        });

        // Move to dead letter queue if max attempts reached
        if (job.attemptsMade >= job.opts.attempts) {
          this.moveToDeadLetterQueue(job, err);
        }
      });

      // Job stalled events
      queue.on('stalled', (job) => {
        this.metrics.stuckJobs++;
        logger.warn(`Job stalled in queue '${queueName}':`, {
          job_id: job.id,
          job_type: job.name,
          processing_time: job.processedOn ? Date.now() - job.processedOn : 0
        });

        auditLogger.logSecurityEvent('queue_job_stalled', {
          queue_name: queueName,
          job_id: job.id,
          threat_type: 'resource_exhaustion',
          severity: 'medium'
        });
      });

      // Job progress events
      queue.on('progress', (job, progress) => {
        logger.debug(`Job progress in '${queueName}':`, {
          job_id: job.id,
          progress: `${progress}%`
        });
      });

      // Global error events
      queue.on('error', (error) => {
        logger.error(`Queue '${queueName}' error:`, error);
        this.updateCircuitBreaker(queueName, false);
        
        auditLogger.logSecurityEvent('queue_error', {
          queue_name: queueName,
          error_message: error.message,
          threat_type: 'system_failure',
          severity: 'high'
        });
      });
    }
  }

  /**
   * Start queue processors with intelligent job routing
   */
  async startQueueProcessors() {
    for (const [queueName, queue] of this.queues.entries()) {
      const config = this.queueConfigs[queueName];
      
      // Skip dead letter queue (processed separately)
      if (queueName === 'dead-letter') continue;
      
      const processor = this.createJobProcessor(queueName);
      
      queue.process(config.concurrency, async (job) => {
        return await tracingService.traceQueueOperation('process', job.name, async () => {
          return await this.processJobWithCircuitBreaker(queueName, job, processor);
        }, {
          jobId: job.id,
          priority: job.opts.priority
        });
      });

      this.workers.set(queueName, processor);
      logger.info(`Started processor for queue '${queueName}' with ${config.concurrency} concurrent workers`);
    }

    // Setup dead letter queue processor
    await this.setupDeadLetterProcessor();
  }

  /**
   * Create job processor based on queue type
   */
  createJobProcessor(queueName) {
    switch (queueName) {
      case 'render-priority':
      case 'render-standard':
      case 'render-bulk':
        return this.createRenderProcessor();
        
      case 'email-notifications':
        return this.createEmailProcessor();
        
      case 'webhook-delivery':
        return this.createWebhookProcessor();
        
      case 'analytics-processing':
        return this.createAnalyticsProcessor();
        
      case 'cache-warming':
        return this.createCacheWarmingProcessor();
        
      default:
        return this.createGenericProcessor();
    }
  }

  /**
   * Process job with circuit breaker pattern
   */
  async processJobWithCircuitBreaker(queueName, job, processor) {
    const circuitBreaker = this.circuitBreakers.get(queueName);
    
    // Check circuit breaker state
    if (circuitBreaker.state === 'OPEN') {
      const timeSinceLastFailure = Date.now() - circuitBreaker.lastFailureTime;
      if (timeSinceLastFailure < circuitBreaker.timeout) {
        throw new Error(`Circuit breaker is OPEN for queue '${queueName}'`);
      } else {
        circuitBreaker.state = 'HALF_OPEN';
      }
    }

    try {
      const startTime = Date.now();
      const result = await processor(job);
      const processingTime = Date.now() - startTime;
      
      // Update metrics
      this.recordProcessingTime(queueName, processingTime);
      this.updateCircuitBreaker(queueName, true);
      
      return result;
    } catch (error) {
      this.updateCircuitBreaker(queueName, false);
      throw error;
    }
  }

  /**
   * Update circuit breaker state
   */
  updateCircuitBreaker(queueName, success) {
    const circuitBreaker = this.circuitBreakers.get(queueName);
    
    if (success) {
      circuitBreaker.failures = 0;
      circuitBreaker.state = 'CLOSED';
    } else {
      circuitBreaker.failures++;
      circuitBreaker.lastFailureTime = Date.now();
      
      if (circuitBreaker.failures >= circuitBreaker.threshold) {
        circuitBreaker.state = 'OPEN';
        logger.warn(`Circuit breaker opened for queue '${queueName}'`);
      }
    }
  }

  /**
   * Render job processor
   */
  createRenderProcessor() {
    return async (job) => {
      const { user_id, garment_id, user_image, options = {} } = job.data;
      
      // Update job progress
      await job.progress(10);
      
      // Simulate AI rendering process
      await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 3000));
      await job.progress(50);
      
      // More processing...
      await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));
      await job.progress(90);
      
      // Final result
      const result = {
        render_id: `render_${Date.now()}`,
        result_url: `https://cdn.nano-banana.com/renders/${user_id}/${Date.now()}.jpg`,
        thumbnail_url: `https://cdn.nano-banana.com/thumbs/${user_id}/${Date.now()}.jpg`,
        processing_time: 5000 + Math.random() * 2000,
        confidence_score: 0.85 + Math.random() * 0.15,
        metadata: {
          user_id,
          garment_id,
          options_used: options,
          ai_model_version: '2.1.0'
        }
      };
      
      await job.progress(100);
      return result;
    };
  }

  /**
   * Email processor
   */
  createEmailProcessor() {
    return async (job) => {
      const { to, subject, template, data } = job.data;
      
      // Simulate email sending
      await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 1000));
      
      return {
        message_id: `msg_${Date.now()}`,
        status: 'sent',
        recipient: to,
        sent_at: new Date().toISOString()
      };
    };
  }

  /**
   * Webhook processor
   */
  createWebhookProcessor() {
    return async (job) => {
      const { url, method = 'POST', payload, headers = {} } = job.data;
      
      // Simulate webhook delivery
      await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 700));
      
      return {
        webhook_id: `webhook_${Date.now()}`,
        status: 'delivered',
        response_code: 200,
        response_time: 450,
        delivered_at: new Date().toISOString()
      };
    };
  }

  /**
   * Analytics processor
   */
  createAnalyticsProcessor() {
    return async (job) => {
      const { event_type, data, time_range } = job.data;
      
      // Simulate analytics processing
      await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));
      
      return {
        analysis_id: `analysis_${Date.now()}`,
        event_type,
        metrics_computed: 15,
        insights_generated: 5,
        processed_at: new Date().toISOString()
      };
    };
  }

  /**
   * Cache warming processor
   */
  createCacheWarmingProcessor() {
    return async (job) => {
      const { cache_keys, strategy } = job.data;
      
      // Simulate cache warming
      await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 3000));
      
      return {
        warming_id: `warming_${Date.now()}`,
        keys_warmed: cache_keys?.length || 0,
        strategy_used: strategy,
        cache_hit_improvement: `${5 + Math.random() * 15}%`,
        warmed_at: new Date().toISOString()
      };
    };
  }

  /**
   * Generic processor fallback
   */
  createGenericProcessor() {
    return async (job) => {
      const processingTime = 500 + Math.random() * 1500;
      await new Promise(resolve => setTimeout(resolve, processingTime));
      
      return {
        job_id: job.id,
        status: 'completed',
        processing_time: processingTime,
        completed_at: new Date().toISOString()
      };
    };
  }

  /**
   * Setup dead letter queue processor
   */
  async setupDeadLetterProcessor() {
    const deadLetterQueue = this.queues.get('dead-letter');
    
    deadLetterQueue.process(1, async (job) => {
      const { original_job, original_queue, failure_reason, failed_at } = job.data;
      
      logger.error('Processing dead letter job:', {
        original_job_id: original_job.id,
        original_queue,
        failure_reason: failure_reason.message,
        failed_at
      });

      // Implement dead letter handling logic
      // - Notify administrators
      // - Attempt manual recovery
      // - Store for analysis
      
      auditLogger.logSystemEvent('dead_letter_processed', {
        original_job_id: original_job.id,
        original_queue,
        failure_reason: failure_reason.message,
        processing_time: Date.now() - new Date(failed_at).getTime()
      });

      return {
        status: 'processed',
        action: 'logged_for_analysis',
        processed_at: new Date().toISOString()
      };
    });
  }

  /**
   * Move failed job to dead letter queue
   */
  async moveToDeadLetterQueue(job, error) {
    try {
      const deadLetterQueue = this.queues.get('dead-letter');
      
      await deadLetterQueue.add('dead-letter-job', {
        original_job: {
          id: job.id,
          name: job.name,
          data: job.data,
          opts: job.opts,
          attempts_made: job.attemptsMade
        },
        original_queue: job.queue.name,
        failure_reason: {
          message: error.message,
          stack: error.stack
        },
        failed_at: new Date().toISOString()
      }, {
        delay: 60000, // Process after 1 minute
        attempts: 1
      });

      logger.info(`Moved job ${job.id} to dead letter queue`);
    } catch (dlqError) {
      logger.error('Failed to move job to dead letter queue:', dlqError);
    }
  }

  /**
   * Add job to appropriate queue with intelligent routing
   */
  async addJob(jobType, data, options = {}) {
    const queueName = this.routeJob(jobType, data, options);
    const queue = this.queues.get(queueName);
    
    if (!queue) {
      throw new Error(`Queue '${queueName}' not found`);
    }

    // Apply priority based on user tier and job type
    const priority = this.calculateJobPriority(jobType, data, options);
    
    const jobOptions = {
      priority,
      attempts: this.queueConfigs[queueName].attempts,
      backoff: this.queueConfigs[queueName].backoff,
      delay: options.delay || 0,
      ...options
    };

    const job = await queue.add(jobType, data, jobOptions);
    this.metrics.totalJobs++;
    
    auditLogger.logSystemEvent('queue_job_added', {
      queue_name: queueName,
      job_id: job.id,
      job_type: jobType,
      priority,
      user_id: data.user_id,
      estimated_processing_time: this.estimateProcessingTime(queueName, jobType)
    });

    return {
      job_id: job.id,
      queue_name: queueName,
      priority,
      estimated_completion: this.estimateCompletionTime(queueName),
      status: 'queued'
    };
  }

  /**
   * Intelligent job routing based on content and user tier
   */
  routeJob(jobType, data, options) {
    // User tier-based routing
    const userTier = data.user_tier || 'free';
    
    if (jobType.includes('render')) {
      if (userTier === 'enterprise' || options.priority === 'high') {
        return 'render-priority';
      } else if (Array.isArray(data.requests) || data.bulk === true) {
        return 'render-bulk';
      } else {
        return 'render-standard';
      }
    }
    
    // Route to specific queues based on job type
    for (const [pattern, queueName] of this.routingRules.entries()) {
      if (jobType.match(pattern)) {
        return queueName;
      }
    }
    
    return 'render-standard'; // Default queue
  }

  /**
   * Calculate job priority based on various factors
   */
  calculateJobPriority(jobType, data, options) {
    let priority = 5; // Base priority
    
    // User tier priority boost
    const userTier = data.user_tier || 'free';
    if (userTier === 'enterprise') priority += 5;
    else if (userTier === 'pro') priority += 3;
    else if (userTier === 'premium') priority += 2;
    
    // Job type priority
    if (jobType.includes('priority') || options.priority === 'high') {
      priority += 3;
    }
    
    // Time-sensitive jobs
    if (options.deadline && new Date(options.deadline) - Date.now() < 300000) { // < 5 minutes
      priority += 4;
    }
    
    // Business value priority
    if (data.business_value === 'critical') priority += 3;
    else if (data.business_value === 'high') priority += 2;
    
    return Math.min(priority, 10); // Cap at 10
  }

  /**
   * Initialize job routing rules
   */
  initializeRoutingRules() {
    const rules = new Map();
    
    rules.set(/^render.*priority$/i, 'render-priority');
    rules.set(/^render.*bulk$/i, 'render-bulk');
    rules.set(/^render/i, 'render-standard');
    rules.set(/^email/i, 'email-notifications');
    rules.set(/^webhook/i, 'webhook-delivery');
    rules.set(/^analytics/i, 'analytics-processing');
    rules.set(/^cache/i, 'cache-warming');
    
    return rules;
  }

  /**
   * Setup periodic schedulers for maintenance tasks
   */
  setupSchedulers() {
    // Queue cleanup scheduler
    this.schedulers.set('cleanup', setInterval(async () => {
      await this.performQueueCleanup();
    }, 300000)); // Every 5 minutes

    // Metrics aggregation scheduler
    this.schedulers.set('metrics', setInterval(async () => {
      await this.aggregateMetrics();
    }, 60000)); // Every minute

    // Dead job recovery scheduler
    this.schedulers.set('recovery', setInterval(async () => {
      await this.attemptJobRecovery();
    }, 600000)); // Every 10 minutes

    // Queue health check scheduler
    this.schedulers.set('healthcheck', setInterval(async () => {
      await this.performHealthChecks();
    }, 120000)); // Every 2 minutes
  }

  /**
   * Start metrics collection
   */
  startMetricsCollection() {
    setInterval(async () => {
      for (const [queueName, queue] of this.queues.entries()) {
        const waiting = await queue.getWaiting();
        const active = await queue.getActive();
        const completed = await queue.getCompleted();
        const failed = await queue.getFailed();
        const delayed = await queue.getDelayed();

        this.metrics.waitingJobs = waiting.length;
        this.metrics.activeJobs = active.length;
        
        // Calculate throughput
        const throughputKey = `${queueName}:${Date.now()}`;
        this.metrics.throughput.set(throughputKey, {
          completed: completed.length,
          failed: failed.length,
          timestamp: Date.now()
        });
      }
    }, 30000); // Every 30 seconds
  }

  /**
   * Record job completion metrics
   */
  recordJobCompletion(queueName, job, result) {
    const processingTime = job.finishedOn - job.processedOn;
    this.recordProcessingTime(queueName, processingTime);
  }

  /**
   * Record job failure metrics
   */
  recordJobFailure(queueName, job, error) {
    const errorKey = `${queueName}:${Date.now()}`;
    const errorRate = this.metrics.errorRates.get(queueName) || [];
    
    errorRate.push({
      timestamp: Date.now(),
      error_type: error.name,
      error_message: error.message,
      job_type: job.name
    });
    
    // Keep only last 100 errors
    if (errorRate.length > 100) {
      errorRate.splice(0, errorRate.length - 100);
    }
    
    this.metrics.errorRates.set(queueName, errorRate);
  }

  /**
   * Record processing time metrics
   */
  recordProcessingTime(queueName, processingTime) {
    const times = this.metrics.processingTimes.get(queueName) || [];
    times.push({ time: processingTime, timestamp: Date.now() });
    
    // Keep only last 1000 processing times
    if (times.length > 1000) {
      times.splice(0, times.length - 1000);
    }
    
    this.metrics.processingTimes.set(queueName, times);
  }

  /**
   * Estimate job completion time
   */
  estimateCompletionTime(queueName) {
    const queue = this.queues.get(queueName);
    if (!queue) return null;
    
    // Get current queue state
    const waiting = queue.getWaiting();
    const active = queue.getActive();
    const config = this.queueConfigs[queueName];
    
    // Calculate based on current load and processing times
    const avgProcessingTime = this.getAverageProcessingTime(queueName);
    const estimatedWaitTime = Math.ceil((waiting.length || 0) / config.concurrency) * avgProcessingTime;
    
    return new Date(Date.now() + estimatedWaitTime).toISOString();
  }

  /**
   * Estimate processing time for job type
   */
  estimateProcessingTime(queueName, jobType) {
    const avgTime = this.getAverageProcessingTime(queueName);
    
    // Adjust based on job type
    if (jobType.includes('bulk')) return avgTime * 3;
    if (jobType.includes('priority')) return avgTime * 0.7;
    
    return avgTime;
  }

  /**
   * Get average processing time for queue
   */
  getAverageProcessingTime(queueName) {
    const times = this.metrics.processingTimes.get(queueName);
    if (!times || times.length === 0) return 30000; // Default 30 seconds
    
    const recentTimes = times.filter(t => Date.now() - t.timestamp < 3600000); // Last hour
    if (recentTimes.length === 0) return 30000;
    
    const sum = recentTimes.reduce((acc, t) => acc + t.time, 0);
    return sum / recentTimes.length;
  }

  /**
   * Queue maintenance operations
   */
  async performQueueCleanup() {
    try {
      for (const [queueName, queue] of this.queues.entries()) {
        // Clean completed jobs beyond retention limit
        const completed = await queue.getCompleted();
        const config = this.queueConfigs[queueName];
        
        if (completed.length > config.removeOnComplete) {
          const toRemove = completed.slice(0, completed.length - config.removeOnComplete);
          for (const job of toRemove) {
            await job.remove();
          }
        }

        // Clean failed jobs beyond retention limit
        const failed = await queue.getFailed();
        if (failed.length > config.removeOnFail) {
          const toRemove = failed.slice(0, failed.length - config.removeOnFail);
          for (const job of toRemove) {
            await job.remove();
          }
        }
      }
      
      logger.debug('Queue cleanup completed');
    } catch (error) {
      logger.error('Queue cleanup error:', error);
    }
  }

  /**
   * Aggregate performance metrics
   */
  async aggregateMetrics() {
    try {
      const aggregatedMetrics = {
        timestamp: new Date().toISOString(),
        queues: {}
      };

      for (const [queueName] of this.queues.entries()) {
        const queueMetrics = {
          processing_times: this.calculateProcessingTimeStats(queueName),
          error_rate: this.calculateErrorRate(queueName),
          throughput: this.calculateThroughput(queueName),
          circuit_breaker_status: this.circuitBreakers.get(queueName)?.state || 'CLOSED'
        };
        
        aggregatedMetrics.queues[queueName] = queueMetrics;
      }

      // Log aggregated metrics for analytics
      auditLogger.logSystemEvent('queue_metrics_aggregated', aggregatedMetrics);
      
    } catch (error) {
      logger.error('Metrics aggregation error:', error);
    }
  }

  /**
   * Calculate processing time statistics
   */
  calculateProcessingTimeStats(queueName) {
    const times = this.metrics.processingTimes.get(queueName);
    if (!times || times.length === 0) {
      return { avg: 0, min: 0, max: 0, p95: 0, p99: 0 };
    }

    const recentTimes = times
      .filter(t => Date.now() - t.timestamp < 3600000) // Last hour
      .map(t => t.time)
      .sort((a, b) => a - b);

    if (recentTimes.length === 0) {
      return { avg: 0, min: 0, max: 0, p95: 0, p99: 0 };
    }

    const sum = recentTimes.reduce((acc, time) => acc + time, 0);
    const avg = sum / recentTimes.length;
    const min = recentTimes[0];
    const max = recentTimes[recentTimes.length - 1];
    const p95 = recentTimes[Math.floor(recentTimes.length * 0.95)];
    const p99 = recentTimes[Math.floor(recentTimes.length * 0.99)];

    return { avg: Math.round(avg), min, max, p95, p99 };
  }

  /**
   * Calculate error rate for queue
   */
  calculateErrorRate(queueName) {
    const errors = this.metrics.errorRates.get(queueName);
    if (!errors || errors.length === 0) return 0;

    const recentErrors = errors.filter(e => Date.now() - e.timestamp < 3600000);
    const totalJobs = this.metrics.completedJobs + this.metrics.failedJobs;
    
    return totalJobs > 0 ? ((recentErrors.length / totalJobs) * 100).toFixed(2) : 0;
  }

  /**
   * Calculate throughput for queue
   */
  calculateThroughput(queueName) {
    const throughputData = this.metrics.throughput.get(queueName);
    if (!throughputData) return 0;

    // Jobs per minute calculation
    return Math.round((throughputData.completed || 0) / 1); // Per minute
  }

  /**
   * Attempt recovery of stuck jobs
   */
  async attemptJobRecovery() {
    try {
      for (const [queueName, queue] of this.queues.entries()) {
        const active = await queue.getActive();
        const now = Date.now();
        
        for (const job of active) {
          const processingTime = now - (job.processedOn || now);
          const config = this.queueConfigs[queueName];
          
          // Check if job is stuck
          if (processingTime > config.jobTimeoutMs * 2) {
            logger.warn(`Attempting recovery of stuck job ${job.id} in queue ${queueName}`);
            
            // Move job back to waiting
            await job.moveToWaiting();
            
            auditLogger.logSystemEvent('stuck_job_recovered', {
              queue_name: queueName,
              job_id: job.id,
              job_type: job.name,
              stuck_duration: processingTime
            });
          }
        }
      }
    } catch (error) {
      logger.error('Job recovery error:', error);
    }
  }

  /**
   * Perform health checks on all queues
   */
  async performHealthChecks() {
    const healthReport = {
      timestamp: new Date().toISOString(),
      queues: {},
      overall_status: 'healthy'
    };

    let hasUnhealthyQueues = false;

    for (const [queueName, queue] of this.queues.entries()) {
      try {
        const [waiting, active, completed, failed, delayed] = await Promise.all([
          queue.getWaiting(),
          queue.getActive(),
          queue.getCompleted(),
          queue.getFailed(),
          queue.getDelayed()
        ]);

        const circuitBreakerState = this.circuitBreakers.get(queueName)?.state || 'CLOSED';
        const errorRate = parseFloat(this.calculateErrorRate(queueName));
        
        let queueStatus = 'healthy';
        const issues = [];

        // Check for high error rate
        if (errorRate > 10) {
          queueStatus = 'degraded';
          issues.push(`High error rate: ${errorRate}%`);
        }

        // Check circuit breaker state
        if (circuitBreakerState === 'OPEN') {
          queueStatus = 'unhealthy';
          issues.push('Circuit breaker is OPEN');
          hasUnhealthyQueues = true;
        }

        // Check for excessive wait times
        const avgProcessingTime = this.getAverageProcessingTime(queueName);
        const config = this.queueConfigs[queueName];
        const estimatedWaitTime = Math.ceil(waiting.length / config.concurrency) * avgProcessingTime;
        
        if (estimatedWaitTime > 600000) { // > 10 minutes
          queueStatus = queueStatus === 'healthy' ? 'degraded' : queueStatus;
          issues.push(`High wait time: ${Math.round(estimatedWaitTime / 60000)} minutes`);
        }

        healthReport.queues[queueName] = {
          status: queueStatus,
          waiting: waiting.length,
          active: active.length,
          completed: completed.length,
          failed: failed.length,
          delayed: delayed.length,
          circuit_breaker: circuitBreakerState,
          error_rate: `${errorRate}%`,
          avg_processing_time: `${Math.round(avgProcessingTime)}ms`,
          estimated_wait_time: `${Math.round(estimatedWaitTime / 1000)}s`,
          issues
        };

      } catch (error) {
        healthReport.queues[queueName] = {
          status: 'unhealthy',
          error: error.message,
          issues: ['Health check failed']
        };
        hasUnhealthyQueues = true;
      }
    }

    if (hasUnhealthyQueues) {
      healthReport.overall_status = 'unhealthy';
    }

    // Log health report
    auditLogger.logSystemEvent('queue_health_check', healthReport);

    return healthReport;
  }

  /**
   * Get comprehensive queue statistics
   */
  async getQueueStats() {
    const stats = {
      overview: {
        total_queues: this.queues.size,
        total_jobs: this.metrics.totalJobs,
        completed_jobs: this.metrics.completedJobs,
        failed_jobs: this.metrics.failedJobs,
        active_jobs: 0,
        waiting_jobs: 0
      },
      queues: {},
      performance: {
        overall_throughput: 0,
        average_processing_time: 0,
        error_rate: 0
      },
      circuit_breakers: Array.from(this.circuitBreakers.entries()).map(([name, cb]) => ({
        queue: name,
        state: cb.state,
        failures: cb.failures
      }))
    };

    let totalActive = 0;
    let totalWaiting = 0;
    let totalThroughput = 0;

    for (const [queueName, queue] of this.queues.entries()) {
      const [waiting, active, completed, failed] = await Promise.all([
        queue.getWaiting(),
        queue.getActive(),
        queue.getCompleted(),
        queue.getFailed()
      ]);

      const processingStats = this.calculateProcessingTimeStats(queueName);
      const errorRate = parseFloat(this.calculateErrorRate(queueName));
      const throughput = this.calculateThroughput(queueName);

      stats.queues[queueName] = {
        waiting: waiting.length,
        active: active.length,
        completed: completed.length,
        failed: failed.length,
        processing_stats: processingStats,
        error_rate: `${errorRate}%`,
        throughput: `${throughput} jobs/min`,
        circuit_breaker: this.circuitBreakers.get(queueName)?.state || 'CLOSED',
        configuration: this.queueConfigs[queueName]
      };

      totalActive += active.length;
      totalWaiting += waiting.length;
      totalThroughput += throughput;
    }

    stats.overview.active_jobs = totalActive;
    stats.overview.waiting_jobs = totalWaiting;
    stats.performance.overall_throughput = `${totalThroughput} jobs/min`;
    stats.performance.error_rate = `${((this.metrics.failedJobs / this.metrics.totalJobs) * 100 || 0).toFixed(2)}%`;

    return stats;
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const healthReport = await this.performHealthChecks();
      return {
        status: healthReport.overall_status,
        timestamp: healthReport.timestamp,
        queues: Object.keys(healthReport.queues).length,
        circuit_breakers: Object.fromEntries(
          Array.from(this.circuitBreakers.entries()).map(([name, cb]) => [name, cb.state])
        ),
        metrics: {
          total_jobs: this.metrics.totalJobs,
          active_jobs: this.metrics.activeJobs,
          waiting_jobs: this.metrics.waitingJobs
        }
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      logger.info('Shutting down Enterprise Queue Management System...');

      // Clear schedulers
      for (const [name, scheduler] of this.schedulers.entries()) {
        clearInterval(scheduler);
      }

      // Gracefully close all queues
      for (const [queueName, queue] of this.queues.entries()) {
        logger.info(`Closing queue: ${queueName}`);
        await queue.close();
      }

      // Close Redis connection
      if (this.redis) {
        await this.redis.disconnect();
      }

      // Clear metrics
      this.metrics.processingTimes.clear();
      this.metrics.errorRates.clear();
      this.metrics.throughput.clear();

      logger.info('Enterprise Queue Management System shutdown completed');
    } catch (error) {
      logger.error('Queue management system shutdown error:', error);
    }
  }
}

// Export singleton instance
const enterpriseQueueManager = new EnterpriseQueueManager();

module.exports = enterpriseQueueManager;