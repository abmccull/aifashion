const axios = require('axios');
const config = require('../config/environment');
const logger = require('../utils/logger');

/**
 * Process webhook job
 * @param {Object} job - Bull job object
 * @returns {Object} Job result
 */
module.exports = async function webhookWorker(job) {
  const startTime = Date.now();
  const { url, event, data = {}, headers = {} } = job.data;

  logger.info('Starting webhook job', {
    jobId: job.id,
    url: url?.replace(/\/\/.*@/, '//***@'), // Mask credentials
    event
  });

  try {
    await job.progress(25);
    
    const payload = {
      event,
      timestamp: new Date().toISOString(),
      data
    };
    
    // Add webhook signature if secret is configured
    const webhookHeaders = {
      'Content-Type': 'application/json',
      'User-Agent': 'Nano-Banana-Webhook/1.0',
      ...headers
    };
    
    if (config.WEBHOOK?.SECRET) {
      const crypto = require('crypto');
      const signature = crypto
        .createHmac('sha256', config.WEBHOOK.SECRET)
        .update(JSON.stringify(payload))
        .digest('hex');
      webhookHeaders['X-Webhook-Signature'] = `sha256=${signature}`;
    }
    
    await job.progress(50);
    
    const response = await axios.post(url, payload, {
      headers: webhookHeaders,
      timeout: config.WEBHOOK?.TIMEOUT || 30000,
      maxRedirects: 3,
      validateStatus: (status) => status < 500 // Retry on 5xx errors
    });
    
    await job.progress(100);
    const processingTime = Date.now() - startTime;
    
    logger.info('Webhook job completed', {
      jobId: job.id,
      url: url?.replace(/\/\/.*@/, '//***@'),
      event,
      responseStatus: response.status,
      processingTime: Math.round(processingTime / 1000)
    });

    return {
      success: true,
      url,
      event,
      responseStatus: response.status,
      processingTime
    };

  } catch (error) {
    const processingTime = Date.now() - startTime;
    
    logger.error('Webhook job failed:', {
      jobId: job.id,
      url: url?.replace(/\/\/.*@/, '//***@'),
      event,
      error: error.message,
      responseStatus: error.response?.status,
      processingTime: Math.round(processingTime / 1000)
    });

    // Don't retry on 4xx errors (client errors)
    if (error.response?.status >= 400 && error.response?.status < 500) {
      error.message = `Webhook failed with client error ${error.response.status}: ${error.message}`;
      error.noRetry = true;
    }

    throw error;
  }
};