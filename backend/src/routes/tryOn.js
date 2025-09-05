const express = require('express');
const { body, validationResult } = require('express-validator');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, RateLimitError } = require('../middleware/errorHandler');
const authMiddleware = require('../middleware/auth');
const tryOnService = require('../services/tryOnService');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

// Configure multer for garment uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 1 // Only one garment image at a time
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new ValidationError('Only JPEG, PNG, and WebP images are allowed'));
    }
  }
});

// Rate limiting for try-on generation
const tryOnRateLimit = async (req, res, next) => {
  const userId = req.user?.id;
  
  if (!userId) {
    throw new ValidationError('Authentication required for try-on generation');
  }
  
  // Check user-based rate limiting
  const { data: user, error: userError } = await supabase
    .from('users')
    .select('subscription_status, credits_remaining')
    .eq('id', userId)
    .single();

  if (userError || !user) {
    throw new ValidationError('Unable to validate user access');
  }

  const userPlan = user.subscription_status === 'active' ? 'premium' : 'free';
  const dailyLimit = userPlan === 'premium' ? 100 : 10;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const { data: todayRenders, error } = await supabase
    .from('renders')
    .select('id')
    .eq('user_id', userId)
    .gte('created_at', today.toISOString());
  
  if (error) {
    logger.error('Rate limit check failed:', error);
    return next();
  }
  
  if (todayRenders && todayRenders.length >= dailyLimit) {
    throw new RateLimitError(`Daily try-on limit reached (${dailyLimit}). ${userPlan === 'free' ? 'Upgrade to premium for higher limits.' : ''}`);
  }
  
  next();
};

/**
 * POST /v1/try-on
 * Generate virtual try-on
 */
router.post('/',
  upload.single('garment'),
  authMiddleware.required,
  tryOnRateLimit,
  [
    body('baseLookId')
      .notEmpty()
      .isUUID()
      .withMessage('Valid base look ID is required'),
    body('garmentType')
      .notEmpty()
      .isIn(['shirt', 'blouse', 'dress', 'pants', 'jeans', 'shorts', 'skirt', 'jacket', 'coat', 'sweater', 'hoodie', 'tank_top'])
      .withMessage('Valid garment type is required'),
    body('style')
      .optional()
      .isIn(['natural', 'dramatic', 'soft', 'bold'])
      .withMessage('Style must be one of: natural, dramatic, soft, bold'),
    body('lighting')
      .optional()
      .isIn(['auto', 'bright', 'soft', 'dramatic'])
      .withMessage('Lighting must be one of: auto, bright, soft, dramatic'),
    body('pose')
      .optional()
      .isIn(['maintain', 'adjust', 'enhance'])
      .withMessage('Pose must be one of: maintain, adjust, enhance')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }

    if (!req.file) {
      throw new ValidationError('Garment image is required');
    }

    const userId = req.user.id;
    const {
      baseLookId,
      garmentType,
      style = 'natural',
      lighting = 'auto',
      pose = 'maintain'
    } = req.body;

    try {
      // Process the garment image
      const processedGarment = await tryOnService.processGarment(
        req.file.buffer,
        garmentType,
        {
          removeBackground: true,
          optimize: true,
          extractColors: true,
          normalizeSize: true
        }
      );

      // Generate virtual try-on
      const tryOnResult = await tryOnService.generateTryOn(
        baseLookId,
        processedGarment,
        userId,
        {
          style,
          lighting,
          pose
        }
      );

      logger.info('Try-on generation started', {
        userId,
        baseLookId,
        garmentType,
        renderId: tryOnResult.renderId
      });

      res.status(201).json({
        message: 'Try-on generation started successfully',
        render: {
          id: tryOnResult.renderId,
          status: 'processing',
          estimatedTime: tryOnResult.estimatedTime,
          priority: tryOnResult.priority,
          createdAt: tryOnResult.createdAt
        }
      });

    } catch (error) {
      logger.error('Try-on generation failed:', {
        error: error.message,
        userId,
        baseLookId,
        garmentType,
        fileSize: req.file?.size
      });
      throw error;
    }
  })
);

/**
 * GET /v1/try-on/:renderId
 * Get try-on render status and result
 */
router.get('/:renderId',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const renderId = req.params.renderId;

    try {
      const { data: render, error } = await supabase
        .from('renders')
        .select('*')
        .eq('id', renderId)
        .eq('user_id', userId)
        .single();

      if (error || !render) {
        return res.status(404).json({
          error: 'Render not found',
          code: 'RENDER_NOT_FOUND'
        });
      }

      // Generate signed URLs for result images if completed
      let resultUrls = {};
      if (render.status === 'completed' && render.result_image_url) {
        const { data: resultSignedUrl } = await supabase.storage
          .from('renders')
          .createSignedUrl(render.result_image_url.split('/').slice(-2).join('/'), 3600);
        
        resultUrls.result = resultSignedUrl?.signedUrl || render.result_image_url;
        
        if (render.thumbnail_url) {
          const { data: thumbnailSignedUrl } = await supabase.storage
            .from('renders')
            .createSignedUrl(render.thumbnail_url.split('/').slice(-2).join('/'), 3600);
          resultUrls.thumbnail = thumbnailSignedUrl?.signedUrl || render.thumbnail_url;
        }
        
        if (render.preview_url) {
          const { data: previewSignedUrl } = await supabase.storage
            .from('renders')
            .createSignedUrl(render.preview_url.split('/').slice(-2).join('/'), 3600);
          resultUrls.preview = previewSignedUrl?.signedUrl || render.preview_url;
        }
      }

      res.json({
        render: {
          id: render.id,
          status: render.status,
          garmentType: render.garment_type,
          garmentColors: render.garment_colors,
          priority: render.priority,
          createdAt: render.created_at,
          startedAt: render.started_at,
          completedAt: render.completed_at,
          processingTime: render.processing_time_ms ? Math.round(render.processing_time_ms / 1000) : null,
          errorMessage: render.error_message,
          resultUrls,
          metadata: render.metadata
        }
      });

    } catch (error) {
      logger.error('Failed to fetch render:', {
        error: error.message,
        userId,
        renderId
      });
      throw error;
    }
  })
);

/**
 * GET /v1/try-on
 * Get user's try-on renders
 */
router.get('/',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const status = req.query.status;
    const garmentType = req.query.garmentType;
    const offset = (page - 1) * limit;

    try {
      let query = supabase
        .from('renders')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (status) {
        query = query.eq('status', status);
      }

      if (garmentType) {
        query = query.eq('garment_type', garmentType);
      }

      const { data: renders, error, count } = await query;

      if (error) {
        throw new Error(`Failed to fetch renders: ${error.message}`);
      }

      // Generate signed URLs for completed renders
      const rendersWithUrls = await Promise.all(
        (renders || []).map(async (render) => {
          let resultUrls = {};
          
          if (render.status === 'completed' && render.thumbnail_url) {
            try {
              const { data: thumbnailSignedUrl } = await supabase.storage
                .from('renders')
                .createSignedUrl(render.thumbnail_url.split('/').slice(-2).join('/'), 3600);
              resultUrls.thumbnail = thumbnailSignedUrl?.signedUrl || render.thumbnail_url;
            } catch (urlError) {
              logger.warn('Failed to generate signed URL for thumbnail:', urlError);
            }
          }

          return {
            id: render.id,
            status: render.status,
            garmentType: render.garment_type,
            garmentColors: render.garment_colors,
            priority: render.priority,
            createdAt: render.created_at,
            completedAt: render.completed_at,
            processingTime: render.processing_time_ms ? Math.round(render.processing_time_ms / 1000) : null,
            thumbnailUrl: resultUrls.thumbnail,
            hasResult: render.status === 'completed' && render.result_image_url
          };
        })
      );

      res.json({
        renders: rendersWithUrls,
        pagination: {
          page,
          limit,
          total: count,
          totalPages: Math.ceil(count / limit),
          hasNext: page < Math.ceil(count / limit),
          hasPrevious: page > 1
        }
      });

    } catch (error) {
      logger.error('Failed to fetch user renders:', {
        error: error.message,
        userId
      });
      throw error;
    }
  })
);

/**
 * DELETE /v1/try-on/:renderId
 * Delete a try-on render
 */
router.delete('/:renderId',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const renderId = req.params.renderId;

    try {
      // Check ownership and get render details
      const { data: render, error: fetchError } = await supabase
        .from('renders')
        .select('id, result_image_url, thumbnail_url, preview_url, status')
        .eq('id', renderId)
        .eq('user_id', userId)
        .single();

      if (fetchError || !render) {
        return res.status(404).json({
          error: 'Render not found',
          code: 'RENDER_NOT_FOUND'
        });
      }

      // Delete associated images from storage
      const imagePaths = [
        render.result_image_url,
        render.thumbnail_url,
        render.preview_url
      ].filter(Boolean).map(url => url.split('/').slice(-2).join('/')); // Extract path from URL

      for (const path of imagePaths) {
        try {
          await supabase.storage
            .from('renders')
            .remove([path]);
        } catch (storageError) {
          logger.warn('Failed to delete image from storage:', { path, error: storageError.message });
        }
      }

      // Delete render record
      const { error: deleteError } = await supabase
        .from('renders')
        .delete()
        .eq('id', renderId)
        .eq('user_id', userId);

      if (deleteError) {
        throw new Error(`Failed to delete render: ${deleteError.message}`);
      }

      logger.info('Render deleted successfully', {
        userId,
        renderId,
        status: render.status
      });

      res.json({
        message: 'Render deleted successfully',
        renderId
      });

    } catch (error) {
      logger.error('Failed to delete render:', {
        error: error.message,
        userId,
        renderId
      });
      throw error;
    }
  })
);

module.exports = router;