const Bull = require('bull');
const Redis = require('ioredis');
const config = require('../config/environment');
const logger = require('../utils/logger');

// Initialize Redis connection
const redis = new Redis(config.REDIS.URL, {
  password: config.REDIS.PASSWORD,
  db: config.REDIS.DB,
  retryDelayOnFailover: 100,
  enableReadyCheck: false,
  maxRetriesPerRequest: null,
});

// Create render queue
const renderQueue = new Bull('render-queue', {
  redis: {
    port: redis.options.port,
    host: redis.options.host,
    password: redis.options.password,
    db: redis.options.db,
  },
  defaultJobOptions: {
    attempts: config.QUEUE.MAX_ATTEMPTS,
    backoff: {
      type: 'exponential',
      delay: config.QUEUE.BACKOFF_DELAY,
    },
    removeOnComplete: 50, // Keep 50 completed jobs
    removeOnFail: 20, // Keep 20 failed jobs
  },
});

// Job processing will be handled by separate worker processes
// This file only handles queue management

/**
 * Add a render job to the queue
 * @param {Object} jobData - The render job data
 * @returns {Promise<Object>} - The created job
 */
const addRenderJob = async (jobData) => {
  try {
    const {
      renderId,
      userId,
      baseImageId,
      garmentImageId,
      baseImagePath,
      garmentImagePath,
      style,
      quality,
      prompt,
      negativePrompt
    } = jobData;

    // Determine job priority based on user subscription
    let priority = 0; // Default priority for free users
    if (jobData.subscriptionStatus === 'active') {
      priority = 10; // Higher priority for premium users
    }

    // Calculate delay based on queue size and user type
    const queueStats = await renderQueue.getJobCounts();
    let delay = 0;
    
    // Add delay for free users if queue is busy
    if (jobData.subscriptionStatus !== 'active' && queueStats.waiting > 5) {
      delay = Math.min(queueStats.waiting * 30 * 1000, 5 * 60 * 1000); // Max 5 minutes
    }

    const job = await renderQueue.add(
      'process-render',
      {
        renderId,
        userId,
        baseImageId,
        garmentImageId,
        baseImagePath,
        garmentImagePath,
        style,
        quality,
        prompt,
        negativePrompt,
        createdAt: new Date().toISOString(),
      },
      {
        priority,
        delay,
        jobId: renderId, // Use render ID as job ID for easy tracking
      }
    );

    logger.info('Render job added to queue', {
      jobId: job.id,
      renderId,
      userId,
      priority,
      delay,
      style,
      quality
    });

    return job;
  } catch (error) {
    logger.error('Failed to add render job to queue:', error);
    throw error;
  }
};

/**
 * Cancel a render job
 * @param {string} jobId - The job ID to cancel
 * @returns {Promise<boolean>} - Success status
 */
const cancelJob = async (jobId) => {
  try {
    const job = await renderQueue.getJob(jobId);
    if (!job) {
      logger.warn(`Job ${jobId} not found for cancellation`);
      return false;
    }

    // Check if job can be cancelled
    const jobState = await job.getState();
    if (!['waiting', 'delayed', 'active'].includes(jobState)) {
      logger.warn(`Job ${jobId} cannot be cancelled in state: ${jobState}`);
      return false;
    }

    await job.remove();
    
    logger.info('Render job cancelled', { jobId });
    return true;
  } catch (error) {
    logger.error('Failed to cancel render job:', error);
    throw error;
  }
};

/**
 * Get job by ID
 * @param {string} jobId - The job ID
 * @returns {Promise<Object|null>} - The job or null if not found
 */
const getJob = async (jobId) => {
  try {
    return await renderQueue.getJob(jobId);
  } catch (error) {
    logger.error('Failed to get job:', error);
    return null;
  }
};

/**
 * Get queue statistics
 * @returns {Promise<Object>} - Queue statistics
 */
const getQueueStats = async () => {
  try {
    const counts = await renderQueue.getJobCounts();
    const workers = await renderQueue.getWorkers();
    
    return {
      waiting: counts.waiting || 0,
      active: counts.active || 0,
      completed: counts.completed || 0,
      failed: counts.failed || 0,
      delayed: counts.delayed || 0,
      workers: workers.length,
      isPaused: await renderQueue.isPaused()
    };
  } catch (error) {
    logger.error('Failed to get queue stats:', error);
    return {
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      workers: 0,
      isPaused: false
    };
  }
};

/**
 * Get failed jobs
 * @param {number} start - Start index
 * @param {number} end - End index
 * @returns {Promise<Array>} - Array of failed jobs
 */
const getFailedJobs = async (start = 0, end = -1) => {
  try {
    return await renderQueue.getFailed(start, end);
  } catch (error) {
    logger.error('Failed to get failed jobs:', error);
    return [];
  }
};

/**
 * Retry a failed job
 * @param {string} jobId - The job ID to retry
 * @returns {Promise<boolean>} - Success status
 */
const retryJob = async (jobId) => {
  try {
    const job = await renderQueue.getJob(jobId);
    if (!job) {
      return false;
    }

    await job.retry();
    logger.info('Render job retried', { jobId });
    return true;
  } catch (error) {
    logger.error('Failed to retry job:', error);
    return false;
  }
};

/**
 * Clean completed and failed jobs
 * @param {number} grace - Grace period in milliseconds
 * @returns {Promise<void>}
 */
const cleanOldJobs = async (grace = 24 * 60 * 60 * 1000) => {
  try {
    await renderQueue.clean(grace, 'completed');
    await renderQueue.clean(grace, 'failed');
    logger.info('Old jobs cleaned from queue');
  } catch (error) {
    logger.error('Failed to clean old jobs:', error);
  }
};

/**
 * Pause the queue
 * @returns {Promise<void>}
 */
const pauseQueue = async () => {
  try {
    await renderQueue.pause();
    logger.info('Render queue paused');
  } catch (error) {
    logger.error('Failed to pause queue:', error);
    throw error;
  }
};

/**
 * Resume the queue
 * @returns {Promise<void>}
 */
const resumeQueue = async () => {
  try {
    await renderQueue.resume();
    logger.info('Render queue resumed');
  } catch (error) {
    logger.error('Failed to resume queue:', error);
    throw error;
  }
};

/**
 * Get queue health status
 * @returns {Promise<Object>} - Health status
 */
const getQueueHealth = async () => {
  try {
    const stats = await getQueueStats();
    const isHealthy = stats.workers > 0 && !stats.isPaused;
    
    return {
      healthy: isHealthy,
      stats,
      lastCheck: new Date().toISOString()
    };
  } catch (error) {
    logger.error('Failed to get queue health:', error);
    return {
      healthy: false,
      error: error.message,
      lastCheck: new Date().toISOString()
    };
  }
};

// Queue event handlers for monitoring
renderQueue.on('completed', (job, result) => {
  logger.info('Render job completed', {
    jobId: job.id,
    renderId: job.data.renderId,
    userId: job.data.userId,
    duration: job.finishedOn - job.processedOn
  });
});

renderQueue.on('failed', (job, err) => {
  logger.error('Render job failed', {
    jobId: job.id,
    renderId: job.data.renderId,
    userId: job.data.userId,
    error: err.message,
    attempts: job.attemptsMade
  });
});

renderQueue.on('stalled', (job) => {
  logger.warn('Render job stalled', {
    jobId: job.id,
    renderId: job.data.renderId,
    userId: job.data.userId
  });
});

renderQueue.on('progress', (job, progress) => {
  logger.debug('Render job progress', {
    jobId: job.id,
    renderId: job.data.renderId,
    progress
  });
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('Shutting down render queue...');
  await renderQueue.close();
  await redis.disconnect();
});

module.exports = {
  renderQueue,
  redis,
  addRenderJob,
  cancelJob,
  getJob,
  getQueueStats,
  getFailedJobs,
  retryJob,
  cleanOldJobs,
  pauseQueue,
  resumeQueue,
  getQueueHealth
};