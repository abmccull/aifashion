const { createClient } = require('@supabase/supabase-js');
const { v4: uuidv4 } = require('uuid');
const sharp = require('sharp');
const config = require('../config/environment');
const logger = require('../utils/logger');
const imageProcessor = require('./imageProcessor');
const geminiIntegration = require('./geminiIntegration');
const queueManager = require('./queueManager');

class TryOnService {
  constructor() {
    this.supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);
    this.maxBaseLooks = 10;
    this.supportedGarmentTypes = [
      'shirt', 'blouse', 'dress', 'pants', 'jeans', 'shorts', 
      'skirt', 'jacket', 'coat', 'sweater', 'hoodie', 'tank_top'
    ];
  }

  /**
   * Process and store a base look image with pose detection and body measurements
   * @param {string} userId - User ID
   * @param {Buffer} imageBuffer - Raw image buffer
   * @param {Object} metadata - Image metadata
   * @returns {Object} Processed base look data
   */
  async processBaseLook(userId, imageBuffer, metadata = {}) {
    const transaction = await this.supabase.rpc('begin_transaction');
    
    try {
      // Check user's base look limit (max 10 per user)
      const { data: existingLooks, error: countError } = await this.supabase
        .from('base_looks')
        .select('id')
        .eq('user_id', userId)
        .eq('is_active', true);

      if (countError) {
        throw new Error(`Failed to check existing base looks: ${countError.message}`);
      }

      if (existingLooks && existingLooks.length >= this.maxBaseLooks) {
        throw new Error(`Maximum base looks limit reached (${this.maxBaseLooks}). Please delete existing looks to add new ones.`);
      }

      const baseLookId = uuidv4();
      
      // Process the image for pose detection and segmentation
      const processedImage = await this.analyzeBaseLookImage(imageBuffer);
      
      // Validate that the image contains a detectable person
      if (!processedImage.poseData || !processedImage.poseData.keypoints) {
        throw new Error('Unable to detect a person in the image. Please upload a clear photo showing your full body.');
      }

      // Generate different image variants
      const imageVariants = await this.generateImageVariants(imageBuffer, baseLookId);

      // Store images in Supabase Storage
      const storagePath = `base-looks/${userId}/${baseLookId}`;
      const imageUrls = await this.storeBaseLookImages(imageVariants, storagePath);

      // Extract body measurements from pose data
      const bodyMeasurements = this.extractBodyMeasurements(processedImage.poseData, processedImage.metadata);

      // Create segmentation mask for clothing removal
      const segmentationMask = await this.createSegmentationMask(imageBuffer, processedImage.poseData);

      // Store base look record
      const baseLookData = {
        id: baseLookId,
        user_id: userId,
        original_image_url: imageUrls.original,
        processed_image_url: imageUrls.processed,
        thumbnail_url: imageUrls.thumbnail,
        mask_url: imageUrls.mask,
        pose_keypoints: processedImage.poseData.keypoints,
        body_measurements: bodyMeasurements,
        segmentation_data: segmentationMask,
        image_metadata: {
          ...processedImage.metadata,
          original_filename: metadata.originalName,
          upload_timestamp: new Date().toISOString(),
          processing_version: '2.1'
        },
        quality_score: this.calculateImageQuality(processedImage),
        is_active: true,
        created_at: new Date().toISOString()
      };

      const { data: baseLook, error: insertError } = await this.supabase
        .from('base_looks')
        .insert([baseLookData])
        .select()
        .single();

      if (insertError) {
        throw new Error(`Failed to save base look: ${insertError.message}`);
      }

      await this.supabase.rpc('commit_transaction');

      logger.info('Base look processed successfully', {
        baseLookId,
        userId,
        qualityScore: baseLookData.quality_score,
        bodyMeasurements: Object.keys(bodyMeasurements).length
      });

      return {
        id: baseLook.id,
        thumbnailUrl: baseLook.thumbnail_url,
        qualityScore: baseLook.quality_score,
        bodyMeasurements: baseLook.body_measurements,
        createdAt: baseLook.created_at,
        isActive: baseLook.is_active
      };

    } catch (error) {
      await this.supabase.rpc('rollback_transaction');
      logger.error('Base look processing failed:', {
        error: error.message,
        userId,
        imageSize: imageBuffer.length
      });
      throw error;
    }
  }

  /**
   * Process garment image for try-on
   * @param {Buffer} imageBuffer - Raw garment image buffer
   * @param {string} type - Garment type
   * @param {Object} options - Processing options
   * @returns {Object} Processed garment data
   */
  async processGarment(imageBuffer, type, options = {}) {
    try {
      // Validate garment type
      if (!this.supportedGarmentTypes.includes(type)) {
        throw new Error(`Unsupported garment type: ${type}. Supported types: ${this.supportedGarmentTypes.join(', ')}`);
      }

      const garmentId = uuidv4();
      
      // Remove background from garment image
      const backgroundRemoved = await imageProcessor.removeBackground(imageBuffer);
      
      // Detect garment properties
      const garmentAnalysis = await this.analyzeGarment(backgroundRemoved, type);
      
      // Optimize garment image for AI processing
      const optimizedGarment = await imageProcessor.optimizeImage(backgroundRemoved, {
        maxWidth: 512,
        maxHeight: 512,
        quality: 90
      });

      // Generate thumbnail
      const thumbnail = await imageProcessor.generateThumbnail(backgroundRemoved, {
        size: 256
      });

      // Extract dominant colors and patterns
      const colorData = await imageProcessor.extractColors(backgroundRemoved);
      
      // Normalize garment for consistent AI processing
      const normalizedGarment = await this.normalizeGarment(optimizedGarment, garmentAnalysis);

      const processedGarment = {
        id: garmentId,
        type,
        originalBuffer: imageBuffer,
        backgroundRemovedBuffer: backgroundRemoved,
        optimizedBuffer: optimizedGarment,
        thumbnailBuffer: thumbnail,
        normalizedBuffer: normalizedGarment,
        analysis: garmentAnalysis,
        colors: colorData,
        metadata: {
          processedAt: new Date().toISOString(),
          size: {
            original: imageBuffer.length,
            processed: optimizedGarment.length,
            thumbnail: thumbnail.length
          }
        }
      };

      logger.info('Garment processed successfully', {
        garmentId,
        type,
        dominantColor: colorData.dominant,
        confidence: garmentAnalysis.confidence
      });

      return processedGarment;

    } catch (error) {
      logger.error('Garment processing failed:', {
        error: error.message,
        type,
        imageSize: imageBuffer.length
      });
      throw error;
    }
  }

  /**
   * Generate virtual try-on result
   * @param {string} baseLookId - Base look ID
   * @param {Object} garmentData - Processed garment data
   * @param {string} userId - User ID
   * @param {Object} options - Generation options
   * @returns {Object} Try-on result
   */
  async generateTryOn(baseLookId, garmentData, userId, options = {}) {
    const renderId = uuidv4();
    
    try {
      // Validate user credits/subscription
      const userValidation = await this.validateUserCredits(userId);
      if (!userValidation.hasAccess) {
        throw new Error(userValidation.reason || 'Insufficient credits for try-on generation');
      }

      // Retrieve base look data
      const { data: baseLook, error: baseLookError } = await this.supabase
        .from('base_looks')
        .select('*')
        .eq('id', baseLookId)
        .eq('user_id', userId)
        .eq('is_active', true)
        .single();

      if (baseLookError || !baseLook) {
        throw new Error('Base look not found or access denied');
      }

      // Create render record
      const renderData = {
        id: renderId,
        user_id: userId,
        base_look_id: baseLookId,
        garment_type: garmentData.type,
        garment_colors: garmentData.colors,
        status: 'queued',
        priority: userValidation.isPremium ? 1 : 5, // Premium users get higher priority
        metadata: {
          garment_analysis: garmentData.analysis,
          generation_options: options,
          queue_timestamp: new Date().toISOString()
        },
        created_at: new Date().toISOString()
      };

      const { data: render, error: renderError } = await this.supabase
        .from('renders')
        .insert([renderData])
        .select()
        .single();

      if (renderError) {
        throw new Error(`Failed to create render record: ${renderError.message}`);
      }

      // Prepare job data for queue
      const jobData = {
        renderId,
        userId,
        baseLookId,
        baseLookData: {
          imageUrl: baseLook.processed_image_url,
          poseKeypoints: baseLook.pose_keypoints,
          bodyMeasurements: baseLook.body_measurements,
          segmentationData: baseLook.segmentation_data
        },
        garmentData: {
          id: garmentData.id,
          type: garmentData.type,
          normalizedBuffer: garmentData.normalizedBuffer,
          analysis: garmentData.analysis,
          colors: garmentData.colors
        },
        options: {
          style: options.style || 'natural',
          lighting: options.lighting || 'auto',
          pose: options.pose || 'maintain',
          quality: userValidation.isPremium ? 'high' : 'standard'
        }
      };

      // Add job to render queue
      const job = await queueManager.addRenderJob(jobData, {
        priority: renderData.priority,
        attempts: 3,
        timeout: 10 * 60 * 1000 // 10 minutes
      });

      // Update render status
      await this.supabase
        .from('renders')
        .update({ 
          status: 'processing',
          job_id: job.id,
          started_at: new Date().toISOString()
        })
        .eq('id', renderId);

      // Deduct credits if not premium
      if (!userValidation.isPremium) {
        await this.deductUserCredits(userId, 1);
      }

      logger.info('Try-on generation started', {
        renderId,
        userId,
        baseLookId,
        garmentType: garmentData.type,
        priority: renderData.priority,
        jobId: job.id
      });

      return {
        renderId: render.id,
        status: 'processing',
        estimatedTime: userValidation.isPremium ? '30-60 seconds' : '60-120 seconds',
        priority: renderData.priority,
        jobId: job.id,
        createdAt: render.created_at
      };

    } catch (error) {
      logger.error('Try-on generation failed:', {
        error: error.message,
        renderId,
        userId,
        baseLookId,
        garmentType: garmentData?.type
      });
      
      // Update render status to failed if record was created
      if (renderId) {
        await this.supabase
          .from('renders')
          .update({
            status: 'failed',
            error_message: error.message,
            completed_at: new Date().toISOString()
          })
          .eq('id', renderId);
      }
      
      throw error;
    }
  }

  /**
   * Analyze base look image for pose detection and body measurements
   * @param {Buffer} imageBuffer - Raw image buffer
   * @returns {Object} Analysis results
   */
  async analyzeBaseLookImage(imageBuffer) {
    try {
      // Get image metadata
      const metadata = await sharp(imageBuffer).metadata();
      
      // Call Gemini AI for pose detection
      const poseData = await geminiIntegration.detectPose(imageBuffer);
      
      // Validate pose quality
      if (!this.validatePoseQuality(poseData)) {
        throw new Error('Poor pose quality detected. Please ensure you are standing straight and facing the camera.');
      }

      return {
        poseData,
        metadata: {
          width: metadata.width,
          height: metadata.height,
          format: metadata.format,
          hasAlpha: metadata.hasAlpha,
          aspectRatio: metadata.width / metadata.height
        }
      };

    } catch (error) {
      logger.error('Base look analysis failed:', error);
      throw error;
    }
  }

  /**
   * Analyze garment properties
   * @param {Buffer} imageBuffer - Garment image buffer
   * @param {string} type - Garment type
   * @returns {Object} Garment analysis
   */
  async analyzeGarment(imageBuffer, type) {
    try {
      // Call Gemini AI for garment analysis
      const analysis = await geminiIntegration.analyzeGarment(imageBuffer, type);
      
      return {
        type,
        category: analysis.category,
        style: analysis.style,
        pattern: analysis.pattern,
        material: analysis.material,
        fit: analysis.fit,
        confidence: analysis.confidence,
        boundingBox: analysis.boundingBox,
        features: analysis.features
      };

    } catch (error) {
      logger.error('Garment analysis failed:', error);
      return {
        type,
        category: 'unknown',
        confidence: 0.5,
        features: []
      };
    }
  }

  /**
   * Extract body measurements from pose data
   * @param {Object} poseData - Pose detection results
   * @param {Object} imageMetadata - Image metadata
   * @returns {Object} Body measurements
   */
  extractBodyMeasurements(poseData, imageMetadata) {
    try {
      const keypoints = poseData.keypoints;
      const { width, height } = imageMetadata;
      
      // Calculate relative measurements based on keypoints
      const measurements = {};
      
      // Shoulder width (left shoulder to right shoulder)
      const leftShoulder = keypoints.find(kp => kp.name === 'left_shoulder');
      const rightShoulder = keypoints.find(kp => kp.name === 'right_shoulder');
      
      if (leftShoulder && rightShoulder) {
        measurements.shoulderWidth = Math.abs(leftShoulder.x - rightShoulder.x) / width;
      }
      
      // Torso length (neck to hip)
      const neck = keypoints.find(kp => kp.name === 'neck');
      const leftHip = keypoints.find(kp => kp.name === 'left_hip');
      const rightHip = keypoints.find(kp => kp.name === 'right_hip');
      
      if (neck && leftHip && rightHip) {
        const hipY = (leftHip.y + rightHip.y) / 2;
        measurements.torsoLength = Math.abs(neck.y - hipY) / height;
      }
      
      // Leg length (hip to ankle)
      if (leftHip && rightHip) {
        const leftAnkle = keypoints.find(kp => kp.name === 'left_ankle');
        const rightAnkle = keypoints.find(kp => kp.name === 'right_ankle');
        
        if (leftAnkle && rightAnkle) {
          const hipY = (leftHip.y + rightHip.y) / 2;
          const ankleY = (leftAnkle.y + rightAnkle.y) / 2;
          measurements.legLength = Math.abs(hipY - ankleY) / height;
        }
      }
      
      // Arm length (shoulder to wrist)
      if (leftShoulder) {
        const leftWrist = keypoints.find(kp => kp.name === 'left_wrist');
        if (leftWrist) {
          const armLength = Math.sqrt(
            Math.pow(leftShoulder.x - leftWrist.x, 2) + 
            Math.pow(leftShoulder.y - leftWrist.y, 2)
          ) / Math.min(width, height);
          measurements.armLength = armLength;
        }
      }

      return measurements;

    } catch (error) {
      logger.error('Body measurements extraction failed:', error);
      return {};
    }
  }

  /**
   * Create segmentation mask for clothing removal
   * @param {Buffer} imageBuffer - Original image
   * @param {Object} poseData - Pose detection data
   * @returns {Buffer} Segmentation mask
   */
  async createSegmentationMask(imageBuffer, poseData) {
    try {
      // Call Gemini AI for clothing segmentation
      const segmentationMask = await geminiIntegration.segmentClothing(imageBuffer, poseData);
      
      return segmentationMask;

    } catch (error) {
      logger.error('Segmentation mask creation failed:', error);
      // Return empty mask as fallback
      const metadata = await sharp(imageBuffer).metadata();
      return await sharp({
        create: {
          width: metadata.width,
          height: metadata.height,
          channels: 1,
          background: { r: 0 }
        }
      }).png().toBuffer();
    }
  }

  /**
   * Generate different image variants for base look
   * @param {Buffer} imageBuffer - Original image
   * @param {string} baseLookId - Base look ID
   * @returns {Object} Image variants
   */
  async generateImageVariants(imageBuffer, baseLookId) {
    try {
      const variants = {};
      
      // Original (high quality)
      variants.original = imageBuffer;
      
      // Processed (optimized for AI)
      variants.processed = await imageProcessor.optimizeImage(imageBuffer, {
        maxWidth: 1024,
        maxHeight: 1024,
        quality: 95
      });
      
      // Thumbnail
      variants.thumbnail = await imageProcessor.generateThumbnail(imageBuffer, {
        size: 256
      });
      
      return variants;

    } catch (error) {
      logger.error('Image variants generation failed:', error);
      throw error;
    }
  }

  /**
   * Store base look images in Supabase Storage
   * @param {Object} imageVariants - Image variants
   * @param {string} storagePath - Storage path
   * @returns {Object} Image URLs
   */
  async storeBaseLookImages(imageVariants, storagePath) {
    try {
      const urls = {};
      
      // Upload original
      const { data: originalData, error: originalError } = await this.supabase.storage
        .from('base-looks')
        .upload(`${storagePath}/original.webp`, imageVariants.original, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      
      if (originalError) throw originalError;
      urls.original = this.supabase.storage.from('base-looks').getPublicUrl(originalData.path).data.publicUrl;
      
      // Upload processed
      const { data: processedData, error: processedError } = await this.supabase.storage
        .from('base-looks')
        .upload(`${storagePath}/processed.webp`, imageVariants.processed, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      
      if (processedError) throw processedError;
      urls.processed = this.supabase.storage.from('base-looks').getPublicUrl(processedData.path).data.publicUrl;
      
      // Upload thumbnail
      const { data: thumbnailData, error: thumbnailError } = await this.supabase.storage
        .from('base-looks')
        .upload(`${storagePath}/thumbnail.webp`, imageVariants.thumbnail, {
          contentType: 'image/webp',
          cacheControl: '3600'
        });
      
      if (thumbnailError) throw thumbnailError;
      urls.thumbnail = this.supabase.storage.from('base-looks').getPublicUrl(thumbnailData.path).data.publicUrl;
      
      return urls;

    } catch (error) {
      logger.error('Image storage failed:', error);
      throw error;
    }
  }

  /**
   * Validate pose quality
   * @param {Object} poseData - Pose detection data
   * @returns {boolean} Is pose quality acceptable
   */
  validatePoseQuality(poseData) {
    if (!poseData || !poseData.keypoints) return false;
    
    const keypoints = poseData.keypoints;
    const requiredKeypoints = [
      'neck', 'left_shoulder', 'right_shoulder',
      'left_hip', 'right_hip', 'left_knee', 'right_knee'
    ];
    
    // Check if required keypoints are detected with sufficient confidence
    const detectedKeypoints = requiredKeypoints.filter(kpName => {
      const kp = keypoints.find(k => k.name === kpName);
      return kp && kp.confidence > 0.6;
    });
    
    return detectedKeypoints.length >= requiredKeypoints.length * 0.8; // 80% of required keypoints
  }

  /**
   * Calculate image quality score
   * @param {Object} processedImage - Processed image data
   * @returns {number} Quality score (0-100)
   */
  calculateImageQuality(processedImage) {
    let score = 50; // Base score
    
    // Resolution quality
    const { width, height } = processedImage.metadata;
    const minDimension = Math.min(width, height);
    
    if (minDimension >= 512) score += 20;
    else if (minDimension >= 256) score += 10;
    
    // Pose quality
    if (processedImage.poseData && processedImage.poseData.keypoints) {
      const avgConfidence = processedImage.poseData.keypoints
        .reduce((sum, kp) => sum + kp.confidence, 0) / processedImage.poseData.keypoints.length;
      
      score += Math.round(avgConfidence * 30); // Max 30 points for pose quality
    }
    
    return Math.min(100, Math.max(0, score));
  }

  /**
   * Normalize garment for consistent AI processing
   * @param {Buffer} garmentBuffer - Garment image buffer
   * @param {Object} analysis - Garment analysis
   * @returns {Buffer} Normalized garment buffer
   */
  async normalizeGarment(garmentBuffer, analysis) {
    try {
      // Apply consistent lighting and color normalization
      const normalized = await sharp(garmentBuffer)
        .resize(512, 512, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 0 }
        })
        .normalize()
        .webp({ quality: 95 })
        .toBuffer();
      
      return normalized;

    } catch (error) {
      logger.error('Garment normalization failed:', error);
      return garmentBuffer;
    }
  }

  /**
   * Validate user credits and subscription
   * @param {string} userId - User ID
   * @returns {Object} Validation result
   */
  async validateUserCredits(userId) {
    try {
      const { data: user, error } = await this.supabase
        .from('users')
        .select('subscription_status, credits_remaining, subscription_expires_at')
        .eq('id', userId)
        .single();

      if (error || !user) {
        return { hasAccess: false, reason: 'User not found' };
      }

      // Check premium subscription
      if (user.subscription_status === 'active') {
        const expiresAt = new Date(user.subscription_expires_at);
        if (expiresAt > new Date()) {
          return { hasAccess: true, isPremium: true };
        }
      }

      // Check credits for free users
      if (user.credits_remaining > 0) {
        return { hasAccess: true, isPremium: false, creditsRemaining: user.credits_remaining };
      }

      return { hasAccess: false, reason: 'No credits remaining. Please purchase more credits or upgrade to premium.' };

    } catch (error) {
      logger.error('User validation failed:', error);
      return { hasAccess: false, reason: 'Unable to validate user access' };
    }
  }

  /**
   * Deduct user credits
   * @param {string} userId - User ID
   * @param {number} amount - Credits to deduct
   */
  async deductUserCredits(userId, amount) {
    try {
      const { error } = await this.supabase
        .from('users')
        .update({ 
          credits_remaining: this.supabase.sql`credits_remaining - ${amount}`,
          credits_used: this.supabase.sql`credits_used + ${amount}`
        })
        .eq('id', userId);

      if (error) {
        throw new Error(`Failed to deduct credits: ${error.message}`);
      }

      logger.info('User credits deducted', { userId, amount });

    } catch (error) {
      logger.error('Credit deduction failed:', error);
      throw error;
    }
  }

  /**
   * Get user's base looks
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @returns {Array} Base looks
   */
  async getUserBaseLooks(userId, options = {}) {
    try {
      const { limit = 20, offset = 0, active_only = true } = options;
      
      let query = this.supabase
        .from('base_looks')
        .select('id, thumbnail_url, quality_score, created_at, is_active')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (active_only) {
        query = query.eq('is_active', true);
      }

      const { data: baseLooks, error } = await query;

      if (error) {
        throw new Error(`Failed to fetch base looks: ${error.message}`);
      }

      return baseLooks || [];

    } catch (error) {
      logger.error('Failed to get user base looks:', error);
      throw error;
    }
  }

  /**
   * Delete base look
   * @param {string} userId - User ID
   * @param {string} baseLookId - Base look ID
   */
  async deleteBaseLook(userId, baseLookId) {
    try {
      // Check ownership
      const { data: baseLook, error: fetchError } = await this.supabase
        .from('base_looks')
        .select('id, original_image_url, processed_image_url, thumbnail_url, mask_url')
        .eq('id', baseLookId)
        .eq('user_id', userId)
        .single();

      if (fetchError || !baseLook) {
        throw new Error('Base look not found or access denied');
      }

      // Delete images from storage
      const imagePaths = [
        baseLook.original_image_url,
        baseLook.processed_image_url,
        baseLook.thumbnail_url,
        baseLook.mask_url
      ].filter(Boolean).map(url => url.split('/').slice(-2).join('/')); // Extract path from URL

      for (const path of imagePaths) {
        await this.supabase.storage
          .from('base-looks')
          .remove([path]);
      }

      // Mark as inactive instead of deleting (for data integrity)
      const { error: updateError } = await this.supabase
        .from('base_looks')
        .update({ 
          is_active: false,
          deleted_at: new Date().toISOString()
        })
        .eq('id', baseLookId)
        .eq('user_id', userId);

      if (updateError) {
        throw new Error(`Failed to delete base look: ${updateError.message}`);
      }

      logger.info('Base look deleted successfully', { userId, baseLookId });

    } catch (error) {
      logger.error('Base look deletion failed:', error);
      throw error;
    }
  }
}

module.exports = new TryOnService();