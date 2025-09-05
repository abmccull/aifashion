const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, NotFoundError, RateLimitError } = require('../middleware/errorHandler');
const { requireOwnership, userRateLimit, requireSubscription } = require('../middleware/auth');
const renderQueue = require('../services/renderQueue');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

// Rate limiting for render requests
const renderRateLimit = userRateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 24 hours
  max: (req) => {
    // Free users: 3 renders per day, Premium users: unlimited
    return req.user.subscription_status === 'active' ? 1000 : 3;
  },
  keyGenerator: (req) => `render:${req.user.id}`
});

// Check render limits before processing
const checkRenderLimits = asyncHandler(async (req, res, next) => {
  const userId = req.user.id;
  const userPlan = req.user.subscription_status === 'active' ? 'premium' : 'free';
  
  if (userPlan === 'free') {
    // Check daily and monthly limits for free users
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    
    const { data: renders, error } = await supabase
      .from('renders')
      .select('created_at')
      .eq('user_id', userId)
      .gte('created_at', today.toISOString());
    
    if (error) {
      logger.error('Error checking render limits:', error);
      throw new Error('Failed to check render limits');
    }
    
    const dailyRenders = renders.length;
    if (dailyRenders >= 3) {
      throw new RateLimitError('Daily render limit reached. Upgrade to premium for unlimited renders.');
    }
  }
  
  next();
});

/**
 * POST /v1/renders
 * Create new AI render request for try-on experiences
 */
router.post('/',
  renderRateLimit,
  checkRenderLimits,
  [
    body('baseImageId')
      .isUUID()
      .withMessage('Valid base image ID is required'),
    body('garmentImageId')
      .isUUID()
      .withMessage('Valid garment image ID is required'),
    body('style')
      .optional()
      .isIn(['realistic', 'artistic', 'professional', 'casual'])
      .withMessage('Style must be: realistic, artistic, professional, or casual'),
    body('quality')
      .optional()
      .isIn(['standard', 'high', 'ultra'])
      .withMessage('Quality must be: standard, high, or ultra'),
    body('prompt')
      .optional()
      .trim()
      .isLength({ max: 1000 })
      .withMessage('Prompt must be less than 1000 characters'),
    body('negativePrompt')
      .optional()
      .trim()
      .isLength({ max: 500 })
      .withMessage('Negative prompt must be less than 500 characters')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }
    
    const {
      baseImageId,
      garmentImageId,
      style = 'realistic',
      quality = 'standard',
      prompt,
      negativePrompt
    } = req.body;
    
    const userId = req.user.id;
    const renderId = uuidv4();
    
    // Verify user owns both images
    const { data: images, error: imageError } = await supabase
      .from('images')
      .select('id, type, optimized_url, storage_path')
      .in('id', [baseImageId, garmentImageId])
      .eq('user_id', userId);
    
    if (imageError || !images || images.length !== 2) {
      throw new ValidationError('Invalid or inaccessible images');
    }
    
    const baseImage = images.find(img => img.id === baseImageId);
    const garmentImage = images.find(img => img.id === garmentImageId);
    
    if (!baseImage || !garmentImage) {
      throw new ValidationError('Base image and garment image are required');
    }
    
    // Validate image types
    if (baseImage.type !== 'base') {
      throw new ValidationError('Base image must be of type "base"');
    }
    
    if (garmentImage.type !== 'garment') {
      throw new ValidationError('Garment image must be of type "garment"');
    }
    
    try {
      // Create render record in database
      const { data: render, error: createError } = await supabase
        .from('renders')
        .insert([{
          id: renderId,
          user_id: userId,
          base_image_id: baseImageId,
          garment_image_id: garmentImageId,
          status: 'queued',
          style,
          quality,
          prompt,
          negative_prompt: negativePrompt,
          metadata: {
            baseImagePath: baseImage.storage_path,
            garmentImagePath: garmentImage.storage_path,
            requestedAt: new Date().toISOString(),
            userAgent: req.get('User-Agent'),
            ip: req.ip
          },
          created_at: new Date().toISOString()
        }])
        .select()
        .single();
      
      if (createError) {
        logger.error('Render creation failed:', createError);
        throw new Error('Failed to create render request');
      }
      
      // Add job to render queue
      const jobData = {
        renderId,
        userId,
        baseImageId,
        garmentImageId,
        baseImagePath: baseImage.storage_path,
        garmentImagePath: garmentImage.storage_path,
        style,
        quality,
        prompt,
        negativePrompt
      };
      
      const job = await renderQueue.addRenderJob(jobData);
      
      // Update render with job ID
      await supabase
        .from('renders')
        .update({ 
          job_id: job.id,
          status: 'queued'
        })
        .eq('id', renderId);
      
      // Notify user via WebSocket
      const io = req.app.get('io');
      io.to(`user_${userId}`).emit('render_queued', {
        renderId,
        status: 'queued',
        estimatedTime: '2-5 minutes'
      });
      
      logger.info('Render job queued successfully', {
        renderId,
        userId,
        jobId: job.id,
        style,
        quality
      });
      
      res.status(201).json({
        message: 'Render request created successfully',
        render: {
          id: render.id,
          status: render.status,
          style: render.style,
          quality: render.quality,
          createdAt: render.created_at,
          estimatedCompletionTime: new Date(Date.now() + 3 * 60 * 1000).toISOString() // 3 minutes estimate
        }
      });
      
    } catch (error) {
      logger.error('Render creation failed:', {
        error: error.message,
        userId,
        baseImageId,
        garmentImageId
      });
      throw error;
    }
  })
);

// Get user's renders
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const page = parseInt(req.query.page) || 1;
  const limit = Math.min(parseInt(req.query.limit) || 20, 50);
  const status = req.query.status; // Optional filter by status
  const offset = (page - 1) * limit;
  
  let query = supabase
    .from('renders')
    .select(`
      id,
      status,
      style,
      quality,
      prompt,
      created_at,
      completed_at,
      result_url,
      thumbnail_url,
      error_message,
      metadata
    `, { count: 'exact' })
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  
  if (status) {
    query = query.eq('status', status);
  }
  
  const { data: renders, error, count } = await query;
  
  if (error) {
    logger.error('Failed to fetch user renders:', error);
    throw new Error('Failed to fetch renders');
  }
  
  res.json({
    renders: renders?.map(render => ({
      id: render.id,
      status: render.status,
      style: render.style,
      quality: render.quality,
      prompt: render.prompt,
      createdAt: render.created_at,
      completedAt: render.completed_at,
      resultUrl: render.result_url,
      thumbnailUrl: render.thumbnail_url,
      errorMessage: render.error_message,
      processingTime: render.completed_at ? 
        Math.round((new Date(render.completed_at) - new Date(render.created_at)) / 1000) : null
    })) || [],
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
      hasNext: page < Math.ceil(count / limit),
      hasPrevious: page > 1
    }
  });
}));

/**
 * GET /v1/renders/:id
 * Get specific render by ID with detailed information
 */
router.get('/:id',
  requireOwnership('id', 'user_id'),
  asyncHandler(async (req, res) => {
    const renderId = req.params.id;
    const userId = req.user.id;
    
    const { data: render, error } = await supabase
      .from('renders')
      .select(`
        *,
        base_image:base_image_id (
          id,
          original_name,
          thumbnail_url
        ),
        garment_image:garment_image_id (
          id,
          original_name,
          thumbnail_url
        )
      `)
      .eq('id', renderId)
      .eq('user_id', userId)
      .single();
    
    if (error || !render) {
      throw new NotFoundError('Render not found');
    }
    
    // Generate fresh signed URLs if result exists
    let resultUrls = null;
    if (render.result_url) {
      const { data: resultUrl } = await supabase.storage
        .from('renders')
        .createSignedUrl(render.result_url, 3600);
      
      const { data: thumbnailUrl } = await supabase.storage
        .from('renders')
        .createSignedUrl(render.thumbnail_url, 3600);
      
      resultUrls = {
        result: resultUrl?.signedUrl,
        thumbnail: thumbnailUrl?.signedUrl
      };
    }
    
    res.json({
      render: {
        id: render.id,
        status: render.status,
        style: render.style,
        quality: render.quality,
        prompt: render.prompt,
        negativePrompt: render.negative_prompt,
        createdAt: render.created_at,
        completedAt: render.completed_at,
        errorMessage: render.error_message,
        baseImage: render.base_image,
        garmentImage: render.garment_image,
        resultUrls,
        metadata: render.metadata,
        processingTime: render.completed_at ? 
          Math.round((new Date(render.completed_at) - new Date(render.created_at)) / 1000) : null
      }
    });
  })
);

// Cancel render
router.patch('/:id/cancel',
  requireOwnership('id', 'user_id'),
  asyncHandler(async (req, res) => {
    const renderId = req.params.id;
    const userId = req.user.id;
    
    // Get current render status
    const { data: render, error: fetchError } = await supabase
      .from('renders')
      .select('status, job_id')
      .eq('id', renderId)
      .eq('user_id', userId)
      .single();
    
    if (fetchError || !render) {
      throw new NotFoundError('Render not found');
    }
    
    if (!['queued', 'processing'].includes(render.status)) {
      throw new ValidationError('Render cannot be cancelled in current status');
    }
    
    try {
      // Cancel job in queue
      if (render.job_id) {
        await renderQueue.cancelJob(render.job_id);
      }
      
      // Update render status
      const { error: updateError } = await supabase
        .from('renders')
        .update({
          status: 'cancelled',
          completed_at: new Date().toISOString(),
          error_message: 'Cancelled by user'
        })
        .eq('id', renderId);
      
      if (updateError) {
        throw new Error('Failed to update render status');
      }
      
      // Notify user via WebSocket
      const io = req.app.get('io');
      io.to(`user_${userId}`).emit('render_cancelled', {
        renderId,
        status: 'cancelled'
      });
      
      logger.info('Render cancelled successfully', { renderId, userId });
      
      res.json({
        message: 'Render cancelled successfully',
        render: {
          id: renderId,
          status: 'cancelled'
        }
      });
      
    } catch (error) {
      logger.error('Render cancellation failed:', error);
      throw error;
    }
  })
);

// Delete render
router.delete('/:id',
  requireOwnership('id', 'user_id'),
  asyncHandler(async (req, res) => {
    const renderId = req.params.id;
    const userId = req.user.id;
    
    // Get render details
    const { data: render, error: fetchError } = await supabase
      .from('renders')
      .select('status, result_url, thumbnail_url, job_id')
      .eq('id', renderId)
      .eq('user_id', userId)
      .single();
    
    if (fetchError || !render) {
      throw new NotFoundError('Render not found');
    }
    
    try {
      // Cancel job if still in queue
      if (['queued', 'processing'].includes(render.status) && render.job_id) {
        await renderQueue.cancelJob(render.job_id);
      }
      
      // Delete result files from storage if they exist
      if (render.result_url || render.thumbnail_url) {
        const filesToDelete = [];
        if (render.result_url) filesToDelete.push(render.result_url);
        if (render.thumbnail_url) filesToDelete.push(render.thumbnail_url);
        
        if (filesToDelete.length > 0) {
          const { error: storageError } = await supabase.storage
            .from('renders')
            .remove(filesToDelete);
          
          if (storageError) {
            logger.error('Storage deletion failed:', storageError);
            // Continue with database deletion
          }
        }
      }
      
      // Delete render record
      const { error: deleteError } = await supabase
        .from('renders')
        .delete()
        .eq('id', renderId)
        .eq('user_id', userId);
      
      if (deleteError) {
        logger.error('Render database deletion failed:', deleteError);
        throw new Error('Failed to delete render');
      }
      
      logger.info('Render deleted successfully', { renderId, userId });
      
      res.json({
        message: 'Render deleted successfully'
      });
      
    } catch (error) {
      logger.error('Render deletion failed:', error);
      throw error;
    }
  })
);

// Get render queue status
router.get('/queue/status', asyncHandler(async (req, res) => {
  const queueStats = await renderQueue.getQueueStats();
  
  res.json({
    queue: {
      waiting: queueStats.waiting,
      active: queueStats.active,
      completed: queueStats.completed,
      failed: queueStats.failed,
      estimatedWaitTime: Math.max(queueStats.waiting * 2, 30) // Rough estimate in seconds
    }
  });
}));

module.exports = router;