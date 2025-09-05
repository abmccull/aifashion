const express = require('express');
const multer = require('multer');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, NotFoundError } = require('../middleware/errorHandler');
const { requireOwnership, userRateLimit } = require('../middleware/auth');
const imageProcessor = require('../services/imageProcessor');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.IMAGE.MAX_FILE_SIZE,
    files: 5 // Max 5 files per request
  },
  fileFilter: (req, file, cb) => {
    if (config.IMAGE.ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new ValidationError(`File type ${file.mimetype} not allowed`), false);
    }
  }
});

// Rate limiting for image uploads
const uploadRateLimit = userRateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 uploads per minute
  keyGenerator: (req) => `upload:${req.user.id}`
});

// Upload single image endpoint
router.post('/upload', 
  uploadRateLimit,
  upload.single('image'),
  [
    body('type')
      .isIn(['base', 'garment', 'reference'])
      .withMessage('Image type must be: base, garment, or reference'),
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
      throw new ValidationError('No image file provided');
    }
    
    const { type, description } = req.body;
    const userId = req.user.id;
    const imageId = uuidv4();
    const originalName = req.file.originalname;
    const fileExtension = path.extname(originalName).toLowerCase();
    
    try {
      // Process image (resize, optimize, generate thumbnail)
      const processedImages = await imageProcessor.processUploadedImage(req.file.buffer, {
        imageId,
        originalName,
        type,
        quality: config.IMAGE.QUALITY,
        thumbnailSize: config.IMAGE.THUMBNAIL_SIZE
      });
      
      // Upload original and processed images to Supabase Storage
      const uploadTasks = [
        // Original image
        supabase.storage
          .from('images')
          .upload(`${userId}/${imageId}/original${fileExtension}`, processedImages.original, {
            cacheControl: '3600',
            upsert: false,
            contentType: req.file.mimetype
          }),
        
        // Optimized image
        supabase.storage
          .from('images')
          .upload(`${userId}/${imageId}/optimized${fileExtension}`, processedImages.optimized, {
            cacheControl: '3600',
            upsert: false,
            contentType: req.file.mimetype
          }),
        
        // Thumbnail
        supabase.storage
          .from('images')
          .upload(`${userId}/${imageId}/thumbnail.webp`, processedImages.thumbnail, {
            cacheControl: '3600',
            upsert: false,
            contentType: 'image/webp'
          })
      ];
      
      const uploadResults = await Promise.all(uploadTasks);
      
      // Check for upload errors
      const uploadError = uploadResults.find(result => result.error);
      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.error.message}`);
      }
      
      // Get signed URLs for the uploaded images
      const { data: originalUrl } = await supabase.storage
        .from('images')
        .createSignedUrl(`${userId}/${imageId}/original${fileExtension}`, 3600);
      
      const { data: optimizedUrl } = await supabase.storage
        .from('images')
        .createSignedUrl(`${userId}/${imageId}/optimized${fileExtension}`, 3600);
      
      const { data: thumbnailUrl } = await supabase.storage
        .from('images')
        .createSignedUrl(`${userId}/${imageId}/thumbnail.webp`, 3600);
      
      // Save image metadata to database
      const { data: image, error: dbError } = await supabase
        .from('images')
        .insert([{
          id: imageId,
          user_id: userId,
          type,
          original_name: originalName,
          file_size: req.file.size,
          mime_type: req.file.mimetype,
          dimensions: processedImages.metadata.dimensions,
          description: description || null,
          original_url: originalUrl.signedUrl,
          optimized_url: optimizedUrl.signedUrl,
          thumbnail_url: thumbnailUrl.signedUrl,
          storage_path: `${userId}/${imageId}`,
          metadata: {
            format: processedImages.metadata.format,
            colorSpace: processedImages.metadata.colorSpace,
            hasAlpha: processedImages.metadata.hasAlpha,
            uploadedAt: new Date().toISOString()
          },
          created_at: new Date().toISOString()
        }])
        .select()
        .single();
      
      if (dbError) {
        // Clean up uploaded files if database insert fails
        const cleanupTasks = uploadResults.map(result => 
          supabase.storage.from('images').remove([result.data.path])
        );
        await Promise.all(cleanupTasks);
        
        logger.error('Image metadata save failed:', dbError);
        throw new Error('Failed to save image metadata');
      }
      
      logger.info('Image uploaded successfully', {
        imageId,
        userId,
        type,
        fileSize: req.file.size,
        originalName
      });
      
      res.status(201).json({
        message: 'Image uploaded successfully',
        image: {
          id: image.id,
          type: image.type,
          originalName: image.original_name,
          fileSize: image.file_size,
          dimensions: image.dimensions,
          description: image.description,
          urls: {
            original: image.original_url,
            optimized: image.optimized_url,
            thumbnail: image.thumbnail_url
          },
          createdAt: image.created_at
        }
      });
      
    } catch (error) {
      logger.error('Image upload failed:', {
        error: error.message,
        userId,
        originalName: req.file.originalname
      });
      throw error;
    }
  })
);

// Upload multiple images endpoint
router.post('/upload/batch',
  uploadRateLimit,
  upload.array('images', 5),
  [
    body('type')
      .isIn(['base', 'garment', 'reference'])
      .withMessage('Image type must be: base, garment, or reference')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }
    
    if (!req.files || req.files.length === 0) {
      throw new ValidationError('No image files provided');
    }
    
    const { type } = req.body;
    const userId = req.user.id;
    const uploadedImages = [];
    
    try {
      // Process each image
      for (const file of req.files) {
        const imageId = uuidv4();
        const originalName = file.originalname;
        const fileExtension = path.extname(originalName).toLowerCase();
        
        // Process image
        const processedImages = await imageProcessor.processUploadedImage(file.buffer, {
          imageId,
          originalName,
          type,
          quality: config.IMAGE.QUALITY,
          thumbnailSize: config.IMAGE.THUMBNAIL_SIZE
        });
        
        // Upload to storage
        const uploadTasks = [
          supabase.storage.from('images').upload(`${userId}/${imageId}/original${fileExtension}`, processedImages.original),
          supabase.storage.from('images').upload(`${userId}/${imageId}/optimized${fileExtension}`, processedImages.optimized),
          supabase.storage.from('images').upload(`${userId}/${imageId}/thumbnail.webp`, processedImages.thumbnail)
        ];
        
        const uploadResults = await Promise.all(uploadTasks);
        const uploadError = uploadResults.find(result => result.error);
        if (uploadError) throw new Error(`Upload failed: ${uploadError.error.message}`);
        
        // Get URLs and save to database
        const { data: originalUrl } = await supabase.storage.from('images').createSignedUrl(`${userId}/${imageId}/original${fileExtension}`, 3600);
        const { data: optimizedUrl } = await supabase.storage.from('images').createSignedUrl(`${userId}/${imageId}/optimized${fileExtension}`, 3600);
        const { data: thumbnailUrl } = await supabase.storage.from('images').createSignedUrl(`${userId}/${imageId}/thumbnail.webp`, 3600);
        
        const { data: image, error: dbError } = await supabase
          .from('images')
          .insert([{
            id: imageId,
            user_id: userId,
            type,
            original_name: originalName,
            file_size: file.size,
            mime_type: file.mimetype,
            dimensions: processedImages.metadata.dimensions,
            original_url: originalUrl.signedUrl,
            optimized_url: optimizedUrl.signedUrl,
            thumbnail_url: thumbnailUrl.signedUrl,
            storage_path: `${userId}/${imageId}`,
            metadata: processedImages.metadata,
            created_at: new Date().toISOString()
          }])
          .select()
          .single();
        
        if (dbError) throw dbError;
        
        uploadedImages.push({
          id: image.id,
          type: image.type,
          originalName: image.original_name,
          urls: {
            original: image.original_url,
            optimized: image.optimized_url,
            thumbnail: image.thumbnail_url
          }
        });
      }
      
      logger.info('Batch image upload successful', {
        userId,
        count: uploadedImages.length,
        type
      });
      
      res.status(201).json({
        message: `${uploadedImages.length} images uploaded successfully`,
        images: uploadedImages
      });
      
    } catch (error) {
      logger.error('Batch image upload failed:', error);
      throw error;
    }
  })
);

// Get user's images
router.get('/', asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const page = parseInt(req.query.page) || 1;
  const limit = Math.min(parseInt(req.query.limit) || 20, 50);
  const type = req.query.type; // Optional filter by type
  const offset = (page - 1) * limit;
  
  let query = supabase
    .from('images')
    .select(`
      id,
      type,
      original_name,
      file_size,
      dimensions,
      description,
      thumbnail_url,
      created_at
    `, { count: 'exact' })
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  
  if (type) {
    query = query.eq('type', type);
  }
  
  const { data: images, error, count } = await query;
  
  if (error) {
    logger.error('Failed to fetch user images:', error);
    throw new Error('Failed to fetch images');
  }
  
  res.json({
    images: images || [],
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

// Get specific image
router.get('/:id', 
  requireOwnership('id', 'user_id'),
  asyncHandler(async (req, res) => {
    const imageId = req.params.id;
    const userId = req.user.id;
    
    const { data: image, error } = await supabase
      .from('images')
      .select('*')
      .eq('id', imageId)
      .eq('user_id', userId)
      .single();
    
    if (error || !image) {
      throw new NotFoundError('Image not found');
    }
    
    // Generate fresh signed URLs
    const { data: originalUrl } = await supabase.storage
      .from('images')
      .createSignedUrl(`${image.storage_path}/original.${image.mime_type.split('/')[1]}`, 3600);
    
    const { data: optimizedUrl } = await supabase.storage
      .from('images')
      .createSignedUrl(`${image.storage_path}/optimized.${image.mime_type.split('/')[1]}`, 3600);
    
    const { data: thumbnailUrl } = await supabase.storage
      .from('images')
      .createSignedUrl(`${image.storage_path}/thumbnail.webp`, 3600);
    
    res.json({
      image: {
        id: image.id,
        type: image.type,
        originalName: image.original_name,
        fileSize: image.file_size,
        mimeType: image.mime_type,
        dimensions: image.dimensions,
        description: image.description,
        urls: {
          original: originalUrl.signedUrl,
          optimized: optimizedUrl.signedUrl,
          thumbnail: thumbnailUrl.signedUrl
        },
        metadata: image.metadata,
        createdAt: image.created_at
      }
    });
  })
);

// Delete image
router.delete('/:id',
  requireOwnership('id', 'user_id'),
  asyncHandler(async (req, res) => {
    const imageId = req.params.id;
    const userId = req.user.id;
    
    // Get image details first
    const { data: image, error: fetchError } = await supabase
      .from('images')
      .select('storage_path, mime_type')
      .eq('id', imageId)
      .eq('user_id', userId)
      .single();
    
    if (fetchError || !image) {
      throw new NotFoundError('Image not found');
    }
    
    try {
      // Delete files from storage
      const fileExtension = image.mime_type.split('/')[1];
      const filesToDelete = [
        `${image.storage_path}/original.${fileExtension}`,
        `${image.storage_path}/optimized.${fileExtension}`,
        `${image.storage_path}/thumbnail.webp`
      ];
      
      const { error: storageError } = await supabase.storage
        .from('images')
        .remove(filesToDelete);
      
      if (storageError) {
        logger.error('Storage deletion failed:', storageError);
        // Continue with database deletion even if storage fails
      }
      
      // Delete from database
      const { error: dbError } = await supabase
        .from('images')
        .delete()
        .eq('id', imageId)
        .eq('user_id', userId);
      
      if (dbError) {
        logger.error('Image database deletion failed:', dbError);
        throw new Error('Failed to delete image');
      }
      
      logger.info('Image deleted successfully', { imageId, userId });
      
      res.json({
        message: 'Image deleted successfully'
      });
      
    } catch (error) {
      logger.error('Image deletion failed:', error);
      throw error;
    }
  })
);

// Update image metadata
router.patch('/:id',
  requireOwnership('id', 'user_id'),
  [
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
    
    const imageId = req.params.id;
    const userId = req.user.id;
    const { description } = req.body;
    
    const { data: image, error } = await supabase
      .from('images')
      .update({
        description,
        updated_at: new Date().toISOString()
      })
      .eq('id', imageId)
      .eq('user_id', userId)
      .select()
      .single();
    
    if (error) {
      if (error.code === 'PGRST116') {
        throw new NotFoundError('Image not found');
      }
      logger.error('Image update failed:', error);
      throw new Error('Failed to update image');
    }
    
    logger.info('Image metadata updated', { imageId, userId });
    
    res.json({
      message: 'Image updated successfully',
      image: {
        id: image.id,
        description: image.description,
        updatedAt: image.updated_at
      }
    });
  })
);

module.exports = router;