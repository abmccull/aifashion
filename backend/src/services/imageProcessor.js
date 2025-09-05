const sharp = require('sharp');
const jimp = require('jimp');
const axios = require('axios');
const FormData = require('form-data');
const config = require('../config/environment');
const logger = require('../utils/logger');

class ImageProcessor {
  constructor() {
    this.maxWidth = 1024;
    this.maxHeight = 1024;
    this.thumbnailSize = 256;
    this.quality = 90;
    this.backgroundRemovalAPI = config.BACKGROUND_REMOVAL_API_URL;
  }

  /**
   * Process base look image for virtual try-on
   * @param {Buffer} imageBuffer - Raw image buffer
   * @param {Object} options - Processing options
   * @returns {Object} Processed base look data
   */
  async processBaseLookImage(imageBuffer, options = {}) {
    const {
      optimize = true,
      generateThumbnail = true,
      extractPose = true,
      qualityCheck = true
    } = options;

    try {
      // Get original image metadata
      const metadata = await sharp(imageBuffer).metadata();
      
      const result = {
        width: metadata.width,
        height: metadata.height,
        originalFormat: metadata.format,
        hasAlpha: metadata.hasAlpha
      };

      // Quality check for base look images
      if (qualityCheck) {
        const qualityScore = await this.assessImageQuality(imageBuffer);
        result.qualityScore = qualityScore;
        
        if (qualityScore < 30) {
          throw new Error('Image quality too low for virtual try-on. Please upload a clearer, well-lit image.');
        }
      }

      // Optimize for AI processing
      if (optimize) {
        result.optimizedBuffer = await this.optimizeForAI(imageBuffer, {
          maxWidth: 1024,
          maxHeight: 1024,
          quality: 95,
          preserveAspectRatio: true
        });
      }

      // Generate multiple thumbnail sizes for different use cases
      if (generateThumbnail) {
        result.thumbnailBuffer = await this.generateThumbnail(imageBuffer, { size: 256 });
        result.smallThumbnailBuffer = await this.generateThumbnail(imageBuffer, { size: 128 });
      }

      // Extract pose information (placeholder - actual pose detection handled by Gemini)
      if (extractPose) {
        result.poseHints = await this.extractPoseHints(imageBuffer);
      }

      logger.info('Base look image processed successfully', {
        originalSize: imageBuffer.length,
        optimizedSize: result.optimizedBuffer?.length,
        qualityScore: result.qualityScore,
        dimensions: `${result.width}x${result.height}`
      });

      return result;

    } catch (error) {
      logger.error('Base look image processing failed:', error);
      throw new Error(`Base look processing failed: ${error.message}`);
    }
  }

  /**
   * Process image for wardrobe items
   * @param {Buffer} imageBuffer - Raw image buffer
   * @param {Object} options - Processing options
   * @returns {Object} Processed image data
   */
  async processWardrobeItem(imageBuffer, options = {}) {
    const {
      removeBackground = true,
      optimize = true,
      generateThumbnail = true,
      extractColors = true
    } = options;

    try {
      // Get original image metadata
      const metadata = await sharp(imageBuffer).metadata();
      
      const result = {
        width: metadata.width,
        height: metadata.height,
        originalFormat: metadata.format
      };

      // Optimize and resize image
      let optimizedBuffer = imageBuffer;
      if (optimize) {
        optimizedBuffer = await this.optimizeImage(imageBuffer);
        result.optimizedBuffer = optimizedBuffer;
      }

      // Generate thumbnail
      if (generateThumbnail) {
        result.thumbnailBuffer = await this.generateThumbnail(optimizedBuffer || imageBuffer);
      }

      // Remove background for wardrobe items
      if (removeBackground) {
        try {
          result.backgroundRemovedBuffer = await this.removeBackground(optimizedBuffer || imageBuffer);
        } catch (bgError) {
          logger.warn('Background removal failed, continuing without it:', bgError.message);
          result.backgroundRemovalError = bgError.message;
        }
      }

      // Extract dominant colors
      if (extractColors) {
        const colorData = await this.extractColors(optimizedBuffer || imageBuffer);
        result.dominantColor = colorData.dominant;
        result.dominantColors = colorData.colors;
      }

      // Extract image features for ML purposes
      result.features = await this.extractFeatures(optimizedBuffer || imageBuffer);

      logger.info('Image processed successfully', {
        originalSize: imageBuffer.length,
        optimizedSize: result.optimizedBuffer?.length,
        thumbnailSize: result.thumbnailBuffer?.length,
        backgroundRemoved: !!result.backgroundRemovedBuffer,
        dominantColor: result.dominantColor
      });

      return result;

    } catch (error) {
      logger.error('Image processing failed:', error);
      throw new Error(`Image processing failed: ${error.message}`);
    }
  }

  /**
   * Process image for look generation
   * @param {Buffer} imageBuffer - Raw image buffer
   * @param {Object} options - Processing options
   * @returns {Object} Processed image data
   */
  async processLookImage(imageBuffer, options = {}) {
    const {
      optimize = true,
      generateThumbnail = true
    } = options;

    try {
      const metadata = await sharp(imageBuffer).metadata();
      
      const result = {
        width: metadata.width,
        height: metadata.height,
        originalFormat: metadata.format
      };

      // Optimize image for AI processing
      if (optimize) {
        result.optimizedBuffer = await this.optimizeImage(imageBuffer, {
          maxWidth: 512,
          maxHeight: 512,
          quality: 85
        });
      }

      // Generate thumbnail for preview
      if (generateThumbnail) {
        result.thumbnailBuffer = await this.generateThumbnail(imageBuffer, {
          size: 150
        });
      }

      return result;

    } catch (error) {
      logger.error('Look image processing failed:', error);
      throw new Error(`Look image processing failed: ${error.message}`);
    }
  }

  /**
   * Process render result images
   * @param {Buffer} imageBuffer - Rendered image buffer
   * @param {Object} options - Processing options
   * @returns {Object} Processed image data
   */
  async processRenderResult(imageBuffer, options = {}) {
    const {
      generateThumbnail = true,
      generatePreview = true,
      watermark = false
    } = options;

    try {
      const result = {};

      // Generate high-quality result
      result.resultBuffer = await sharp(imageBuffer)
        .resize(this.maxWidth, this.maxHeight, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .webp({ quality: 95 })
        .toBuffer();

      // Generate thumbnail
      if (generateThumbnail) {
        result.thumbnailBuffer = await this.generateThumbnail(imageBuffer, {
          size: 256
        });
      }

      // Generate preview (medium quality for fast loading)
      if (generatePreview) {
        result.previewBuffer = await sharp(imageBuffer)
          .resize(512, 512, {
            fit: 'inside',
            withoutEnlargement: true
          })
          .webp({ quality: 80 })
          .toBuffer();
      }

      // Add watermark for free users
      if (watermark) {
        result.watermarkedBuffer = await this.addWatermark(result.resultBuffer);
      }

      return result;

    } catch (error) {
      logger.error('Render result processing failed:', error);
      throw new Error(`Render result processing failed: ${error.message}`);
    }
  }

  /**
   * Optimize image for web delivery
   * @param {Buffer} imageBuffer - Raw image buffer
   * @param {Object} options - Optimization options
   * @returns {Buffer} Optimized image buffer
   */
  async optimizeImage(imageBuffer, options = {}) {
    const {
      maxWidth = this.maxWidth,
      maxHeight = this.maxHeight,
      quality = this.quality
    } = options;

    try {
      return await sharp(imageBuffer)
        .resize(maxWidth, maxHeight, {
          fit: 'inside',
          withoutEnlargement: true
        })
        .webp({ quality })
        .toBuffer();
    } catch (error) {
      logger.error('Image optimization failed:', error);
      throw error;
    }
  }

  /**
   * Generate thumbnail from image
   * @param {Buffer} imageBuffer - Source image buffer
   * @param {Object} options - Thumbnail options
   * @returns {Buffer} Thumbnail buffer
   */
  async generateThumbnail(imageBuffer, options = {}) {
    const { size = this.thumbnailSize } = options;

    try {
      return await sharp(imageBuffer)
        .resize(size, size, {
          fit: 'cover',
          position: 'center'
        })
        .webp({ quality: 80 })
        .toBuffer();
    } catch (error) {
      logger.error('Thumbnail generation failed:', error);
      throw error;
    }
  }

  /**
   * Remove background from image using AI service
   * @param {Buffer} imageBuffer - Source image buffer
   * @returns {Buffer} Image with background removed
   */
  async removeBackground(imageBuffer) {
    try {
      // Try remove.bg API first if configured
      if (config.REMOVEBG_API_KEY) {
        const formData = new FormData();
        formData.append('image_file', imageBuffer, 'image.jpg');
        formData.append('size', 'auto');

        const response = await axios.post('https://api.remove.bg/v1.0/removebg', formData, {
          headers: {
            'X-Api-Key': config.REMOVEBG_API_KEY,
            ...formData.getHeaders()
          },
          responseType: 'arraybuffer',
          timeout: 30000
        });

        if (response.status === 200) {
          return Buffer.from(response.data);
        }
      }

      // Fallback to local processing (basic edge detection)
      return await this.removeBackgroundLocal(imageBuffer);

    } catch (error) {
      logger.error('Background removal failed:', error);
      // Return original image with alpha channel
      return await sharp(imageBuffer).png().toBuffer();
    }
  }

  /**
   * Local background removal using edge detection
   * @param {Buffer} imageBuffer - Source image buffer
   * @returns {Buffer} Processed image buffer
   */
  async removeBackgroundLocal(imageBuffer) {
    try {
      // Convert to Jimp for more advanced processing
      const image = await jimp.read(imageBuffer);
      
      // Simple background removal - find dominant background color and make it transparent
      const backgroundColor = this.findBackgroundColor(image);
      
      image.scan(0, 0, image.bitmap.width, image.bitmap.height, function (x, y, idx) {
        const red = this.bitmap.data[idx + 0];
        const green = this.bitmap.data[idx + 1];
        const blue = this.bitmap.data[idx + 2];
        
        // Calculate color difference
        const colorDiff = Math.abs(red - backgroundColor.r) + 
                         Math.abs(green - backgroundColor.g) + 
                         Math.abs(blue - backgroundColor.b);
        
        // If pixel is similar to background color, make it transparent
        if (colorDiff < 100) {
          this.bitmap.data[idx + 3] = 0; // Set alpha to 0 (transparent)
        }
      });

      return await image.getBufferAsync(jimp.MIME_PNG);

    } catch (error) {
      logger.error('Local background removal failed:', error);
      throw error;
    }
  }

  /**
   * Find the dominant background color
   * @param {Object} image - Jimp image object
   * @returns {Object} RGB color object
   */
  findBackgroundColor(image) {
    const colorCounts = new Map();
    const sampleSize = 10; // Sample every 10th pixel for performance
    
    // Sample pixels from the edges (likely background)
    for (let x = 0; x < image.bitmap.width; x += sampleSize) {
      for (let y of [0, image.bitmap.height - 1]) {
        const color = jimp.intToRGBA(image.getPixelColor(x, y));
        const key = `${color.r},${color.g},${color.b}`;
        colorCounts.set(key, (colorCounts.get(key) || 0) + 1);
      }
    }
    
    for (let y = 0; y < image.bitmap.height; y += sampleSize) {
      for (let x of [0, image.bitmap.width - 1]) {
        const color = jimp.intToRGBA(image.getPixelColor(x, y));
        const key = `${color.r},${color.g},${color.b}`;
        colorCounts.set(key, (colorCounts.get(key) || 0) + 1);
      }
    }
    
    // Find most common color
    let maxCount = 0;
    let dominantColor = { r: 255, g: 255, b: 255 };
    
    for (let [colorKey, count] of colorCounts) {
      if (count > maxCount) {
        maxCount = count;
        const [r, g, b] = colorKey.split(',').map(Number);
        dominantColor = { r, g, b };
      }
    }
    
    return dominantColor;
  }

  /**
   * Extract dominant colors from image
   * @param {Buffer} imageBuffer - Source image buffer
   * @returns {Object} Color data
   */
  async extractColors(imageBuffer) {
    try {
      const image = await jimp.read(imageBuffer);
      const colorCounts = new Map();
      const sampleSize = 5; // Sample every 5th pixel
      
      image.scan(0, 0, image.bitmap.width, image.bitmap.height, function (x, y, idx) {
        if (x % sampleSize === 0 && y % sampleSize === 0) {
          const red = this.bitmap.data[idx + 0];
          const green = this.bitmap.data[idx + 1];
          const blue = this.bitmap.data[idx + 2];
          
          // Skip very dark and very light colors
          const brightness = (red + green + blue) / 3;
          if (brightness < 30 || brightness > 225) return;
          
          const key = `${Math.floor(red/10)*10},${Math.floor(green/10)*10},${Math.floor(blue/10)*10}`;
          colorCounts.set(key, (colorCounts.get(key) || 0) + 1);
        }
      });

      // Get top 5 colors
      const sortedColors = Array.from(colorCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([colorKey]) => {
          const [r, g, b] = colorKey.split(',').map(Number);
          return this.rgbToHex(r, g, b);
        });

      return {
        dominant: sortedColors[0] || '#808080',
        colors: sortedColors
      };

    } catch (error) {
      logger.error('Color extraction failed:', error);
      return {
        dominant: '#808080',
        colors: ['#808080']
      };
    }
  }

  /**
   * Extract features for ML processing
   * @param {Buffer} imageBuffer - Source image buffer
   * @returns {Object} Feature data
   */
  async extractFeatures(imageBuffer) {
    try {
      const metadata = await sharp(imageBuffer).metadata();
      const stats = await sharp(imageBuffer).stats();
      
      return {
        dimensions: {
          width: metadata.width,
          height: metadata.height,
          aspectRatio: metadata.width / metadata.height
        },
        colorStats: {
          channels: stats.channels,
          mean: stats.channels.map(c => c.mean),
          std: stats.channels.map(c => c.std)
        },
        format: metadata.format,
        hasAlpha: metadata.hasAlpha,
        density: metadata.density || 72
      };

    } catch (error) {
      logger.error('Feature extraction failed:', error);
      return {};
    }
  }

  /**
   * Add watermark to image
   * @param {Buffer} imageBuffer - Source image buffer
   * @returns {Buffer} Watermarked image buffer
   */
  async addWatermark(imageBuffer) {
    try {
      const watermarkText = 'Nano-Banana';
      const image = await jimp.read(imageBuffer);
      
      // Load font (fallback to built-in font if custom not available)
      const font = await jimp.loadFont(jimp.FONT_SANS_16_WHITE);
      
      // Add watermark in bottom right corner
      const textWidth = jimp.measureText(font, watermarkText);
      const textHeight = jimp.measureTextHeight(font, watermarkText);
      
      image.print(
        font,
        image.bitmap.width - textWidth - 20,
        image.bitmap.height - textHeight - 20,
        watermarkText
      );

      return await image.getBufferAsync(jimp.MIME_JPEG);

    } catch (error) {
      logger.error('Watermark addition failed:', error);
      return imageBuffer; // Return original if watermarking fails
    }
  }

  /**
   * Convert RGB to hex color
   * @param {number} r - Red component
   * @param {number} g - Green component
   * @param {number} b - Blue component
   * @returns {string} Hex color string
   */
  rgbToHex(r, g, b) {
    return "#" + [r, g, b].map(x => {
      const hex = x.toString(16);
      return hex.length === 1 ? "0" + hex : hex;
    }).join("");
  }

  /**
   * Resize image for specific use case
   * @param {Buffer} imageBuffer - Source image buffer
   * @param {number} width - Target width
   * @param {number} height - Target height
   * @param {Object} options - Resize options
   * @returns {Buffer} Resized image buffer
   */
  async resizeImage(imageBuffer, width, height, options = {}) {
    const {
      fit = 'cover',
      background = { r: 255, g: 255, b: 255, alpha: 1 }
    } = options;

    try {
      return await sharp(imageBuffer)
        .resize(width, height, { fit, background })
        .webp({ quality: 90 })
        .toBuffer();
    } catch (error) {
      logger.error('Image resize failed:', error);
      throw error;
    }
  }

  /**
   * Optimize image specifically for AI processing
   * @param {Buffer} imageBuffer - Source image buffer
   * @param {Object} options - Optimization options
   * @returns {Buffer} AI-optimized image buffer
   */
  async optimizeForAI(imageBuffer, options = {}) {
    const {
      maxWidth = 1024,
      maxHeight = 1024,
      quality = 95,
      preserveAspectRatio = true,
      format = 'jpeg'
    } = options;

    try {
      let sharpInstance = sharp(imageBuffer);

      // Resize for AI processing
      if (preserveAspectRatio) {
        sharpInstance = sharpInstance.resize(maxWidth, maxHeight, {
          fit: 'inside',
          withoutEnlargement: true
        });
      } else {
        sharpInstance = sharpInstance.resize(maxWidth, maxHeight);
      }

      // Apply AI-specific optimizations
      sharpInstance = sharpInstance
        .normalize() // Normalize colors for consistent AI processing
        .sharpen() // Enhance edges for better feature detection
        .gamma(1.0); // Ensure proper gamma

      // Output format
      if (format === 'webp') {
        return await sharpInstance.webp({ quality }).toBuffer();
      } else {
        return await sharpInstance.jpeg({ quality }).toBuffer();
      }

    } catch (error) {
      logger.error('AI optimization failed:', error);
      throw error;
    }
  }

  /**
   * Assess image quality for virtual try-on suitability
   * @param {Buffer} imageBuffer - Image buffer to assess
   * @returns {number} Quality score (0-100)
   */
  async assessImageQuality(imageBuffer) {
    try {
      const metadata = await sharp(imageBuffer).metadata();
      const stats = await sharp(imageBuffer).stats();
      
      let qualityScore = 0;
      
      // Resolution score (max 30 points)
      const minDimension = Math.min(metadata.width, metadata.height);
      if (minDimension >= 1024) qualityScore += 30;
      else if (minDimension >= 512) qualityScore += 20;
      else if (minDimension >= 256) qualityScore += 10;
      else qualityScore += 5;
      
      // Aspect ratio score (max 10 points) - prefer portrait or square
      const aspectRatio = metadata.width / metadata.height;
      if (aspectRatio >= 0.5 && aspectRatio <= 2.0) {
        qualityScore += 10;
      } else {
        qualityScore += 5;
      }
      
      // Brightness and contrast score (max 30 points)
      const avgBrightness = stats.channels.reduce((sum, channel) => sum + channel.mean, 0) / stats.channels.length;
      const avgStd = stats.channels.reduce((sum, channel) => sum + channel.std, 0) / stats.channels.length;
      
      // Prefer well-lit images (brightness 60-200)
      if (avgBrightness >= 60 && avgBrightness <= 200) {
        qualityScore += 15;
      } else if (avgBrightness >= 40 && avgBrightness <= 220) {
        qualityScore += 10;
      } else {
        qualityScore += 5;
      }
      
      // Prefer good contrast (std > 30)
      if (avgStd > 40) {
        qualityScore += 15;
      } else if (avgStd > 25) {
        qualityScore += 10;
      } else {
        qualityScore += 5;
      }
      
      // Format preference (max 10 points)
      if (['jpeg', 'jpg', 'png'].includes(metadata.format)) {
        qualityScore += 10;
      } else {
        qualityScore += 5;
      }
      
      // Alpha channel check (max 20 points)
      if (metadata.hasAlpha) {
        qualityScore += 20; // Alpha channel can be useful for garments
      } else {
        qualityScore += 15; // Still good for person images
      }
      
      return Math.min(100, Math.max(0, qualityScore));

    } catch (error) {
      logger.error('Image quality assessment failed:', error);
      return 50; // Default score if assessment fails
    }
  }

  /**
   * Extract basic pose hints from image (simple geometric analysis)
   * @param {Buffer} imageBuffer - Image buffer
   * @returns {Object} Pose hints
   */
  async extractPoseHints(imageBuffer) {
    try {
      const metadata = await sharp(imageBuffer).metadata();
      
      // Extract basic image properties that hint at pose
      const image = await jimp.read(imageBuffer);
      
      // Analyze image composition
      const { width, height } = image.bitmap;
      const aspectRatio = width / height;
      
      // Simple center of mass calculation
      let totalR = 0, totalG = 0, totalB = 0;
      let pixelCount = 0;
      let centerX = 0, centerY = 0;
      
      image.scan(0, 0, width, height, function (x, y, idx) {
        const red = this.bitmap.data[idx + 0];
        const green = this.bitmap.data[idx + 1];
        const blue = this.bitmap.data[idx + 2];
        
        // Skip very dark or very bright pixels (likely background)
        const brightness = (red + green + blue) / 3;
        if (brightness > 30 && brightness < 220) {
          totalR += red;
          totalG += green;
          totalB += blue;
          centerX += x * brightness;
          centerY += y * brightness;
          pixelCount += brightness;
        }
      });
      
      if (pixelCount > 0) {
        centerX /= pixelCount;
        centerY /= pixelCount;
      }
      
      // Normalize center coordinates
      const normalizedCenterX = centerX / width;
      const normalizedCenterY = centerY / height;
      
      return {
        aspectRatio,
        centerOfMass: {
          x: normalizedCenterX,
          y: normalizedCenterY
        },
        averageColor: {
          r: Math.round(totalR / pixelCount) || 128,
          g: Math.round(totalG / pixelCount) || 128,
          b: Math.round(totalB / pixelCount) || 128
        },
        composition: {
          isPortrait: aspectRatio < 1.0,
          isSquare: aspectRatio >= 0.9 && aspectRatio <= 1.1,
          isLandscape: aspectRatio > 1.1
        }
      };

    } catch (error) {
      logger.error('Pose hints extraction failed:', error);
      return {
        aspectRatio: 1.0,
        centerOfMass: { x: 0.5, y: 0.5 },
        averageColor: { r: 128, g: 128, b: 128 },
        composition: { isPortrait: false, isSquare: true, isLandscape: false }
      };
    }
  }

  /**
   * Process garment image for virtual try-on
   * @param {Buffer} imageBuffer - Raw garment image buffer
   * @param {Object} options - Processing options
   * @returns {Object} Processed garment data
   */
  async processGarmentImage(imageBuffer, options = {}) {
    const {
      removeBackground = true,
      optimize = true,
      generateThumbnail = true,
      extractColors = true,
      normalizeSize = true
    } = options;

    try {
      // Get original image metadata
      const metadata = await sharp(imageBuffer).metadata();
      
      const result = {
        width: metadata.width,
        height: metadata.height,
        originalFormat: metadata.format,
        hasAlpha: metadata.hasAlpha
      };

      // Remove background for cleaner garment isolation
      let processedBuffer = imageBuffer;
      if (removeBackground) {
        try {
          processedBuffer = await this.removeBackground(imageBuffer);
          result.backgroundRemovedBuffer = processedBuffer;
        } catch (bgError) {
          logger.warn('Background removal failed for garment, continuing with original:', bgError.message);
          processedBuffer = imageBuffer;
        }
      }

      // Normalize garment size and position
      if (normalizeSize) {
        result.normalizedBuffer = await this.normalizeGarmentSize(processedBuffer);
      }

      // Optimize for AI processing
      if (optimize) {
        result.optimizedBuffer = await this.optimizeForAI(processedBuffer, {
          maxWidth: 512,
          maxHeight: 512,
          quality: 90,
          preserveAspectRatio: true
        });
      }

      // Generate thumbnail
      if (generateThumbnail) {
        result.thumbnailBuffer = await this.generateThumbnail(processedBuffer, {
          size: 256
        });
      }

      // Extract dominant colors
      if (extractColors) {
        const colorData = await this.extractColors(processedBuffer);
        result.dominantColor = colorData.dominant;
        result.dominantColors = colorData.colors;
      }

      // Extract garment features
      result.features = await this.extractGarmentFeatures(processedBuffer);

      logger.info('Garment image processed successfully', {
        originalSize: imageBuffer.length,
        processedSize: result.optimizedBuffer?.length,
        backgroundRemoved: !!result.backgroundRemovedBuffer,
        dominantColor: result.dominantColor
      });

      return result;

    } catch (error) {
      logger.error('Garment image processing failed:', error);
      throw new Error(`Garment processing failed: ${error.message}`);
    }
  }

  /**
   * Normalize garment size and center it
   * @param {Buffer} imageBuffer - Garment image buffer
   * @returns {Buffer} Normalized garment buffer
   */
  async normalizeGarmentSize(imageBuffer) {
    try {
      // Create a square canvas and center the garment
      return await sharp(imageBuffer)
        .resize(512, 512, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 0 }
        })
        .webp({ quality: 95 })
        .toBuffer();

    } catch (error) {
      logger.error('Garment normalization failed:', error);
      return imageBuffer;
    }
  }

  /**
   * Extract garment-specific features
   * @param {Buffer} imageBuffer - Garment image buffer
   * @returns {Object} Garment features
   */
  async extractGarmentFeatures(imageBuffer) {
    try {
      const metadata = await sharp(imageBuffer).metadata();
      const stats = await sharp(imageBuffer).stats();
      
      // Analyze image composition for garment detection
      const image = await jimp.read(imageBuffer);
      const { width, height } = image.bitmap;
      
      // Find garment bounding box
      let minX = width, maxX = 0, minY = height, maxY = 0;
      let nonTransparentPixels = 0;
      
      image.scan(0, 0, width, height, function (x, y, idx) {
        const alpha = this.bitmap.data[idx + 3];
        
        // If pixel is not transparent/background
        if (alpha > 50) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          nonTransparentPixels++;
        }
      });
      
      const boundingBox = {
        x: minX / width,
        y: minY / height,
        width: (maxX - minX) / width,
        height: (maxY - minY) / height
      };
      
      const coverage = nonTransparentPixels / (width * height);
      
      return {
        dimensions: {
          width: metadata.width,
          height: metadata.height,
          aspectRatio: metadata.width / metadata.height
        },
        boundingBox,
        coverage,
        colorStats: {
          channels: stats.channels,
          mean: stats.channels.map(c => c.mean),
          std: stats.channels.map(c => c.std)
        },
        format: metadata.format,
        hasAlpha: metadata.hasAlpha,
        qualityHints: {
          sharpness: Math.max(...stats.channels.map(c => c.std)), // Higher std suggests more detail
          brightness: stats.channels.reduce((sum, c) => sum + c.mean, 0) / stats.channels.length
        }
      };

    } catch (error) {
      logger.error('Garment features extraction failed:', error);
      return {
        dimensions: { width: 0, height: 0, aspectRatio: 1 },
        boundingBox: { x: 0, y: 0, width: 1, height: 1 },
        coverage: 0.5,
        colorStats: { channels: [], mean: [], std: [] },
        format: 'unknown',
        hasAlpha: false,
        qualityHints: { sharpness: 0, brightness: 128 }
      };
    }
  }

  /**
   * Composite try-on result with proper blending
   * @param {Buffer} baseImageBuffer - Base person image
   * @param {Buffer} garmentBuffer - Garment image
   * @param {Buffer} maskBuffer - Segmentation mask
   * @param {Object} options - Compositing options
   * @returns {Buffer} Composited result
   */
  async compositeTryOnResult(baseImageBuffer, garmentBuffer, maskBuffer, options = {}) {
    const {
      blendMode = 'over',
      opacity = 1.0,
      adjustLighting = true,
      matchColors = true
    } = options;

    try {
      let processedGarment = garmentBuffer;
      
      // Adjust garment lighting to match base image if requested
      if (adjustLighting) {
        processedGarment = await this.matchLighting(garmentBuffer, baseImageBuffer);
      }
      
      // Color correction if requested
      if (matchColors) {
        processedGarment = await this.adjustColorBalance(processedGarment, baseImageBuffer);
      }
      
      // Apply opacity
      if (opacity < 1.0) {
        processedGarment = await sharp(processedGarment)
          .composite([{
            input: {
              create: {
                width: 1,
                height: 1,
                channels: 4,
                background: { r: 255, g: 255, b: 255, alpha: Math.round(opacity * 255) }
              }
            },
            blend: 'multiply',
            tile: true
          }])
          .toBuffer();
      }
      
      // Composite with mask
      const result = await sharp(baseImageBuffer)
        .composite([{
          input: processedGarment,
          blend: blendMode
        }])
        .webp({ quality: 95 })
        .toBuffer();
      
      return result;

    } catch (error) {
      logger.error('Try-on compositing failed:', error);
      throw error;
    }
  }

  /**
   * Match lighting between garment and base image
   * @param {Buffer} garmentBuffer - Garment image
   * @param {Buffer} baseImageBuffer - Base image for reference
   * @returns {Buffer} Lighting-adjusted garment
   */
  async matchLighting(garmentBuffer, baseImageBuffer) {
    try {
      const baseStats = await sharp(baseImageBuffer).stats();
      const garmentStats = await sharp(garmentBuffer).stats();
      
      // Calculate brightness adjustment
      const baseBrightness = baseStats.channels.reduce((sum, c) => sum + c.mean, 0) / baseStats.channels.length;
      const garmentBrightness = garmentStats.channels.reduce((sum, c) => sum + c.mean, 0) / garmentStats.channels.length;
      
      const brightnessRatio = baseBrightness / Math.max(garmentBrightness, 1);
      
      // Apply lighting adjustment
      return await sharp(garmentBuffer)
        .modulate({
          brightness: Math.min(Math.max(brightnessRatio, 0.5), 2.0) // Clamp to reasonable range
        })
        .toBuffer();

    } catch (error) {
      logger.error('Lighting matching failed:', error);
      return garmentBuffer;
    }
  }

  /**
   * Adjust color balance between images
   * @param {Buffer} sourceBuffer - Source image to adjust
   * @param {Buffer} referenceBuffer - Reference image for color balance
   * @returns {Buffer} Color-adjusted image
   */
  async adjustColorBalance(sourceBuffer, referenceBuffer) {
    try {
      const refStats = await sharp(referenceBuffer).stats();
      const srcStats = await sharp(sourceBuffer).stats();
      
      // Calculate color channel adjustments
      const adjustments = refStats.channels.map((refChannel, i) => {
        const srcChannel = srcStats.channels[i] || { mean: 128 };
        return refChannel.mean / Math.max(srcChannel.mean, 1);
      });
      
      // Apply subtle color adjustments
      return await sharp(sourceBuffer)
        .modulate({
          saturation: Math.min(Math.max(adjustments.reduce((sum, adj) => sum + adj, 0) / adjustments.length, 0.8), 1.2)
        })
        .toBuffer();

    } catch (error) {
      logger.error('Color balance adjustment failed:', error);
      return sourceBuffer;
    }
  }
}

module.exports = new ImageProcessor();