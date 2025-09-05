const config = require('../config/environment');
const logger = require('../utils/logger');
const imageProcessor = require('../services/imageProcessor');

/**
 * Process image processing job
 * @param {Object} job - Bull job object
 * @returns {Object} Job result
 */
module.exports = async function imageWorker(job) {
  const startTime = Date.now();
  const { imageId, operation, imageBuffer, options = {} } = job.data;

  logger.info('Starting image processing job', {
    jobId: job.id,
    imageId,
    operation
  });

  try {
    let result;
    
    switch (operation) {
      case 'optimize':
        await job.progress(25);
        result = await imageProcessor.optimizeImage(imageBuffer, options);
        break;
        
      case 'thumbnail':
        await job.progress(25);
        result = await imageProcessor.generateThumbnail(imageBuffer, options);
        break;
        
      case 'background-removal':
        await job.progress(25);
        result = await imageProcessor.removeBackground(imageBuffer);
        break;
        
      case 'process-base-look':
        await job.progress(25);
        result = await imageProcessor.processBaseLookImage(imageBuffer, options);
        break;
        
      case 'process-garment':
        await job.progress(25);
        result = await imageProcessor.processGarmentImage(imageBuffer, options);
        break;
        
      default:
        throw new Error(`Unknown image operation: ${operation}`);
    }
    
    await job.progress(100);
    const processingTime = Date.now() - startTime;
    
    logger.info('Image processing job completed', {
      jobId: job.id,
      imageId,
      operation,
      processingTime: Math.round(processingTime / 1000)
    });

    return {
      success: true,
      imageId,
      operation,
      result,
      processingTime
    };

  } catch (error) {
    logger.error('Image processing job failed:', {
      jobId: job.id,
      imageId,
      operation,
      error: error.message
    });

    throw error;
  }
};