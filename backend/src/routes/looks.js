const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, RateLimitError } = require('../middleware/errorHandler');
const authMiddleware = require('../middleware/auth');
const imageProcessor = require('../services/imageProcessor');
const aiPipeline = require('../services/aiPipeline');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 5 // Maximum 5 files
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

// Rate limiting for looks generation
const looksRateLimit = async (req, res, next) => {
  const ip = req.ip;
  const userId = req.user?.id;
  
  // Check IP-based rate limiting for anonymous users
  if (!userId) {
    const cacheKey = `looks_anon:${ip}`;
    // Implement Redis-based rate limiting
    // For now, allow anonymous users with basic limits
    const dailyLimit = 3;
    // TODO: Implement proper rate limiting with Redis
  }
  
  // Check user-based rate limiting
  if (userId) {
    const userPlan = req.user.subscription_status === 'active' ? 'premium' : 'free';
    const dailyLimit = userPlan === 'premium' ? 100 : 10;
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const { data: todayLooks, error } = await supabase
      .from('looks_generated')
      .select('id')
      .eq('user_id', userId)
      .gte('created_at', today.toISOString());
    
    if (error) {
      logger.error('Rate limit check failed:', error);
      return next();
    }
    
    if (todayLooks && todayLooks.length >= dailyLimit) {
      throw new RateLimitError(`Daily looks generation limit reached (${dailyLimit}). ${userPlan === 'free' ? 'Upgrade to premium for higher limits.' : ''}`);
    }
  }
  
  next();
};

/**
 * POST /v1/looks
 * Generate AI-powered fashion looks based on uploaded images and preferences
 */
router.post('/',
  upload.array('images', 5),
  authMiddleware.optional, // Allow both authenticated and anonymous users
  looksRateLimit,
  [
    body('style')
      .optional()
      .isIn(['casual', 'formal', 'streetwear', 'vintage', 'minimalist', 'bohemian'])
      .withMessage('Style must be one of: casual, formal, streetwear, vintage, minimalist, bohemian'),
    body('occasion')
      .optional()
      .isIn(['work', 'date', 'party', 'vacation', 'everyday', 'special_event'])
      .withMessage('Occasion must be one of: work, date, party, vacation, everyday, special_event'),
    body('colors')
      .optional()
      .isArray()
      .withMessage('Colors must be an array'),
    body('colors.*')
      .optional()
      .isHexColor()
      .withMessage('Each color must be a valid hex color'),
    body('preferences')
      .optional()
      .isObject()
      .withMessage('Preferences must be an object'),
    body('budget_range')
      .optional()
      .isIn(['low', 'medium', 'high', 'luxury'])
      .withMessage('Budget range must be one of: low, medium, high, luxury'),
    body('body_type')
      .optional()
      .isString()
      .trim()
      .isLength({ min: 1, max: 50 })
      .withMessage('Body type must be a string between 1-50 characters'),
    body('gender')
      .optional()
      .isIn(['male', 'female', 'unisex'])
      .withMessage('Gender must be one of: male, female, unisex')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }

    if (!req.files || req.files.length === 0) {
      throw new ValidationError('At least one image is required');
    }

    const {
      style = 'casual',
      occasion = 'everyday',
      colors = [],
      preferences = {},
      budget_range = 'medium',
      body_type,
      gender = 'unisex'
    } = req.body;

    const userId = req.user?.id;
    const lookId = uuidv4();

    try {
      // Process uploaded images
      const processedImages = [];
      for (const file of req.files) {
        const processedImage = await imageProcessor.processLookImage(file.buffer, {
          optimize: true,
          generateThumbnail: true
        });
        
        processedImages.push({
          originalName: file.originalname,
          size: file.size,
          mimeType: file.mimetype,
          ...processedImage
        });
      }

      // Store images in Supabase Storage
      const imageUrls = [];
      for (let i = 0; i < processedImages.length; i++) {
        const image = processedImages[i];
        const fileName = `looks/${lookId}/input_${i + 1}_${Date.now()}.webp`;
        
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('looks')
          .upload(fileName, image.optimizedBuffer, {
            contentType: 'image/webp',
            cacheControl: '3600'
          });

        if (uploadError) {
          throw new Error(`Image upload failed: ${uploadError.message}`);
        }

        imageUrls.push({
          path: uploadData.path,
          publicUrl: supabase.storage.from('looks').getPublicUrl(uploadData.path).data.publicUrl
        });
      }

      // Create looks record
      const looksData = {
        id: lookId,
        user_id: userId,
        input_images: imageUrls.map(img => img.path),
        style,
        occasion,
        colors,
        preferences,
        budget_range,
        body_type,
        gender,
        status: 'processing',
        metadata: {
          input_count: req.files.length,
          requested_at: new Date().toISOString(),
          user_agent: req.get('User-Agent'),
          ip: req.ip
        },
        created_at: new Date().toISOString()
      };

      const { data: lookRecord, error: createError } = await supabase
        .from('looks_generated')
        .insert([looksData])
        .select()
        .single();

      if (createError) {
        logger.error('Look creation failed:', createError);
        throw new Error('Failed to create look request');
      }

      // Generate AI looks asynchronously
      const lookRequest = {
        lookId,
        userId,
        inputImages: imageUrls.map(img => img.publicUrl),
        style,
        occasion,
        colors,
        preferences,
        budgetRange: budget_range,
        bodyType: body_type,
        gender
      };

      // Start AI processing
      aiPipeline.generateLooks(lookRequest).catch(error => {
        logger.error('Look generation failed:', error);
        // Update status to failed
        supabase
          .from('looks_generated')
          .update({
            status: 'failed',
            error_message: error.message,
            completed_at: new Date().toISOString()
          })
          .eq('id', lookId)
          .then(() => {
            // Notify user via WebSocket if available
            const io = req.app.get('io');
            if (io && userId) {
              io.to(`user_${userId}`).emit('look_failed', {
                lookId,
                error: 'Look generation failed'
              });
            }
          });
      });

      // Notify user via WebSocket
      const io = req.app.get('io');
      if (io && userId) {
        io.to(`user_${userId}`).emit('look_processing', {
          lookId,
          status: 'processing',
          estimatedTime: '30-60 seconds'
        });
      }

      logger.info('Look generation started', {
        lookId,
        userId,
        imageCount: req.files.length,
        style,
        occasion
      });

      res.status(201).json({
        message: 'Look generation started successfully',
        look: {
          id: lookRecord.id,
          status: lookRecord.status,
          style: lookRecord.style,
          occasion: lookRecord.occasion,
          createdAt: lookRecord.created_at,
          estimatedCompletionTime: new Date(Date.now() + 45 * 1000).toISOString() // 45 seconds estimate
        }
      });

    } catch (error) {
      logger.error('Look generation failed:', {
        error: error.message,
        userId,
        fileCount: req.files?.length
      });
      throw error;
    }
  })
);

/**
 * GET /v1/looks/:id
 * Get a specific generated look by ID
 */
router.get('/:id',
  authMiddleware.optional,
  asyncHandler(async (req, res) => {
    const lookId = req.params.id;
    const userId = req.user?.id;

    const { data: look, error } = await supabase
      .from('looks_generated')
      .select('*')
      .eq('id', lookId)
      .single();

    if (error || !look) {
      return res.status(404).json({
        error: 'Look not found',
        code: 'LOOK_NOT_FOUND'
      });
    }

    // Check if user has access to this look
    if (look.user_id && look.user_id !== userId) {
      return res.status(403).json({
        error: 'Access denied',
        code: 'ACCESS_DENIED'
      });
    }

    // Generate signed URLs for result images
    let resultUrls = [];
    if (look.result_images && look.result_images.length > 0) {
      for (const imagePath of look.result_images) {
        const { data: signedUrl } = await supabase.storage
          .from('looks')
          .createSignedUrl(imagePath, 3600);
        
        if (signedUrl) {
          resultUrls.push(signedUrl.signedUrl);
        }
      }
    }

    res.json({
      look: {
        id: look.id,
        status: look.status,
        style: look.style,
        occasion: look.occasion,
        colors: look.colors,
        preferences: look.preferences,
        budgetRange: look.budget_range,
        bodyType: look.body_type,
        gender: look.gender,
        createdAt: look.created_at,
        completedAt: look.completed_at,
        resultImages: resultUrls,
        suggestions: look.suggestions,
        errorMessage: look.error_message,
        processingTime: look.completed_at ? 
          Math.round((new Date(look.completed_at) - new Date(look.created_at)) / 1000) : null
      }
    });
  })
);

/**
 * GET /v1/looks
 * Get user's generated looks (requires authentication)
 */
router.get('/',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const status = req.query.status;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('looks_generated')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status) {
      query = query.eq('status', status);
    }

    const { data: looks, error, count } = await query;

    if (error) {
      logger.error('Failed to fetch user looks:', error);
      throw new Error('Failed to fetch looks');
    }

    res.json({
      looks: looks?.map(look => ({
        id: look.id,
        status: look.status,
        style: look.style,
        occasion: look.occasion,
        createdAt: look.created_at,
        completedAt: look.completed_at,
        resultCount: look.result_images?.length || 0,
        processingTime: look.completed_at ? 
          Math.round((new Date(look.completed_at) - new Date(look.created_at)) / 1000) : null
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
  })
);

module.exports = router;