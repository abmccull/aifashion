const config = require('../config/environment');
const logger = require('../utils/logger');

/**
 * Process email job
 * @param {Object} job - Bull job object
 * @returns {Object} Job result
 */
module.exports = async function emailWorker(job) {
  const startTime = Date.now();
  const { to, template, data = {} } = job.data;

  logger.info('Starting email job', {
    jobId: job.id,
    to: to?.substring(0, 5) + '***', // Mask email for privacy
    template
  });

  try {
    await job.progress(25);
    
    // Placeholder for email sending logic
    // In production, integrate with services like SendGrid, Mailgun, etc.
    logger.info('Email would be sent here', { to, template, data });
    
    // Simulate email sending delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    await job.progress(100);
    const processingTime = Date.now() - startTime;
    
    logger.info('Email job completed', {
      jobId: job.id,
      to: to?.substring(0, 5) + '***',
      template,
      processingTime: Math.round(processingTime / 1000)
    });

    return {
      success: true,
      to,
      template,
      processingTime
    };

  } catch (error) {
    logger.error('Email job failed:', {
      jobId: job.id,
      to: to?.substring(0, 5) + '***',
      template,
      error: error.message
    });

    throw error;
  }
};