const express = require('express');
const { body, validationResult } = require('express-validator');
const multer = require('multer');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError } = require('../middleware/errorHandler');
const authMiddleware = require('../middleware/auth');
const tryOnService = require('../services/tryOnService');

const router = express.Router();

// Configure multer for base look uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 1 // Only one base look image at a time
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

/**
 * POST /v1/looks
 * Upload and process a base look image (max 10 per user)
 */
router.post('/',
  upload.single('image'),
  authMiddleware.required,
  [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage('Name must be between 1-100 characters'),
    body('description')
      .optional()
      .trim()
      .isLength({ max: 500 })
      .withMessage('Description must be less than 500 characters')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }

    if (!req.file) {
      throw new ValidationError('Image file is required');
    }

    const userId = req.user.id;
    const { name, description } = req.body;

    try {
      const baseLook = await tryOnService.processBaseLook(
        userId,
        req.file.buffer,
        {
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
          name: name || `Base Look ${new Date().toLocaleDateString()}`,
          description
        }
      );

      logger.info('Base look uploaded successfully', {
        userId,
        baseLookId: baseLook.id,
        qualityScore: baseLook.qualityScore
      });

      res.status(201).json({
        message: 'Base look uploaded successfully',
        baseLook: {
          id: baseLook.id,
          name: name || `Base Look ${new Date().toLocaleDateString()}`,
          thumbnailUrl: baseLook.thumbnailUrl,
          qualityScore: baseLook.qualityScore,
          createdAt: baseLook.createdAt,
          isActive: baseLook.isActive
        }
      });

    } catch (error) {
      logger.error('Base look upload failed:', {
        error: error.message,
        userId,
        fileSize: req.file?.size
      });
      throw error;
    }
  })
);

/**
 * GET /v1/looks
 * Get user's base looks
 */
router.get('/',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const activeOnly = req.query.active_only !== 'false';

    try {
      const baseLooks = await tryOnService.getUserBaseLooks(userId, {
        limit,
        offset: (page - 1) * limit,
        active_only: activeOnly
      });

      res.json({
        baseLooks: baseLooks,
        pagination: {
          page,
          limit,
          hasNext: baseLooks.length === limit,
          hasPrevious: page > 1
        }
      });

    } catch (error) {
      logger.error('Failed to fetch user base looks:', {
        error: error.message,
        userId
      });
      throw error;
    }
  })
);

/**
 * GET /v1/looks/:id
 * Get a specific base look
 */
router.get('/:id',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const baseLookId = req.params.id;

    try {
      const { createClient } = require('@supabase/supabase-js');
      const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

      const { data: baseLook, error } = await supabase
        .from('base_looks')
        .select('*')
        .eq('id', baseLookId)
        .eq('user_id', userId)
        .eq('is_active', true)
        .single();

      if (error || !baseLook) {
        return res.status(404).json({
          error: 'Base look not found',
          code: 'BASE_LOOK_NOT_FOUND'
        });
      }

      // Generate signed URLs for private images
      const { data: originalSignedUrl } = await supabase.storage
        .from('base-looks')
        .createSignedUrl(baseLook.original_image_url.split('/').slice(-2).join('/'), 3600);

      res.json({
        baseLook: {
          id: baseLook.id,
          originalImageUrl: originalSignedUrl?.signedUrl || baseLook.original_image_url,
          thumbnailUrl: baseLook.thumbnail_url,
          qualityScore: baseLook.quality_score,
          bodyMeasurements: baseLook.body_measurements,
          createdAt: baseLook.created_at,
          isActive: baseLook.is_active,
          metadata: baseLook.image_metadata
        }
      });

    } catch (error) {
      logger.error('Failed to fetch base look:', {
        error: error.message,
        userId,
        baseLookId
      });
      throw error;
    }
  })
);

/**
 * DELETE /v1/looks/:id
 * Remove a base look
 */
router.delete('/:id',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const baseLookId = req.params.id;

    try {
      await tryOnService.deleteBaseLook(userId, baseLookId);

      logger.info('Base look deleted successfully', {
        userId,
        baseLookId
      });

      res.json({
        message: 'Base look deleted successfully',
        baseLookId
      });

    } catch (error) {
      logger.error('Failed to delete base look:', {
        error: error.message,
        userId,
        baseLookId
      });

      if (error.message.includes('not found') || error.message.includes('access denied')) {
        return res.status(404).json({
          error: 'Base look not found',
          code: 'BASE_LOOK_NOT_FOUND'
        });
      }

      throw error;
    }
  })
);

module.exports = router;