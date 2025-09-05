/**
 * Unit tests for ImageProcessor service
 * Tests image processing, optimization, color extraction, and background removal
 */

// No need to import jest - it's globally available
const imageProcessor = require('../../../services/imageProcessor');
const sharp = require('sharp');
const jimp = require('jimp');
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs').promises;
const path = require('path');

// Mock dependencies
jest.mock('sharp');
jest.mock('jimp');
jest.mock('axios');

// Manual mock for form-data
const mockFormData = {
  append: jest.fn(),
  getHeaders: jest.fn(() => ({ 'content-type': 'multipart/form-data' })),
  pipe: jest.fn(),
  getBoundary: jest.fn(() => '----formdata-test-boundary'),
  getLength: jest.fn((callback) => callback(null, 1024))
};
jest.mock('form-data', () => {
  return jest.fn(() => mockFormData);
});
jest.mock('../../../config/environment', () => ({
  REMOVEBG_API_KEY: 'test-api-key',
  BACKGROUND_REMOVAL_API_URL: 'https://api.remove.bg/v1.0/removebg'
}));
jest.mock('../../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn()
}));

describe('ImageProcessor Service', () => {
  let mockImageBuffer;

  beforeEach(() => {
    // Create a mock image buffer
    mockImageBuffer = Buffer.from('fake-image-data');
    
    // Mock sharp
    const mockSharpInstance = {
      metadata: jest.fn().mockResolvedValue({
        width: 1024,
        height: 768,
        format: 'jpeg'
      }),
      resize: jest.fn().mockReturnThis(),
      webp: jest.fn().mockReturnThis(),
      png: jest.fn().mockReturnThis(),
      toBuffer: jest.fn().mockResolvedValue(mockImageBuffer),
      stats: jest.fn().mockResolvedValue({
        channels: [
          { mean: 128, std: 64 },
          { mean: 128, std: 64 },
          { mean: 128, std: 64 }
        ]
      })
    };
    
    sharp.mockReturnValue(mockSharpInstance);
    
    // Mock jimp
    const mockJimpInstance = {
      bitmap: {
        width: 1024,
        height: 768,
        data: new Uint8Array(1024 * 768 * 4)
      },
      scan: jest.fn(),
      getPixelColor: jest.fn().mockReturnValue(0xFF0000FF),
      getBufferAsync: jest.fn().mockResolvedValue(mockImageBuffer)
    };
    
    jimp.read.mockResolvedValue(mockJimpInstance);
    jimp.intToRGBA.mockReturnValue({ r: 255, g: 0, b: 0, a: 255 });
    jimp.measureText = jest.fn().mockReturnValue(100);
    jimp.measureTextHeight = jest.fn().mockReturnValue(20);
    jimp.loadFont = jest.fn().mockResolvedValue('mock-font');
    jimp.FONT_SANS_16_WHITE = 'mock-font-constant';
    jimp.MIME_PNG = 'image/png';
    jimp.MIME_JPEG = 'image/jpeg';
    
    mockJimpInstance.print = jest.fn().mockReturnThis();
    
    // Mock axios for background removal API
    axios.post.mockResolvedValue({
      status: 200,
      data: mockImageBuffer
    });
    
    // Mock FormData
    const mockFormData = {
      append: jest.fn(),
      getHeaders: jest.fn().mockReturnValue({ 'content-type': 'multipart/form-data' })
    };
    FormData.mockImplementation(() => mockFormData);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('optimizeImage', () => {
    it('should optimize image with default settings', async () => {
      const result = await imageProcessor.optimizeImage(mockImageBuffer);
      
      expect(sharp).toHaveBeenCalledWith(mockImageBuffer);
      expect(result).toEqual(mockImageBuffer);
    });

    it('should optimize image with custom settings', async () => {
      const options = {
        maxWidth: 512,
        maxHeight: 512,
        quality: 80
      };
      
      await imageProcessor.optimizeImage(mockImageBuffer, options);
      
      const mockInstance = sharp(mockImageBuffer);
      expect(mockInstance.resize).toHaveBeenCalledWith(512, 512, {
        fit: 'inside',
        withoutEnlargement: true
      });
      expect(mockInstance.webp).toHaveBeenCalledWith({ quality: 80 });
    });

    it('should handle optimization errors', async () => {
      sharp().toBuffer.mockRejectedValue(new Error('Optimization failed'));
      
      await expect(imageProcessor.optimizeImage(mockImageBuffer))
        .rejects.toThrow('Optimization failed');
    });
  });

  describe('generateThumbnail', () => {
    it('should generate thumbnail with default size', async () => {
      const result = await imageProcessor.generateThumbnail(mockImageBuffer);
      
      const mockInstance = sharp(mockImageBuffer);
      expect(mockInstance.resize).toHaveBeenCalledWith(256, 256, {
        fit: 'cover',
        position: 'center'
      });
      expect(result).toEqual(mockImageBuffer);
    });

    it('should generate thumbnail with custom size', async () => {
      await imageProcessor.generateThumbnail(mockImageBuffer, { size: 128 });
      
      const mockInstance = sharp(mockImageBuffer);
      expect(mockInstance.resize).toHaveBeenCalledWith(128, 128, {
        fit: 'cover',
        position: 'center'
      });
    });
  });

  describe('extractColors', () => {
    it('should extract dominant colors from image', async () => {
      const mockJimpInstance = jimp.read.mockResolvedValue({
        bitmap: {
          width: 100,
          height: 100,
          data: new Uint8Array(100 * 100 * 4)
        },
        scan: jest.fn((x, y, w, h, callback) => {
          // Simulate scanning with some color data
          callback.call({
            bitmap: {
              data: [255, 0, 0, 255] // Red pixel
            }
          }, 0, 0, 0);
        })
      });

      const result = await imageProcessor.extractColors(mockImageBuffer);
      
      expect(result).toHaveProperty('dominant');
      expect(result).toHaveProperty('colors');
      expect(Array.isArray(result.colors)).toBe(true);
    });

    it('should handle color extraction errors gracefully', async () => {
      jimp.read.mockRejectedValue(new Error('Failed to read image'));
      
      const result = await imageProcessor.extractColors(mockImageBuffer);
      
      expect(result).toEqual({
        dominant: '#808080',
        colors: ['#808080']
      });
    });
  });

  describe('processWardrobeItem', () => {
    it('should process wardrobe item with all options', async () => {
      const options = {
        removeBackground: true,
        optimize: true,
        generateThumbnail: true,
        extractColors: true
      };
      
      const result = await imageProcessor.processWardrobeItem(mockImageBuffer, options);
      
      expect(result).toHaveProperty('width');
      expect(result).toHaveProperty('height');
      expect(result).toHaveProperty('optimizedBuffer');
      expect(result).toHaveProperty('thumbnailBuffer');
      expect(result).toHaveProperty('dominantColor');
      expect(result).toHaveProperty('features');
    });

    it('should handle background removal failure gracefully', async () => {
      // Mock background removal to fail
      imageProcessor.removeBackground = jest.fn().mockRejectedValue(new Error('BG removal failed'));
      
      const result = await imageProcessor.processWardrobeItem(mockImageBuffer, {
        removeBackground: true
      });
      
      expect(result).toHaveProperty('backgroundRemovalError');
    });
  });

  describe('processLookImage', () => {
    it('should process look image for AI processing', async () => {
      const result = await imageProcessor.processLookImage(mockImageBuffer);
      
      expect(result).toHaveProperty('width');
      expect(result).toHaveProperty('height');
      expect(result).toHaveProperty('optimizedBuffer');
      expect(result).toHaveProperty('thumbnailBuffer');
    });
  });

  describe('processRenderResult', () => {
    it('should process render result with all outputs', async () => {
      const options = {
        generateThumbnail: true,
        generatePreview: true,
        watermark: false
      };
      
      const result = await imageProcessor.processRenderResult(mockImageBuffer, options);
      
      expect(result).toHaveProperty('resultBuffer');
      expect(result).toHaveProperty('thumbnailBuffer');
      expect(result).toHaveProperty('previewBuffer');
    });

    it('should add watermark for free users', async () => {
      const result = await imageProcessor.processRenderResult(mockImageBuffer, {
        watermark: true
      });
      
      expect(result).toHaveProperty('watermarkedBuffer');
    });
  });

  describe('rgbToHex', () => {
    it('should convert RGB to hex color', () => {
      const hex = imageProcessor.rgbToHex(255, 0, 0);
      expect(hex).toBe('#ff0000');
    });

    it('should handle single digit hex values', () => {
      const hex = imageProcessor.rgbToHex(1, 2, 3);
      expect(hex).toBe('#010203');
    });
  });

  describe('resizeImage', () => {
    it('should resize image to specified dimensions', async () => {
      await imageProcessor.resizeImage(mockImageBuffer, 500, 400);
      
      const mockInstance = sharp(mockImageBuffer);
      expect(mockInstance.resize).toHaveBeenCalledWith(500, 400, {
        fit: 'cover',
        background: { r: 255, g: 255, b: 255, alpha: 1 }
      });
    });

    it('should use custom resize options', async () => {
      const options = {
        fit: 'inside',
        background: { r: 0, g: 0, b: 0, alpha: 1 }
      };
      
      await imageProcessor.resizeImage(mockImageBuffer, 500, 400, options);
      
      const mockInstance = sharp(mockImageBuffer);
      expect(mockInstance.resize).toHaveBeenCalledWith(500, 400, {
        fit: 'inside',
        background: { r: 0, g: 0, b: 0, alpha: 1 }
      });
    });

    it('should handle resize errors', async () => {
      sharp().toBuffer.mockRejectedValue(new Error('Resize failed'));
      
      await expect(imageProcessor.resizeImage(mockImageBuffer, 500, 400))
        .rejects.toThrow('Resize failed');
    });
  });

  describe('removeBackground', () => {
    beforeEach(() => {
      axios.post.mockClear();
    });

    it('should use remove.bg API when API key is configured', async () => {
      const result = await imageProcessor.removeBackground(mockImageBuffer);
      
      expect(axios.post).toHaveBeenCalledWith(
        'https://api.remove.bg/v1.0/removebg',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Api-Key': 'test-api-key'
          }),
          responseType: 'arraybuffer',
          timeout: 30000
        })
      );
      
      expect(result).toEqual(mockImageBuffer);
    });

    it('should fallback to local processing when API fails', async () => {
      axios.post.mockRejectedValue(new Error('API failed'));
      imageProcessor.removeBackgroundLocal = jest.fn().mockResolvedValue(mockImageBuffer);
      
      const result = await imageProcessor.removeBackground(mockImageBuffer);
      
      expect(imageProcessor.removeBackgroundLocal).toHaveBeenCalledWith(mockImageBuffer);
      expect(result).toEqual(mockImageBuffer);
    });

    it('should return PNG with alpha channel on complete failure', async () => {
      axios.post.mockRejectedValue(new Error('API failed'));
      imageProcessor.removeBackgroundLocal = jest.fn().mockRejectedValue(new Error('Local failed'));
      
      const result = await imageProcessor.removeBackground(mockImageBuffer);
      
      expect(sharp().png().toBuffer).toHaveBeenCalled();
      expect(result).toEqual(mockImageBuffer);
    });
  });

  describe('removeBackgroundLocal', () => {
    it('should perform local background removal', async () => {
      const mockImage = {
        bitmap: {
          width: 100,
          height: 100,
          data: new Uint8Array(100 * 100 * 4)
        },
        scan: jest.fn((x, y, w, h, callback) => {
          callback.call({
            bitmap: { data: new Uint8Array([255, 255, 255, 255]) }
          }, 0, 0, 0);
        }),
        getBufferAsync: jest.fn().mockResolvedValue(mockImageBuffer)
      };
      
      jimp.read.mockResolvedValue(mockImage);
      imageProcessor.findBackgroundColor = jest.fn().mockReturnValue({ r: 255, g: 255, b: 255 });
      
      const result = await imageProcessor.removeBackgroundLocal(mockImageBuffer);
      
      expect(mockImage.scan).toHaveBeenCalled();
      expect(mockImage.getBufferAsync).toHaveBeenCalledWith(jimp.MIME_PNG);
      expect(result).toEqual(mockImageBuffer);
    });

    it('should handle local background removal errors', async () => {
      jimp.read.mockRejectedValue(new Error('Failed to read'));
      
      await expect(imageProcessor.removeBackgroundLocal(mockImageBuffer))
        .rejects.toThrow('Failed to read');
    });
  });

  describe('findBackgroundColor', () => {
    it('should find dominant background color from edges', () => {
      const mockImage = {
        bitmap: { width: 100, height: 100 },
        getPixelColor: jest.fn().mockReturnValue(0xFF0000FF)
      };
      
      const result = imageProcessor.findBackgroundColor(mockImage);
      
      expect(result).toEqual({ r: 255, g: 0, b: 0 });
      expect(mockImage.getPixelColor).toHaveBeenCalled();
    });
  });

  describe('extractFeatures', () => {
    it('should extract image features for ML processing', async () => {
      const mockStats = {
        channels: [
          { mean: 128.5, std: 64.2 },
          { mean: 130.1, std: 62.8 },
          { mean: 125.9, std: 65.1 }
        ]
      };
      
      sharp().stats.mockResolvedValue(mockStats);
      
      const result = await imageProcessor.extractFeatures(mockImageBuffer);
      
      expect(result).toEqual({
        dimensions: {
          width: 1024,
          height: 768,
          aspectRatio: 1024 / 768
        },
        colorStats: {
          channels: mockStats.channels,
          mean: [128.5, 130.1, 125.9],
          std: [64.2, 62.8, 65.1]
        },
        format: 'jpeg',
        hasAlpha: undefined,
        density: 72
      });
    });

    it('should handle feature extraction errors gracefully', async () => {
      sharp().metadata.mockRejectedValue(new Error('Metadata failed'));
      
      const result = await imageProcessor.extractFeatures(mockImageBuffer);
      
      expect(result).toEqual({});
    });
  });

  describe('addWatermark', () => {
    it('should add watermark to image', async () => {
      const mockImage = {
        bitmap: { width: 1000, height: 800 },
        print: jest.fn().mockReturnThis(),
        getBufferAsync: jest.fn().mockResolvedValue(mockImageBuffer)
      };
      
      jimp.read.mockResolvedValue(mockImage);
      jimp.measureText.mockReturnValue(120);
      jimp.measureTextHeight.mockReturnValue(16);
      
      const result = await imageProcessor.addWatermark(mockImageBuffer);
      
      expect(jimp.loadFont).toHaveBeenCalledWith(jimp.FONT_SANS_16_WHITE);
      expect(mockImage.print).toHaveBeenCalledWith(
        'mock-font',
        860, // width - textWidth - 20
        764, // height - textHeight - 20
        'Nano-Banana'
      );
      expect(result).toEqual(mockImageBuffer);
    });

    it('should return original image when watermarking fails', async () => {
      jimp.read.mockRejectedValue(new Error('Watermark failed'));
      
      const result = await imageProcessor.addWatermark(mockImageBuffer);
      
      expect(result).toEqual(mockImageBuffer);
    });
  });

  describe('error handling', () => {
    it('should handle processWardrobeItem complete failure', async () => {
      sharp().metadata.mockRejectedValue(new Error('Complete failure'));
      
      await expect(imageProcessor.processWardrobeItem(mockImageBuffer))
        .rejects.toThrow('Image processing failed: Complete failure');
    });

    it('should handle processLookImage failure', async () => {
      sharp().metadata.mockRejectedValue(new Error('Look processing failed'));
      
      await expect(imageProcessor.processLookImage(mockImageBuffer))
        .rejects.toThrow('Look image processing failed: Look processing failed');
    });

    it('should handle processRenderResult failure', async () => {
      sharp().resize.mockImplementation(() => {
        throw new Error('Render processing failed');
      });
      
      await expect(imageProcessor.processRenderResult(mockImageBuffer))
        .rejects.toThrow('Render result processing failed: Render processing failed');
    });
  });

  describe('configuration and edge cases', () => {
    it('should handle API key not configured for background removal', async () => {
      const originalEnv = require('../../../config/environment');
      originalEnv.REMOVEBG_API_KEY = null;
      
      imageProcessor.removeBackgroundLocal = jest.fn().mockResolvedValue(mockImageBuffer);
      
      const result = await imageProcessor.removeBackground(mockImageBuffer);
      
      expect(axios.post).not.toHaveBeenCalled();
      expect(imageProcessor.removeBackgroundLocal).toHaveBeenCalledWith(mockImageBuffer);
      
      // Restore
      originalEnv.REMOVEBG_API_KEY = 'test-api-key';
    });

    it('should handle zero-size images gracefully', async () => {
      sharp().metadata.mockResolvedValue({ width: 0, height: 0, format: 'jpeg' });
      
      const result = await imageProcessor.processWardrobeItem(mockImageBuffer, { 
        removeBackground: false,
        extractColors: false 
      });
      
      expect(result.width).toBe(0);
      expect(result.height).toBe(0);
    });

    it('should handle color extraction with no valid colors', async () => {
      const mockImage = {
        bitmap: { width: 10, height: 10, data: new Uint8Array(400) },
        scan: jest.fn((x, y, w, h, callback) => {
          // Simulate very dark pixels (filtered out)
          callback.call({
            bitmap: { data: [10, 10, 10, 255] }
          }, 0, 0, 0);
        })
      };
      
      jimp.read.mockResolvedValue(mockImage);
      
      const result = await imageProcessor.extractColors(mockImageBuffer);
      
      expect(result.dominant).toBe('#808080');
      expect(result.colors).toEqual(['#808080']);
    });
  });
});