const Bull = require('bull');
const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');

class QueueManager {
  constructor() {
    this.redis = null;
    this.queues = {};
    this.isInitialized = false;
  }

  /**
   * Initialize Redis connection and queues
   */
  async initialize() {
    if (this.isInitialized) return;

    try {
      // Initialize Redis connection
      this.redis = new Redis({
        host: config.REDIS.HOST,
        port: config.REDIS.PORT,
        password: config.REDIS.PASSWORD,
        db: config.REDIS.DB || 0,
        retryDelayOnFailover: 100,
        enableReadyCheck: false,
        maxRetriesPerRequest: null,
        lazyConnect: true,
        keepAlive: 30000,
        connectTimeout: 10000,
        commandTimeout: 5000,
        retryDelayOnClusterDown: 300,
        maxRetriesPerRequest: 3
      });

      // Setup Redis connection handlers
      this.redis.on('connect', () => {
        logger.info('Redis connected successfully');
      });

      this.redis.on('error', (error) => {
        logger.error('Redis connection error:', error);
      });

      this.redis.on('close', () => {
        logger.warn('Redis connection closed');
      });

      // Test Redis connection
      await this.redis.ping();

      // Initialize queues
      await this.initializeQueues();

      this.isInitialized = true;
      logger.info('Queue Manager initialized successfully');

    } catch (error) {
      logger.error('Queue Manager initialization failed:', error);
      throw error;
    }
  }

  /**
   * Initialize all queues
   */
  async initializeQueues() {
    const redisConfig = {
      redis: {
        host: config.REDIS.HOST,
        port: config.REDIS.PORT,
        password: config.REDIS.PASSWORD,
        db: config.REDIS.DB || 0,
        maxRetriesPerRequest: 3
      }
    };

    // Render queue for AI processing
    this.queues.render = new Bull('render queue', redisConfig);
    
    // Look generation queue
    this.queues.looks = new Bull('looks queue', redisConfig);
    
    // Image processing queue
    this.queues.imageProcessing = new Bull('image processing queue', redisConfig);
    
    // Email queue for notifications
    this.queues.email = new Bull('email queue', redisConfig);
    
    // Webhook queue for external integrations
    this.queues.webhook = new Bull('webhook queue', redisConfig);

    // Configure queue settings
    this.configureQueues();

    // Setup queue event handlers
    this.setupQueueHandlers();
  }

  /**
   * Configure queue settings
   */
  configureQueues() {
    Object.values(this.queues).forEach(queue => {
      queue.settings = {
        stalledInterval: 30 * 1000,      // 30 seconds
        maxStalledCount: 1,               // Retry once if stalled
        retryProcessDelay: 5 * 1000,      // 5 seconds delay before retry
      };
    });

    // Specific configurations for different queues
    
    // Render queue - high priority, longer timeout
    this.queues.render.process(config.QUEUE.RENDER_CONCURRENCY || 2, require('../workers/renderWorker'));
    
    // Looks queue - medium priority
    this.queues.looks.process(config.QUEUE.LOOKS_CONCURRENCY || 3, require('../workers/looksWorker'));
    
    // Image processing - high concurrency for fast processing
    this.queues.imageProcessing.process(config.QUEUE.IMAGE_CONCURRENCY || 5, require('../workers/imageWorker'));
    
    // Email queue - low priority background processing
    this.queues.email.process(config.QUEUE.EMAIL_CONCURRENCY || 2, require('../workers/emailWorker'));
    
    // Webhook queue - reliable delivery
    this.queues.webhook.process(config.QUEUE.WEBHOOK_CONCURRENCY || 3, require('../workers/webhookWorker'));
  }

  /**
   * Setup event handlers for all queues
   */
  setupQueueHandlers() {
    Object.entries(this.queues).forEach(([name, queue]) => {
      queue.on('completed', (job, result) => {
        logger.info(`Queue ${name}: Job ${job.id} completed`, {
          jobId: job.id,
          queueName: name,
          processingTime: Date.now() - job.timestamp,
          result: result?.success || 'completed'
        });
      });

      queue.on('failed', (job, error) => {
        logger.error(`Queue ${name}: Job ${job.id} failed`, {
          jobId: job.id,
          queueName: name,
          error: error.message,
          attempts: job.attemptsMade,
          data: job.data
        });
      });

      queue.on('stalled', (job) => {
        logger.warn(`Queue ${name}: Job ${job.id} stalled`, {
          jobId: job.id,
          queueName: name,
          attempts: job.attemptsMade
        });
      });

      queue.on('progress', (job, progress) => {
        logger.info(`Queue ${name}: Job ${job.id} progress: ${progress}%`, {
          jobId: job.id,
          queueName: name,
          progress
        });
      });

      queue.on('waiting', (jobId) => {
        logger.info(`Queue ${name}: Job ${jobId} waiting`);
      });

      queue.on('active', (job, jobPromise) => {
        logger.info(`Queue ${name}: Job ${job.id} started`, {
          jobId: job.id,
          queueName: name
        });
      });
    });
  }

  /**
   * Add a render job to the queue
   */
  async addRenderJob(jobData, options = {}) {
    await this.ensureInitialized();
    
    const defaultOptions = {
      priority: options.priority || 1,
      delay: options.delay || 0,
      attempts: options.attempts || 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: 10, // Keep last 10 completed jobs
      removeOnFail: 5,      // Keep last 5 failed jobs
      timeout: 10 * 60 * 1000, // 10 minutes timeout
    };

    try {
      const job = await this.queues.render.add('process-render', jobData, {
        ...defaultOptions,
        ...options
      });

      logger.info('Render job added to queue', {
        jobId: job.id,
        renderId: jobData.renderId,
        userId: jobData.userId,
        priority: defaultOptions.priority
      });

      return job;

    } catch (error) {
      logger.error('Failed to add render job to queue:', error);
      throw error;
    }
  }

  /**
   * Add a looks generation job to the queue
   */
  async addLooksJob(jobData, options = {}) {
    await this.ensureInitialized();
    
    const defaultOptions = {
      priority: options.priority || 2,
      delay: options.delay || 0,
      attempts: options.attempts || 2,
      backoff: 'fixed',
      removeOnComplete: 20,
      removeOnFail: 10,
      timeout: 5 * 60 * 1000, // 5 minutes timeout
    };

    try {
      const job = await this.queues.looks.add('generate-looks', jobData, {
        ...defaultOptions,
        ...options
      });

      logger.info('Looks job added to queue', {
        jobId: job.id,
        lookId: jobData.lookId,
        userId: jobData.userId,
        style: jobData.style
      });

      return job;

    } catch (error) {
      logger.error('Failed to add looks job to queue:', error);
      throw error;
    }
  }

  /**
   * Add an image processing job to the queue
   */
  async addImageProcessingJob(jobData, options = {}) {
    await this.ensureInitialized();
    
    const defaultOptions = {
      priority: options.priority || 5,
      attempts: 2,
      backoff: 'fixed',
      removeOnComplete: 50,
      removeOnFail: 20,
      timeout: 2 * 60 * 1000, // 2 minutes timeout
    };

    try {
      const job = await this.queues.imageProcessing.add('process-image', jobData, {
        ...defaultOptions,
        ...options
      });

      logger.info('Image processing job added to queue', {
        jobId: job.id,
        imageId: jobData.imageId,
        operation: jobData.operation
      });

      return job;

    } catch (error) {
      logger.error('Failed to add image processing job to queue:', error);
      throw error;
    }
  }

  /**
   * Add an email job to the queue
   */
  async addEmailJob(jobData, options = {}) {
    await this.ensureInitialized();
    
    const defaultOptions = {
      priority: options.priority || 10,
      attempts: 5,
      backoff: 'exponential',
      removeOnComplete: 100,
      removeOnFail: 50,
      timeout: 30 * 1000, // 30 seconds timeout
    };

    try {
      const job = await this.queues.email.add('send-email', jobData, {
        ...defaultOptions,
        ...options
      });

      logger.info('Email job added to queue', {
        jobId: job.id,
        to: jobData.to,
        template: jobData.template
      });

      return job;

    } catch (error) {
      logger.error('Failed to add email job to queue:', error);
      throw error;
    }
  }

  /**
   * Add a webhook job to the queue
   */
  async addWebhookJob(jobData, options = {}) {
    await this.ensureInitialized();
    
    const defaultOptions = {
      priority: options.priority || 3,
      attempts: 5,
      backoff: 'exponential',
      removeOnComplete: 50,
      removeOnFail: 25,
      timeout: 30 * 1000, // 30 seconds timeout
    };

    try {
      const job = await this.queues.webhook.add('send-webhook', jobData, {
        ...defaultOptions,
        ...options
      });

      logger.info('Webhook job added to queue', {
        jobId: job.id,
        url: jobData.url,
        event: jobData.event
      });

      return job;

    } catch (error) {
      logger.error('Failed to add webhook job to queue:', error);
      throw error;
    }
  }

  /**
   * Get job by ID from specific queue
   */
  async getJob(queueName, jobId) {
    await this.ensureInitialized();
    
    if (!this.queues[queueName]) {
      throw new Error(`Queue ${queueName} not found`);
    }

    return await this.queues[queueName].getJob(jobId);
  }

  /**
   * Cancel a job
   */
  async cancelJob(queueName, jobId) {
    await this.ensureInitialized();
    
    const job = await this.getJob(queueName, jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found in queue ${queueName}`);
    }

    await job.remove();
    logger.info(`Job ${jobId} cancelled from queue ${queueName}`);
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(queueName = null) {
    await this.ensureInitialized();
    
    if (queueName) {
      if (!this.queues[queueName]) {
        throw new Error(`Queue ${queueName} not found`);
      }
      return await this.getSingleQueueStats(this.queues[queueName], queueName);
    }

    // Get stats for all queues
    const stats = {};
    for (const [name, queue] of Object.entries(this.queues)) {
      stats[name] = await this.getSingleQueueStats(queue, name);
    }

    return stats;
  }

  /**
   * Get statistics for a single queue
   */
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

  /**
   * Clean old jobs from queues
   */
  async cleanQueues() {
    await this.ensureInitialized();
    
    const cleanOptions = {
      grace: 60 * 60 * 1000, // 1 hour
      count: 100              // Keep last 100 jobs
    };

    for (const [name, queue] of Object.entries(this.queues)) {
      try {
        await queue.clean(24 * 60 * 60 * 1000, 'completed'); // Clean completed jobs older than 24 hours
        await queue.clean(7 * 24 * 60 * 60 * 1000, 'failed'); // Clean failed jobs older than 7 days
        
        logger.info(`Queue ${name} cleaned successfully`);
      } catch (error) {
        logger.error(`Failed to clean queue ${name}:`, error);
      }
    }
  }

  /**
   * Pause a queue
   */
  async pauseQueue(queueName) {
    await this.ensureInitialized();
    
    if (!this.queues[queueName]) {
      throw new Error(`Queue ${queueName} not found`);
    }

    await this.queues[queueName].pause();
    logger.info(`Queue ${queueName} paused`);
  }

  /**
   * Resume a queue
   */
  async resumeQueue(queueName) {
    await this.ensureInitialized();
    
    if (!this.queues[queueName]) {
      throw new Error(`Queue ${queueName} not found`);
    }

    await this.queues[queueName].resume();
    logger.info(`Queue ${queueName} resumed`);
  }

  /**
   * Close all queues and Redis connection
   */
  async close() {
    logger.info('Closing Queue Manager...');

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
    logger.info('Queue Manager closed successfully');
  }

  /**
   * Ensure queue manager is initialized
   */
  async ensureInitialized() {
    if (!this.isInitialized) {
      await this.initialize();
    }
  }

  /**
   * Health check for queue system
   */
  async healthCheck() {
    try {
      await this.ensureInitialized();
      
      // Test Redis connection
      const pong = await this.redis.ping();
      if (pong !== 'PONG') {
        throw new Error('Redis ping failed');
      }

      // Get queue stats
      const stats = await this.getQueueStats();
      
      return {
        status: 'healthy',
        redis: 'connected',
        queues: stats,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Queue Manager health check failed:', error);
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

// Export singleton instance
module.exports = new QueueManager();