const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const imageProcessor = require('../services/imageProcessor');
const geminiIntegration = require('../services/geminiIntegration');

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

/**
 * Process render job for virtual try-on
 * @param {Object} job - Bull job object
 * @returns {Object} Job result
 */
module.exports = async function renderWorker(job) {
  const startTime = Date.now();
  const {
    renderId,
    userId,
    baseLookId,
    baseLookData,
    garmentData,
    options = {}
  } = job.data;

  logger.info('Starting render job', {
    jobId: job.id,
    renderId,
    userId,
    baseLookId,
    garmentType: garmentData.type
  });

  try {
    // Update job progress
    await job.progress(10);
    
    // Update render status
    await supabase
      .from('renders')
      .update({
        status: 'processing',
        started_at: new Date().toISOString()
      })
      .eq('id', renderId);

    // Step 1: Download and validate base look image
    await job.progress(20);
    const baseLookImageBuffer = await downloadImage(baseLookData.imageUrl);
    if (!baseLookImageBuffer) {
      throw new Error('Failed to download base look image');
    }

    // Step 2: Process garment data
    await job.progress(30);
    const processedGarment = await imageProcessor.processGarmentImage(garmentData.normalizedBuffer, {
      removeBackground: true,
      optimize: true,
      normalizeSize: true,
      extractColors: true
    });

    // Step 3: Generate virtual try-on using AI
    await job.progress(50);
    let tryOnResult;
    let aiError = null;

    try {
      // Attempt to use Gemini/external API for generation
      tryOnResult = await geminiIntegration.generateVirtualTryOn({
        baseImageBuffer: baseLookImageBuffer,
        garmentBuffer: processedGarment.optimizedBuffer || processedGarment.normalizedBuffer || garmentData.normalizedBuffer,
        poseKeypoints: baseLookData.poseKeypoints,
        segmentationMask: baseLookData.segmentationData,
        options: {
          style: options.style || 'natural',
          quality: options.quality || 'standard',
          lighting: options.lighting || 'auto',
          garmentType: garmentData.type,
          garmentAnalysis: garmentData.analysis
        }
      });
    } catch (generationError) {
      aiError = generationError;
      logger.warn('AI generation failed, using fallback compositing:', generationError.message);
      
      // Fallback to image compositing
      tryOnResult = await fallbackComposite(
        baseLookImageBuffer,
        processedGarment.optimizedBuffer || garmentData.normalizedBuffer,
        baseLookData.segmentationData,
        options
      );
    }

    // Step 4: Post-process the result
    await job.progress(70);
    const processedResult = await imageProcessor.processRenderResult(tryOnResult, {
      generateThumbnail: true,
      generatePreview: true,
      watermark: options.quality === 'standard' // Add watermark for free users
    });

    // Step 5: Store results in Supabase Storage
    await job.progress(80);
    const storagePath = `renders/${userId}/${renderId}`;
    const resultUrls = await storeRenderResults(processedResult, storagePath);

    // Step 6: Update database with results
    await job.progress(90);
    const processingTime = Date.now() - startTime;
    
    const { error: updateError } = await supabase
      .from('renders')
      .update({
        status: 'completed',
        result_image_url: resultUrls.result,
        thumbnail_url: resultUrls.thumbnail,
        preview_url: resultUrls.preview,
        processing_time_ms: processingTime,
        completed_at: new Date().toISOString(),
        metadata: {
          ...job.data.metadata,
          processing_stats: {
            total_time_ms: processingTime,
            ai_generation_used: !aiError,
            fallback_used: !!aiError,
            quality_settings: options,
            image_sizes: {
              result: processedResult.resultBuffer?.length,
              thumbnail: processedResult.thumbnailBuffer?.length,
              preview: processedResult.previewBuffer?.length
            }
          }
        }
      })
      .eq('id', renderId);

    if (updateError) {
      throw new Error(`Failed to update render record: ${updateError.message}`);
    }

    // Step 7: Notify user via WebSocket (if available)
    await job.progress(100);
    const io = global.socketIO;
    if (io && userId) {
      io.to(`user_${userId}`).emit('render_completed', {
        renderId,
        status: 'completed',
        resultUrl: resultUrls.result,
        thumbnailUrl: resultUrls.thumbnail,
        processingTime: Math.round(processingTime / 1000) // in seconds
      });
    }

    logger.info('Render job completed successfully', {
      jobId: job.id,
      renderId,
      userId,
      processingTime: Math.round(processingTime / 1000),
      resultImageSize: processedResult.resultBuffer?.length
    });

    return {
      success: true,
      renderId,
      resultUrl: resultUrls.result,
      processingTime,
      usedAI: !aiError
    };

  } catch (error) {
    const processingTime = Date.now() - startTime;
    
    logger.error('Render job failed:', {
      jobId: job.id,
      renderId,
      userId,
      error: error.message,
      processingTime: Math.round(processingTime / 1000)
    });

    // Update render status to failed
    await supabase
      .from('renders')
      .update({
        status: 'failed',
        error_message: error.message,
        processing_time_ms: processingTime,
        completed_at: new Date().toISOString()
      })
      .eq('id', renderId);

    // Notify user of failure
    const io = global.socketIO;
    if (io && userId) {
      io.to(`user_${userId}`).emit('render_failed', {
        renderId,
        status: 'failed',
        error: 'Try-on generation failed. Please try again.'
      });
    }

    throw error;
  }
};

/**
 * Download image from URL
 * @param {string} imageUrl - Image URL
 * @returns {Buffer} Image buffer
 */
async function downloadImage(imageUrl) {
  try {
    const axios = require('axios');
    const response = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
      timeout: 30000,
      maxContentLength: 50 * 1024 * 1024 // 50MB max
    });

    if (response.status !== 200) {
      throw new Error(`Failed to download image: HTTP ${response.status}`);
    }

    return Buffer.from(response.data);

  } catch (error) {
    logger.error('Image download failed:', error);
    throw new Error(`Image download failed: ${error.message}`);
  }
}

/**
 * Fallback composite function when AI generation fails
 * @param {Buffer} baseImageBuffer - Base person image
 * @param {Buffer} garmentBuffer - Garment image
 * @param {Buffer} maskBuffer - Segmentation mask
 * @param {Object} options - Compositing options
 * @returns {Buffer} Composited result
 */
async function fallbackComposite(baseImageBuffer, garmentBuffer, maskBuffer, options) {
  try {
    logger.info('Using fallback composite method');
    
    // Use image processor's composite method
    return await imageProcessor.compositeTryOnResult(
      baseImageBuffer,
      garmentBuffer,
      maskBuffer,
      {
        blendMode: 'over',
        opacity: 0.9,
        adjustLighting: true,
        matchColors: true,
        ...options
      }
    );

  } catch (error) {
    logger.error('Fallback composite failed:', error);
    
    // Ultimate fallback - simple overlay
    const sharp = require('sharp');
    
    return await sharp(baseImageBuffer)
      .composite([{
        input: garmentBuffer,
        blend: 'over'
      }])
      .webp({ quality: 85 })
      .toBuffer();
  }
}

/**
 * Store render results in Supabase Storage
 * @param {Object} processedResult - Processed render results
 * @param {string} storagePath - Storage path
 * @returns {Object} Result URLs
 */
async function storeRenderResults(processedResult, storagePath) {
  try {
    const urls = {};
    
    // Upload result image
    if (processedResult.resultBuffer) {
      const { data: resultData, error: resultError } = await supabase.storage
        .from('renders')
        .upload(`${storagePath}/result.webp`, processedResult.resultBuffer, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      
      if (resultError) throw resultError;
      urls.result = supabase.storage.from('renders').getPublicUrl(resultData.path).data.publicUrl;
    }
    
    // Upload thumbnail
    if (processedResult.thumbnailBuffer) {
      const { data: thumbData, error: thumbError } = await supabase.storage
        .from('renders')
        .upload(`${storagePath}/thumbnail.webp`, processedResult.thumbnailBuffer, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      
      if (thumbError) throw thumbError;
      urls.thumbnail = supabase.storage.from('renders').getPublicUrl(thumbData.path).data.publicUrl;
    }
    
    // Upload preview
    if (processedResult.previewBuffer) {
      const { data: previewData, error: previewError } = await supabase.storage
        .from('renders')
        .upload(`${storagePath}/preview.webp`, processedResult.previewBuffer, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      
      if (previewError) throw previewError;
      urls.preview = supabase.storage.from('renders').getPublicUrl(previewData.path).data.publicUrl;
    }
    
    // Upload watermarked version (if exists)
    if (processedResult.watermarkedBuffer) {
      const { data: watermarkedData, error: watermarkedError } = await supabase.storage
        .from('renders')
        .upload(`${storagePath}/watermarked.webp`, processedResult.watermarkedBuffer, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      
      if (watermarkedError) throw watermarkedError;
      urls.watermarked = supabase.storage.from('renders').getPublicUrl(watermarkedData.path).data.publicUrl;
    }
    
    return urls;

  } catch (error) {
    logger.error('Result storage failed:', error);
    throw new Error(`Failed to store render results: ${error.message}`);
  }
}