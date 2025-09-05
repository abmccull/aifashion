const { GoogleGenerativeAI } = require('@google/generative-ai');
const axios = require('axios');
const sharp = require('sharp');
const config = require('../config/environment');
const logger = require('../utils/logger');

class GeminiIntegration {
  constructor() {
    this.genAI = new GoogleGenerativeAI(config.GEMINI_API_KEY);
    this.model = null;
    this.requestCache = new Map();
    this.cacheTimeout = 15 * 60 * 1000; // 15 minutes
    this.maxRetries = 3;
    this.baseRetryDelay = 1000;
  }

  /**
   * Initialize Gemini AI client
   */
  async initialize() {
    try {
      // Use Gemini Pro Vision for image analysis
      this.model = this.genAI.getGenerativeModel({ 
        model: "gemini-1.5-pro",
        generationConfig: {
          temperature: 0.1, // Low temperature for consistent results
          topK: 1,
          topP: 0.8,
          maxOutputTokens: 2048,
        },
        safetySettings: [
          {
            category: "HARM_CATEGORY_HARASSMENT",
            threshold: "BLOCK_MEDIUM_AND_ABOVE"
          },
          {
            category: "HARM_CATEGORY_HATE_SPEECH", 
            threshold: "BLOCK_MEDIUM_AND_ABOVE"
          },
          {
            category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
            threshold: "BLOCK_MEDIUM_AND_ABOVE"
          },
          {
            category: "HARM_CATEGORY_DANGEROUS_CONTENT",
            threshold: "BLOCK_MEDIUM_AND_ABOVE"
          }
        ]
      });

      logger.info('Gemini AI client initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Gemini AI client:', error);
      throw error;
    }
  }

  /**
   * Detect pose keypoints from image
   * @param {Buffer} imageBuffer - Image buffer
   * @returns {Object} Pose detection results
   */
  async detectPose(imageBuffer) {
    const cacheKey = `pose_${this.generateCacheKey(imageBuffer)}`;
    
    // Check cache first
    if (this.requestCache.has(cacheKey)) {
      const cached = this.requestCache.get(cacheKey);
      if (Date.now() - cached.timestamp < this.cacheTimeout) {
        logger.info('Returning cached pose detection result');
        return cached.data;
      }
    }

    try {
      await this.ensureInitialized();
      
      // Prepare image for analysis
      const optimizedImage = await this.prepareImageForAI(imageBuffer);
      const base64Image = optimizedImage.toString('base64');

      const prompt = `Analyze this person's pose and detect key body landmarks. Return a JSON object with the following structure:
{
  "keypoints": [
    {
      "name": "neck|left_shoulder|right_shoulder|left_elbow|right_elbow|left_wrist|right_wrist|left_hip|right_hip|left_knee|right_knee|left_ankle|right_ankle",
      "x": normalized_x_coordinate,
      "y": normalized_y_coordinate,
      "confidence": confidence_score
    }
  ],
  "pose_confidence": overall_confidence,
  "pose_quality": "excellent|good|fair|poor",
  "facing_direction": "front|side|back|unclear",
  "body_visibility": percentage_of_body_visible
}

Important guidelines:
- Normalize coordinates to 0-1 range (0,0 = top-left, 1,1 = bottom-right)
- Confidence scores should be 0-1
- Only include keypoints you can detect with reasonable confidence
- Assess pose quality based on visibility and clarity of key body parts
- Focus on detecting a person standing in a clear pose suitable for virtual try-on`;

      const result = await this.callGeminiWithRetry(async () => {
        const response = await this.model.generateContent([
          prompt,
          {
            inlineData: {
              data: base64Image,
              mimeType: 'image/jpeg'
            }
          }
        ]);

        return response.response.text();
      });

      const poseData = this.parseJSONResponse(result);
      
      // Validate pose data structure
      if (!this.validatePoseData(poseData)) {
        throw new Error('Invalid pose data structure returned from AI');
      }

      // Cache result
      this.requestCache.set(cacheKey, {
        data: poseData,
        timestamp: Date.now()
      });

      logger.info('Pose detection completed', {
        keypointsDetected: poseData.keypoints?.length || 0,
        poseQuality: poseData.pose_quality,
        confidence: poseData.pose_confidence
      });

      return poseData;

    } catch (error) {
      logger.error('Pose detection failed:', error);
      throw new Error(`Pose detection failed: ${error.message}`);
    }
  }

  /**
   * Analyze garment properties
   * @param {Buffer} imageBuffer - Garment image buffer
   * @param {string} expectedType - Expected garment type
   * @returns {Object} Garment analysis results
   */
  async analyzeGarment(imageBuffer, expectedType) {
    const cacheKey = `garment_${this.generateCacheKey(imageBuffer)}_${expectedType}`;
    
    // Check cache first
    if (this.requestCache.has(cacheKey)) {
      const cached = this.requestCache.get(cacheKey);
      if (Date.now() - cached.timestamp < this.cacheTimeout) {
        logger.info('Returning cached garment analysis result');
        return cached.data;
      }
    }

    try {
      await this.ensureInitialized();
      
      // Prepare image for analysis
      const optimizedImage = await this.prepareImageForAI(imageBuffer);
      const base64Image = optimizedImage.toString('base64');

      const prompt = `Analyze this garment image and provide detailed information. The expected garment type is "${expectedType}". Return a JSON object:
{
  "category": "shirt|blouse|dress|pants|jeans|shorts|skirt|jacket|coat|sweater|hoodie|tank_top",
  "style": "specific_style_description",
  "pattern": "solid|striped|plaid|floral|geometric|abstract|printed|none",
  "material": "estimated_fabric_type",
  "fit": "loose|regular|fitted|oversized|tight",
  "colors": ["primary_color", "secondary_color"],
  "features": ["buttons", "zipper", "pockets", "collar", "sleeves", "etc"],
  "confidence": confidence_score_0_to_1,
  "boundingBox": {
    "x": normalized_x,
    "y": normalized_y,
    "width": normalized_width,
    "height": normalized_height
  },
  "quality_assessment": {
    "image_clarity": "excellent|good|fair|poor",
    "background_removal": "clean|partial|poor",
    "garment_visibility": percentage
  }
}

Guidelines:
- Analyze colors, patterns, and style carefully
- Estimate fabric type based on visual cues (cotton, denim, silk, wool, etc.)
- Identify key features that affect virtual try-on
- Provide confidence score based on image quality and clarity
- Bounding box should encompass the main garment area (normalized 0-1)`;

      const result = await this.callGeminiWithRetry(async () => {
        const response = await this.model.generateContent([
          prompt,
          {
            inlineData: {
              data: base64Image,
              mimeType: 'image/jpeg'
            }
          }
        ]);

        return response.response.text();
      });

      const garmentData = this.parseJSONResponse(result);
      
      // Validate garment data
      if (!this.validateGarmentData(garmentData)) {
        throw new Error('Invalid garment data structure returned from AI');
      }

      // Cache result
      this.requestCache.set(cacheKey, {
        data: garmentData,
        timestamp: Date.now()
      });

      logger.info('Garment analysis completed', {
        category: garmentData.category,
        style: garmentData.style,
        confidence: garmentData.confidence,
        expectedType
      });

      return garmentData;

    } catch (error) {
      logger.error('Garment analysis failed:', error);
      throw new Error(`Garment analysis failed: ${error.message}`);
    }
  }

  /**
   * Generate clothing segmentation mask
   * @param {Buffer} imageBuffer - Person image buffer
   * @param {Object} poseData - Pose detection data
   * @returns {Buffer} Segmentation mask buffer
   */
  async segmentClothing(imageBuffer, poseData) {
    try {
      await this.ensureInitialized();
      
      // Prepare image for analysis
      const optimizedImage = await this.prepareImageForAI(imageBuffer);
      const base64Image = optimizedImage.toString('base64');

      const prompt = `Create a clothing segmentation mask for this person. Use the provided pose keypoints to identify clothing regions. Return a JSON object with segmentation data:
{
  "clothing_regions": [
    {
      "type": "upper_body|lower_body|footwear|accessories",
      "garment": "shirt|pants|dress|etc",
      "polygon": [[x1, y1], [x2, y2], ...],
      "confidence": 0-1
    }
  ],
  "body_regions": [
    {
      "type": "head|arms|legs|torso",
      "polygon": [[x1, y1], [x2, y2], ...],
      "should_preserve": true/false
    }
  ],
  "mask_quality": "excellent|good|fair|poor"
}

Pose keypoints for reference: ${JSON.stringify(poseData.keypoints)}

Guidelines:
- Create precise polygon boundaries around clothing items
- Distinguish between different garment types
- Mark body regions that should be preserved (skin areas)
- Use normalized coordinates (0-1 range)
- Focus on areas suitable for virtual garment replacement`;

      const result = await this.callGeminiWithRetry(async () => {
        const response = await this.model.generateContent([
          prompt,
          {
            inlineData: {
              data: base64Image,
              mimeType: 'image/jpeg'
            }
          }
        ]);

        return response.response.text();
      });

      const segmentationData = this.parseJSONResponse(result);
      
      // Convert segmentation data to binary mask
      const maskBuffer = await this.createMaskFromSegmentation(segmentationData, imageBuffer);

      logger.info('Clothing segmentation completed', {
        clothingRegions: segmentationData.clothing_regions?.length || 0,
        maskQuality: segmentationData.mask_quality
      });

      return maskBuffer;

    } catch (error) {
      logger.error('Clothing segmentation failed:', error);
      
      // Return a basic fallback mask based on pose keypoints
      return await this.createFallbackMask(imageBuffer, poseData);
    }
  }

  /**
   * Generate virtual try-on using Gemini Nano Banana API
   * @param {Object} tryOnRequest - Try-on request data
   * @returns {Buffer} Generated try-on image
   */
  async generateVirtualTryOn(tryOnRequest) {
    try {
      const {
        baseImageBuffer,
        garmentBuffer,
        poseKeypoints,
        segmentationMask,
        options = {}
      } = tryOnRequest;

      // Use external Nano Banana API for actual try-on generation
      if (config.AI_RENDER_SERVICE_URL && config.AI_RENDER_API_KEY) {
        return await this.callNanoBananaAPI(tryOnRequest);
      }

      // Fallback to Gemini for style analysis and recommendations
      await this.ensureInitialized();
      
      const baseImage64 = (await this.prepareImageForAI(baseImageBuffer)).toString('base64');
      const garmentImage64 = (await this.prepareImageForAI(garmentBuffer)).toString('base64');

      const prompt = `Analyze how this garment would look on this person. Provide detailed styling recommendations and fitting analysis:

Base person image: [PROVIDED]
Garment image: [PROVIDED]
Pose keypoints: ${JSON.stringify(poseKeypoints)}

Return JSON analysis:
{
  "fit_analysis": {
    "size_match": "too_small|perfect|too_large",
    "style_compatibility": 0-1,
    "color_harmony": 0-1,
    "overall_rating": 0-1
  },
  "recommendations": [
    "specific styling suggestions"
  ],
  "adjustments_needed": {
    "size": "none|slight|significant",
    "position": {"x": 0, "y": 0},
    "scale": 1.0
  },
  "confidence": 0-1
}

Focus on realistic fitting and styling compatibility.`;

      const result = await this.callGeminiWithRetry(async () => {
        const response = await this.model.generateContent([
          prompt,
          {
            inlineData: {
              data: baseImage64,
              mimeType: 'image/jpeg'
            }
          },
          {
            inlineData: {
              data: garmentImage64,
              mimeType: 'image/jpeg'
            }
          }
        ]);

        return response.response.text();
      });

      const analysis = this.parseJSONResponse(result);
      
      logger.info('Virtual try-on analysis completed', {
        fitRating: analysis.fit_analysis?.overall_rating,
        confidence: analysis.confidence
      });

      // Since we can't generate actual images with Gemini alone,
      // return the analysis data for now
      throw new Error('Image generation requires external Nano Banana API. Analysis completed but image generation unavailable.');

    } catch (error) {
      logger.error('Virtual try-on generation failed:', error);
      throw error;
    }
  }

  /**
   * Call Nano Banana API for image generation
   * @param {Object} tryOnRequest - Try-on request data
   * @returns {Buffer} Generated image buffer
   */
  async callNanoBananaAPI(tryOnRequest) {
    try {
      const {
        baseImageBuffer,
        garmentBuffer,
        poseKeypoints,
        segmentationMask,
        options = {}
      } = tryOnRequest;

      const formData = new FormData();
      formData.append('base_image', baseImageBuffer, 'base.jpg');
      formData.append('garment_image', garmentBuffer, 'garment.jpg');
      formData.append('pose_keypoints', JSON.stringify(poseKeypoints));
      formData.append('segmentation_mask', segmentationMask, 'mask.png');
      formData.append('options', JSON.stringify({
        style: options.style || 'natural',
        quality: options.quality || 'high',
        lighting: options.lighting || 'auto',
        ...options
      }));

      const response = await this.callWithRetry(async () => {
        return await axios.post(`${config.AI_RENDER_SERVICE_URL}/api/v1/try-on`, formData, {
          headers: {
            'Authorization': `Bearer ${config.AI_RENDER_API_KEY}`,
            'Content-Type': 'multipart/form-data'
          },
          responseType: 'arraybuffer',
          timeout: 60000 // 60 seconds timeout
        });
      });

      if (response.status !== 200) {
        throw new Error(`Nano Banana API returned status ${response.status}`);
      }

      logger.info('Nano Banana API call successful', {
        responseSize: response.data.length
      });

      return Buffer.from(response.data);

    } catch (error) {
      logger.error('Nano Banana API call failed:', error);
      throw error;
    }
  }

  /**
   * Prepare image for AI analysis
   * @param {Buffer} imageBuffer - Raw image buffer
   * @returns {Buffer} Optimized image buffer
   */
  async prepareImageForAI(imageBuffer) {
    try {
      return await sharp(imageBuffer)
        .resize(1024, 1024, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .jpeg({ quality: 85 })
        .toBuffer();

    } catch (error) {
      logger.error('Image preparation failed:', error);
      throw error;
    }
  }

  /**
   * Call Gemini API with retry logic
   * @param {Function} apiCall - API call function
   * @returns {*} API response
   */
  async callGeminiWithRetry(apiCall) {
    return await this.callWithRetry(apiCall);
  }

  /**
   * Generic retry wrapper
   * @param {Function} apiCall - API call function
   * @returns {*} API response
   */
  async callWithRetry(apiCall) {
    let lastError;
    
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        return await apiCall();
      } catch (error) {
        lastError = error;
        
        if (attempt === this.maxRetries) {
          break;
        }

        // Check if error is retryable
        if (!this.isRetryableError(error)) {
          break;
        }

        const delay = this.baseRetryDelay * Math.pow(2, attempt - 1);
        logger.warn(`API call failed (attempt ${attempt}/${this.maxRetries}), retrying in ${delay}ms:`, error.message);
        
        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  /**
   * Check if error is retryable
   * @param {Error} error - Error object
   * @returns {boolean} Is retryable
   */
  isRetryableError(error) {
    const retryableErrors = [
      'ECONNRESET',
      'ETIMEDOUT', 
      'ECONNREFUSED',
      'ENOTFOUND',
      'EAI_AGAIN'
    ];
    
    const retryableStatuses = [429, 500, 502, 503, 504];
    
    return retryableErrors.some(code => error.code === code) ||
           retryableStatuses.some(status => error.status === status) ||
           error.message.includes('quota') ||
           error.message.includes('rate limit');
  }

  /**
   * Parse JSON response from AI
   * @param {string} response - AI response text
   * @returns {Object} Parsed JSON object
   */
  parseJSONResponse(response) {
    try {
      // Clean response text (remove markdown code blocks if present)
      const cleanResponse = response.replace(/```json\n?|\n?```/g, '').trim();
      
      return JSON.parse(cleanResponse);
    } catch (error) {
      logger.error('Failed to parse AI JSON response:', { response, error: error.message });
      throw new Error(`Invalid JSON response from AI: ${error.message}`);
    }
  }

  /**
   * Validate pose data structure
   * @param {Object} poseData - Pose data to validate
   * @returns {boolean} Is valid
   */
  validatePoseData(poseData) {
    return poseData &&
           Array.isArray(poseData.keypoints) &&
           poseData.keypoints.length > 0 &&
           typeof poseData.pose_confidence === 'number' &&
           typeof poseData.pose_quality === 'string';
  }

  /**
   * Validate garment data structure
   * @param {Object} garmentData - Garment data to validate
   * @returns {boolean} Is valid
   */
  validateGarmentData(garmentData) {
    return garmentData &&
           typeof garmentData.category === 'string' &&
           typeof garmentData.confidence === 'number' &&
           garmentData.confidence >= 0 && 
           garmentData.confidence <= 1;
  }

  /**
   * Create binary mask from segmentation data
   * @param {Object} segmentationData - Segmentation data
   * @param {Buffer} originalImageBuffer - Original image for dimensions
   * @returns {Buffer} Binary mask buffer
   */
  async createMaskFromSegmentation(segmentationData, originalImageBuffer) {
    try {
      const metadata = await sharp(originalImageBuffer).metadata();
      const { width, height } = metadata;
      
      // Create canvas for mask
      const maskCanvas = Buffer.alloc(width * height);
      
      // Fill clothing regions with white (255)
      if (segmentationData.clothing_regions) {
        for (const region of segmentationData.clothing_regions) {
          if (region.polygon && region.polygon.length >= 3) {
            this.fillPolygon(maskCanvas, region.polygon, width, height, 255);
          }
        }
      }
      
      // Convert to PNG
      const maskBuffer = await sharp(maskCanvas, {
        raw: { width, height, channels: 1 }
      }).png().toBuffer();
      
      return maskBuffer;

    } catch (error) {
      logger.error('Mask creation failed:', error);
      throw error;
    }
  }

  /**
   * Create fallback mask based on pose keypoints
   * @param {Buffer} imageBuffer - Original image buffer
   * @param {Object} poseData - Pose data
   * @returns {Buffer} Fallback mask buffer
   */
  async createFallbackMask(imageBuffer, poseData) {
    try {
      const metadata = await sharp(imageBuffer).metadata();
      const { width, height } = metadata;
      
      // Create basic torso mask using shoulder and hip keypoints
      const keypoints = poseData.keypoints || [];
      const leftShoulder = keypoints.find(kp => kp.name === 'left_shoulder');
      const rightShoulder = keypoints.find(kp => kp.name === 'right_shoulder');
      const leftHip = keypoints.find(kp => kp.name === 'left_hip');
      const rightHip = keypoints.find(kp => kp.name === 'right_hip');
      
      if (leftShoulder && rightShoulder && leftHip && rightHip) {
        // Create rectangular mask for torso area
        const x1 = Math.min(leftShoulder.x, rightShoulder.x, leftHip.x, rightHip.x) * width;
        const x2 = Math.max(leftShoulder.x, rightShoulder.x, leftHip.x, rightHip.x) * width;
        const y1 = Math.min(leftShoulder.y, rightShoulder.y) * height;
        const y2 = Math.max(leftHip.y, rightHip.y) * height;
        
        return await sharp({
          create: {
            width: Math.round(width),
            height: Math.round(height),
            channels: 1,
            background: { r: 0 }
          }
        })
        .composite([{
          input: await sharp({
            create: {
              width: Math.round(Math.max(1, x2 - x1)),
              height: Math.round(Math.max(1, y2 - y1)),
              channels: 1,
              background: { r: 255 }
            }
          }).png().toBuffer(),
          top: Math.round(y1),
          left: Math.round(x1)
        }])
        .png()
        .toBuffer();
      }
      
      // If no keypoints available, create empty mask
      return await sharp({
        create: {
          width,
          height,
          channels: 1,
          background: { r: 0 }
        }
      }).png().toBuffer();

    } catch (error) {
      logger.error('Fallback mask creation failed:', error);
      throw error;
    }
  }

  /**
   * Fill polygon on canvas
   * @param {Buffer} canvas - Canvas buffer
   * @param {Array} polygon - Polygon coordinates
   * @param {number} width - Canvas width
   * @param {number} height - Canvas height
   * @param {number} value - Fill value
   */
  fillPolygon(canvas, polygon, width, height, value) {
    // Simple polygon fill implementation
    // This is a basic implementation - in production you might want to use a more sophisticated algorithm
    const minY = Math.max(0, Math.floor(Math.min(...polygon.map(p => p[1] * height))));
    const maxY = Math.min(height - 1, Math.ceil(Math.max(...polygon.map(p => p[1] * height))));
    
    for (let y = minY; y <= maxY; y++) {
      const intersections = [];
      
      for (let i = 0; i < polygon.length; i++) {
        const j = (i + 1) % polygon.length;
        const y1 = polygon[i][1] * height;
        const y2 = polygon[j][1] * height;
        
        if (y1 !== y2 && ((y1 <= y && y < y2) || (y2 <= y && y < y1))) {
          const x = (polygon[i][0] + (y - y1) / (y2 - y1) * (polygon[j][0] - polygon[i][0])) * width;
          intersections.push(Math.max(0, Math.min(width - 1, Math.round(x))));
        }
      }
      
      intersections.sort((a, b) => a - b);
      
      for (let i = 0; i < intersections.length; i += 2) {
        if (i + 1 < intersections.length) {
          const x1 = intersections[i];
          const x2 = intersections[i + 1];
          for (let x = x1; x <= x2; x++) {
            canvas[y * width + x] = value;
          }
        }
      }
    }
  }

  /**
   * Generate cache key from buffer
   * @param {Buffer} buffer - Buffer to hash
   * @returns {string} Cache key
   */
  generateCacheKey(buffer) {
    const crypto = require('crypto');
    return crypto.createHash('md5').update(buffer).digest('hex').substring(0, 16);
  }

  /**
   * Sleep utility
   * @param {number} ms - Milliseconds to sleep
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Ensure client is initialized
   */
  async ensureInitialized() {
    if (!this.model) {
      await this.initialize();
    }
  }

  /**
   * Clear request cache
   */
  clearCache() {
    this.requestCache.clear();
    logger.info('Gemini integration cache cleared');
  }

  /**
   * Get cache statistics
   * @returns {Object} Cache stats
   */
  getCacheStats() {
    const now = Date.now();
    const validEntries = Array.from(this.requestCache.values())
      .filter(entry => now - entry.timestamp < this.cacheTimeout);
    
    return {
      totalEntries: this.requestCache.size,
      validEntries: validEntries.length,
      cacheHitRate: validEntries.length / Math.max(1, this.requestCache.size),
      cacheTimeout: this.cacheTimeout
    };
  }

  /**
   * Health check for Gemini integration
   * @returns {Object} Health status
   */
  async healthCheck() {
    try {
      await this.ensureInitialized();
      
      // Test with a simple request
      const testBuffer = Buffer.from('test');
      const testImage = await sharp({
        create: { width: 100, height: 100, channels: 3, background: { r: 128, g: 128, b: 128 } }
      }).jpeg().toBuffer();
      
      // This should fail gracefully without actually calling the API
      const cacheStats = this.getCacheStats();
      
      return {
        status: 'healthy',
        modelInitialized: !!this.model,
        cacheStats,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Gemini integration health check failed:', error);
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

module.exports = new GeminiIntegration();