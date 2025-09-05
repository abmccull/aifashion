const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, NotFoundError } = require('../middleware/errorHandler');
const { requireOwnership } = require('../middleware/auth');
const imageProcessor = require('../services/imageProcessor');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

// Configure multer for memory storage
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 1 // Single file for wardrobe items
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
 * POST /v1/wardrobe
 * Add new wardrobe item with image processing and categorization
 */
router.post('/',
  upload.single('image'),
  [
    body('name')
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage('Name must be between 1 and 100 characters'),
    body('category')
      .isIn(['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'])
      .withMessage('Category must be one of: top, bottom, dress, outerwear, shoes, accessory'),
    body('subcategory')
      .optional()
      .trim()
      .isLength({ max: 50 })
      .withMessage('Subcategory must be less than 50 characters'),
    body('brand')
      .optional()
      .trim()
      .isLength({ max: 50 })
      .withMessage('Brand must be less than 50 characters'),
    body('color')
      .optional()
      .trim()
      .isLength({ max: 30 })
      .withMessage('Color must be less than 30 characters'),
    body('size')
      .optional()
      .trim()
      .isLength({ max: 20 })
      .withMessage('Size must be less than 20 characters'),
    body('season')
      .optional()
      .isIn(['spring', 'summer', 'fall', 'winter', 'all'])
      .withMessage('Season must be one of: spring, summer, fall, winter, all'),
    body('price')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Price must be a positive number'),
    body('purchase_date')
      .optional()
      .isISO8601()
      .withMessage('Purchase date must be a valid ISO 8601 date'),
    body('tags')
      .optional()
      .isArray()
      .withMessage('Tags must be an array'),
    body('tags.*')
      .optional()
      .trim()
      .isLength({ min: 1, max: 30 })
      .withMessage('Each tag must be between 1 and 30 characters'),
    body('notes')
      .optional()
      .trim()
      .isLength({ max: 500 })
      .withMessage('Notes must be less than 500 characters')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }

    if (!req.file) {
      throw new ValidationError('Image is required');
    }

    const {
      name,
      category,
      subcategory,
      brand,
      color,
      size,
      season = 'all',
      price,
      purchase_date,
      tags = [],
      notes
    } = req.body;

    const userId = req.user.id;
    const itemId = uuidv4();

    try {
      // Process the uploaded image
      const processedImage = await imageProcessor.processWardrobeItem(req.file.buffer, {
        removeBackground: true,
        optimize: true,
        generateThumbnail: true,
        extractColors: true
      });

      // Upload processed images to Supabase Storage
      const fileName = `wardrobe/${userId}/${itemId}_${Date.now()}`;
      
      // Upload optimized image
      const { data: optimizedUpload, error: optimizedError } = await supabase.storage
        .from('wardrobe')
        .upload(`${fileName}.webp`, processedImage.optimizedBuffer, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });

      if (optimizedError) {
        throw new Error(`Optimized image upload failed: ${optimizedError.message}`);
      }

      // Upload thumbnail
      const { data: thumbnailUpload, error: thumbnailError } = await supabase.storage
        .from('wardrobe')
        .upload(`${fileName}_thumb.webp`, processedImage.thumbnailBuffer, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });

      if (thumbnailError) {
        throw new Error(`Thumbnail upload failed: ${thumbnailError.message}`);
      }

      // Upload background-removed image if available
      let bgRemovedPath = null;
      if (processedImage.backgroundRemovedBuffer) {
        const { data: bgRemovedUpload, error: bgRemovedError } = await supabase.storage
          .from('wardrobe')
          .upload(`${fileName}_no_bg.png`, processedImage.backgroundRemovedBuffer, {
            contentType: 'image/png',
            cacheControl: '3600'
          });

        if (!bgRemovedError) {
          bgRemovedPath = bgRemovedUpload.path;
        }
      }

      // Get public URLs
      const optimizedUrl = supabase.storage.from('wardrobe').getPublicUrl(optimizedUpload.path).data.publicUrl;
      const thumbnailUrl = supabase.storage.from('wardrobe').getPublicUrl(thumbnailUpload.path).data.publicUrl;

      // Create wardrobe item record
      const wardrobeItem = {
        id: itemId,
        user_id: userId,
        name,
        category,
        subcategory,
        brand,
        color: color || processedImage.dominantColor,
        size,
        season,
        price: price ? parseFloat(price) : null,
        purchase_date: purchase_date || null,
        tags,
        notes,
        original_filename: req.file.originalname,
        file_size: req.file.size,
        mime_type: req.file.mimetype,
        storage_path: optimizedUpload.path,
        thumbnail_path: thumbnailUpload.path,
        background_removed_path: bgRemovedPath,
        optimized_url: optimizedUrl,
        thumbnail_url: thumbnailUrl,
        image_metadata: {
          width: processedImage.width,
          height: processedImage.height,
          dominantColors: processedImage.dominantColors,
          extractedFeatures: processedImage.features
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      const { data: createdItem, error: createError } = await supabase
        .from('wardrobe_items')
        .insert([wardrobeItem])
        .select()
        .single();

      if (createError) {
        logger.error('Wardrobe item creation failed:', createError);
        throw new Error('Failed to create wardrobe item');
      }

      logger.info('Wardrobe item created successfully', {
        itemId,
        userId,
        name,
        category,
        originalSize: req.file.size,
        processedSize: processedImage.optimizedBuffer.length
      });

      res.status(201).json({
        message: 'Wardrobe item added successfully',
        item: {
          id: createdItem.id,
          name: createdItem.name,
          category: createdItem.category,
          subcategory: createdItem.subcategory,
          brand: createdItem.brand,
          color: createdItem.color,
          size: createdItem.size,
          season: createdItem.season,
          price: createdItem.price,
          purchaseDate: createdItem.purchase_date,
          tags: createdItem.tags,
          notes: createdItem.notes,
          thumbnailUrl: createdItem.thumbnail_url,
          optimizedUrl: createdItem.optimized_url,
          dominantColors: createdItem.image_metadata?.dominantColors,
          createdAt: createdItem.created_at
        }
      });

    } catch (error) {
      logger.error('Wardrobe item upload failed:', {
        error: error.message,
        userId,
        fileName: req.file?.originalname
      });
      throw error;
    }
  })
);

/**
 * GET /v1/wardrobe
 * Get user's wardrobe items with filtering and pagination
 */
router.get('/',
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const category = req.query.category;
    const season = req.query.season;
    const color = req.query.color;
    const brand = req.query.brand;
    const search = req.query.search;
    const sortBy = req.query.sort_by || 'created_at';
    const sortOrder = req.query.sort_order === 'asc' ? 'ascending' : 'descending';
    const offset = (page - 1) * limit;

    let query = supabase
      .from('wardrobe_items')
      .select('*', { count: 'exact' })
      .eq('user_id', userId);

    // Apply filters
    if (category) {
      query = query.eq('category', category);
    }
    
    if (season && season !== 'all') {
      query = query.or(`season.eq.${season},season.eq.all`);
    }
    
    if (color) {
      query = query.ilike('color', `%${color}%`);
    }
    
    if (brand) {
      query = query.ilike('brand', `%${brand}%`);
    }
    
    if (search) {
      query = query.or(`name.ilike.%${search}%,notes.ilike.%${search}%,tags.cs.[${search}]`);
    }

    // Apply sorting and pagination
    const validSortFields = ['created_at', 'updated_at', 'name', 'category', 'brand', 'price'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'created_at';
    
    query = query
      .order(sortField, { ascending: sortOrder === 'ascending' })
      .range(offset, offset + limit - 1);

    const { data: items, error, count } = await query;

    if (error) {
      logger.error('Failed to fetch wardrobe items:', error);
      throw new Error('Failed to fetch wardrobe items');
    }

    res.json({
      items: items?.map(item => ({
        id: item.id,
        name: item.name,
        category: item.category,
        subcategory: item.subcategory,
        brand: item.brand,
        color: item.color,
        size: item.size,
        season: item.season,
        price: item.price,
        purchaseDate: item.purchase_date,
        tags: item.tags,
        notes: item.notes,
        thumbnailUrl: item.thumbnail_url,
        optimizedUrl: item.optimized_url,
        dominantColors: item.image_metadata?.dominantColors,
        createdAt: item.created_at,
        updatedAt: item.updated_at
      })) || [],
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
        hasNext: page < Math.ceil(count / limit),
        hasPrevious: page > 1
      },
      filters: {
        category,
        season,
        color,
        brand,
        search
      }
    });
  })
);

/**
 * GET /v1/wardrobe/:id
 * Get a specific wardrobe item
 */
router.get('/:id',
  requireOwnership('id', 'user_id', 'wardrobe_items'),
  asyncHandler(async (req, res) => {
    const itemId = req.params.id;
    const userId = req.user.id;

    const { data: item, error } = await supabase
      .from('wardrobe_items')
      .select('*')
      .eq('id', itemId)
      .eq('user_id', userId)
      .single();

    if (error || !item) {
      throw new NotFoundError('Wardrobe item not found');
    }

    // Generate signed URLs for high-resolution images
    let signedUrls = {};
    
    if (item.storage_path) {
      const { data: optimizedUrl } = await supabase.storage
        .from('wardrobe')
        .createSignedUrl(item.storage_path, 3600);
      signedUrls.optimized = optimizedUrl?.signedUrl;
    }

    if (item.background_removed_path) {
      const { data: bgRemovedUrl } = await supabase.storage
        .from('wardrobe')
        .createSignedUrl(item.background_removed_path, 3600);
      signedUrls.backgroundRemoved = bgRemovedUrl?.signedUrl;
    }

    res.json({
      item: {
        id: item.id,
        name: item.name,
        category: item.category,
        subcategory: item.subcategory,
        brand: item.brand,
        color: item.color,
        size: item.size,
        season: item.season,
        price: item.price,
        purchaseDate: item.purchase_date,
        tags: item.tags,
        notes: item.notes,
        originalFilename: item.original_filename,
        fileSize: item.file_size,
        mimeType: item.mime_type,
        thumbnailUrl: item.thumbnail_url,
        optimizedUrl: item.optimized_url,
        signedUrls,
        imageMetadata: item.image_metadata,
        createdAt: item.created_at,
        updatedAt: item.updated_at
      }
    });
  })
);

/**
 * PUT /v1/wardrobe/:id
 * Update a wardrobe item (excluding image)
 */
router.put('/:id',
  requireOwnership('id', 'user_id', 'wardrobe_items'),
  [
    body('name')
      .optional()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage('Name must be between 1 and 100 characters'),
    body('category')
      .optional()
      .isIn(['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'])
      .withMessage('Category must be one of: top, bottom, dress, outerwear, shoes, accessory'),
    body('subcategory')
      .optional()
      .trim()
      .isLength({ max: 50 })
      .withMessage('Subcategory must be less than 50 characters'),
    body('brand')
      .optional()
      .trim()
      .isLength({ max: 50 })
      .withMessage('Brand must be less than 50 characters'),
    body('color')
      .optional()
      .trim()
      .isLength({ max: 30 })
      .withMessage('Color must be less than 30 characters'),
    body('size')
      .optional()
      .trim()
      .isLength({ max: 20 })
      .withMessage('Size must be less than 20 characters'),
    body('season')
      .optional()
      .isIn(['spring', 'summer', 'fall', 'winter', 'all'])
      .withMessage('Season must be one of: spring, summer, fall, winter, all'),
    body('price')
      .optional()
      .isFloat({ min: 0 })
      .withMessage('Price must be a positive number'),
    body('purchase_date')
      .optional()
      .isISO8601()
      .withMessage('Purchase date must be a valid ISO 8601 date'),
    body('tags')
      .optional()
      .isArray()
      .withMessage('Tags must be an array'),
    body('tags.*')
      .optional()
      .trim()
      .isLength({ min: 1, max: 30 })
      .withMessage('Each tag must be between 1 and 30 characters'),
    body('notes')
      .optional()
      .trim()
      .isLength({ max: 500 })
      .withMessage('Notes must be less than 500 characters')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }

    const itemId = req.params.id;
    const userId = req.user.id;
    const updateData = { ...req.body };

    // Remove undefined values
    Object.keys(updateData).forEach(key => 
      updateData[key] === undefined && delete updateData[key]
    );

    if (Object.keys(updateData).length === 0) {
      throw new ValidationError('No valid fields provided for update');
    }

    // Add update timestamp
    updateData.updated_at = new Date().toISOString();

    // Parse price if provided
    if (updateData.price !== undefined) {
      updateData.price = updateData.price ? parseFloat(updateData.price) : null;
    }

    const { data: updatedItem, error } = await supabase
      .from('wardrobe_items')
      .update(updateData)
      .eq('id', itemId)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) {
      logger.error('Wardrobe item update failed:', error);
      throw new Error('Failed to update wardrobe item');
    }

    logger.info('Wardrobe item updated successfully', {
      itemId,
      userId,
      updatedFields: Object.keys(updateData)
    });

    res.json({
      message: 'Wardrobe item updated successfully',
      item: {
        id: updatedItem.id,
        name: updatedItem.name,
        category: updatedItem.category,
        subcategory: updatedItem.subcategory,
        brand: updatedItem.brand,
        color: updatedItem.color,
        size: updatedItem.size,
        season: updatedItem.season,
        price: updatedItem.price,
        purchaseDate: updatedItem.purchase_date,
        tags: updatedItem.tags,
        notes: updatedItem.notes,
        thumbnailUrl: updatedItem.thumbnail_url,
        optimizedUrl: updatedItem.optimized_url,
        createdAt: updatedItem.created_at,
        updatedAt: updatedItem.updated_at
      }
    });
  })
);

/**
 * DELETE /v1/wardrobe/:id
 * Delete a wardrobe item and its associated images
 */
router.delete('/:id',
  requireOwnership('id', 'user_id', 'wardrobe_items'),
  asyncHandler(async (req, res) => {
    const itemId = req.params.id;
    const userId = req.user.id;

    // Get item details first
    const { data: item, error: fetchError } = await supabase
      .from('wardrobe_items')
      .select('storage_path, thumbnail_path, background_removed_path')
      .eq('id', itemId)
      .eq('user_id', userId)
      .single();

    if (fetchError || !item) {
      throw new NotFoundError('Wardrobe item not found');
    }

    try {
      // Delete images from storage
      const filesToDelete = [
        item.storage_path,
        item.thumbnail_path,
        item.background_removed_path
      ].filter(Boolean);

      if (filesToDelete.length > 0) {
        const { error: storageError } = await supabase.storage
          .from('wardrobe')
          .remove(filesToDelete);

        if (storageError) {
          logger.error('Storage deletion failed:', storageError);
          // Continue with database deletion even if storage fails
        }
      }

      // Delete database record
      const { error: deleteError } = await supabase
        .from('wardrobe_items')
        .delete()
        .eq('id', itemId)
        .eq('user_id', userId);

      if (deleteError) {
        logger.error('Wardrobe item database deletion failed:', deleteError);
        throw new Error('Failed to delete wardrobe item');
      }

      logger.info('Wardrobe item deleted successfully', { itemId, userId });

      res.json({
        message: 'Wardrobe item deleted successfully'
      });

    } catch (error) {
      logger.error('Wardrobe item deletion failed:', error);
      throw error;
    }
  })
);

/**
 * GET /v1/wardrobe/stats
 * Get user's wardrobe statistics
 */
router.get('/stats/summary',
  asyncHandler(async (req, res) => {
    const userId = req.user.id;

    // Get category counts
    const { data: categoryStats, error: categoryError } = await supabase
      .from('wardrobe_items')
      .select('category')
      .eq('user_id', userId);

    if (categoryError) {
      throw new Error('Failed to fetch wardrobe statistics');
    }

    const categoryCounts = {};
    categoryStats.forEach(item => {
      categoryCounts[item.category] = (categoryCounts[item.category] || 0) + 1;
    });

    // Get recent items
    const { data: recentItems, error: recentError } = await supabase
      .from('wardrobe_items')
      .select('id, name, category, thumbnail_url, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(5);

    if (recentError) {
      throw new Error('Failed to fetch recent items');
    }

    res.json({
      stats: {
        totalItems: categoryStats.length,
        categoryCounts,
        recentItems: recentItems || []
      }
    });
  })
);

/**
 * GET /v1/wardrobe/try-ons
 * Get saved try-on results
 */
router.get('/try-ons',
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const garmentType = req.query.garmentType;
    const offset = (page - 1) * limit;

    try {
      // Get completed renders with joined base look data
      let query = supabase
        .from('renders')
        .select(`
          id,
          garment_type,
          garment_colors,
          result_image_url,
          thumbnail_url,
          preview_url,
          processing_time_ms,
          created_at,
          completed_at,
          base_looks!inner(
            id,
            thumbnail_url
          )
        `, { count: 'exact' })
        .eq('user_id', userId)
        .eq('status', 'completed')
        .not('result_image_url', 'is', null)
        .order('completed_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (garmentType) {
        query = query.eq('garment_type', garmentType);
      }

      const { data: tryOns, error, count } = await query;

      if (error) {
        logger.error('Failed to fetch try-ons:', error);
        throw new Error('Failed to fetch saved try-ons');
      }

      // Generate signed URLs for images
      const tryOnsWithUrls = await Promise.all(
        (tryOns || []).map(async (tryOn) => {
          let signedUrls = {};
          
          // Generate signed URL for result thumbnail
          if (tryOn.thumbnail_url) {
            try {
              const { data: thumbnailSignedUrl } = await supabase.storage
                .from('renders')
                .createSignedUrl(tryOn.thumbnail_url.split('/').slice(-2).join('/'), 3600);
              signedUrls.thumbnail = thumbnailSignedUrl?.signedUrl || tryOn.thumbnail_url;
            } catch (urlError) {
              logger.warn('Failed to generate signed URL for try-on thumbnail:', urlError);
            }
          }
          
          // Generate signed URL for result image
          if (tryOn.result_image_url) {
            try {
              const { data: resultSignedUrl } = await supabase.storage
                .from('renders')
                .createSignedUrl(tryOn.result_image_url.split('/').slice(-2).join('/'), 3600);
              signedUrls.result = resultSignedUrl?.signedUrl || tryOn.result_image_url;
            } catch (urlError) {
              logger.warn('Failed to generate signed URL for try-on result:', urlError);
            }
          }

          return {
            id: tryOn.id,
            garmentType: tryOn.garment_type,
            garmentColors: tryOn.garment_colors,
            baseLookThumbnail: tryOn.base_looks?.thumbnail_url,
            thumbnailUrl: signedUrls.thumbnail,
            resultImageUrl: signedUrls.result,
            processingTime: tryOn.processing_time_ms ? Math.round(tryOn.processing_time_ms / 1000) : null,
            createdAt: tryOn.created_at,
            completedAt: tryOn.completed_at
          };
        })
      );

      res.json({
        tryOns: tryOnsWithUrls,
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
      logger.error('Failed to fetch saved try-ons:', {
        error: error.message,
        userId
      });
      throw error;
    }
  })
);

module.exports = router;