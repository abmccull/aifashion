/**
 * Unit tests for VirtualTryOnService
 * Tests all methods with proper mocking and edge cases
 */

// No need to import jest - it's globally available
const VirtualTryOnService = require('../../../services/virtualTryOn');

// Mock dependencies
const mockAiPipeline = {
  generateTryOn: jest.fn(),
  preprocessImage: jest.fn()
};

const mockImageProcessor = {
  processImage: jest.fn(),
  enhanceImage: jest.fn(),
  generateThumbnail: jest.fn()
};

const mockSupabase = {
  storage: {
    from: jest.fn().mockReturnThis(),
    upload: jest.fn(),
    getPublicUrl: jest.fn()
  }
};

// Mock logger
jest.mock('../../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn()
}));

// Mock config
jest.mock('../../../config/aiPrompts', () => ({
  generateTryOnPrompt: jest.fn().mockReturnValue('Generated prompt'),
  QUALITY_PARAMS: {
    quality: 'high',
    resolution: '1024x1536'
  }
}));

describe('VirtualTryOnService', () => {
  let service;

  beforeEach(() => {
    service = new VirtualTryOnService(mockAiPipeline, mockImageProcessor, mockSupabase);
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize with all dependencies', () => {
      expect(service.aiPipeline).toBe(mockAiPipeline);
      expect(service.imageProcessor).toBe(mockImageProcessor);
      expect(service.supabase).toBe(mockSupabase);
    });
  });

  describe('generateTryOn', () => {
    const mockRequest = {
      userId: 'user-123',
      renderId: 'render-456',
      baseLookId: 'look-789',
      wardrobeItemId: 'item-101',
      baseLookUrl: 'https://example.com/base.jpg',
      garmentUrl: 'https://example.com/garment.jpg',
      userHeight: 175,
      preferences: {
        style: 'casual',
        fitStyle: 'regular'
      }
    };

    beforeEach(() => {
      // Mock all service methods
      service.fetchAndValidateImages = jest.fn().mockResolvedValue({
        baseLookImage: 'base-image-data',
        garmentImage: 'garment-image-data',
        metadata: { garmentType: 'shirt', garmentColor: 'blue' }
      });
      
      service.preprocessImages = jest.fn().mockResolvedValue({
        baseLook: { image: 'processed-base', pose: {}, scale: 1.0 },
        garment: { image: 'processed-garment', type: 'shirt' }
      });
      
      service.callGeminiAPI = jest.fn().mockResolvedValue({
        imageUrl: 'generated-url',
        confidence: 0.95,
        processingTime: 3500
      });
      
      service.postProcessResult = jest.fn().mockResolvedValue('final-image-data');
      service.storeResult = jest.fn().mockResolvedValue('stored-url');
      service.generateThumbnail = jest.fn().mockResolvedValue('thumbnail-url');
    });

    it('should successfully generate try-on with all steps', async () => {
      const result = await service.generateTryOn(mockRequest);

      expect(result).toEqual({
        success: true,
        renderId: 'render-456',
        outputUrl: 'stored-url',
        thumbnailUrl: 'thumbnail-url',
        metadata: {
          confidence: 0.95,
          processingTime: expect.any(Number)
        }
      });

      expect(service.fetchAndValidateImages).toHaveBeenCalledWith({
        baseLookUrl: 'https://example.com/base.jpg',
        garmentUrl: 'https://example.com/garment.jpg',
        baseLookId: 'look-789',
        wardrobeItemId: 'item-101'
      });
      
      expect(service.preprocessImages).toHaveBeenCalled();
      expect(service.callGeminiAPI).toHaveBeenCalled();
      expect(service.postProcessResult).toHaveBeenCalled();
      expect(service.storeResult).toHaveBeenCalled();
    });

    it('should handle missing optional parameters', async () => {
      const minimalRequest = {
        userId: 'user-123',
        renderId: 'render-456',
        baseLookUrl: 'https://example.com/base.jpg',
        garmentUrl: 'https://example.com/garment.jpg'
      };

      const result = await service.generateTryOn(minimalRequest);

      expect(result.success).toBe(true);
      expect(service.preprocessImages).toHaveBeenCalledWith({
        baseLookImage: 'base-image-data',
        garmentImage: 'garment-image-data',
        userHeight: undefined
      });
    });

    it('should throw error when image fetching fails', async () => {
      service.fetchAndValidateImages.mockRejectedValue(new Error('Image fetch failed'));

      await expect(service.generateTryOn(mockRequest)).rejects.toThrow('Image fetch failed');
    });

    it('should throw error when AI generation fails', async () => {
      service.callGeminiAPI.mockRejectedValue(new Error('AI generation failed'));

      await expect(service.generateTryOn(mockRequest)).rejects.toThrow('AI generation failed');
    });

    it('should throw error when storage fails', async () => {
      service.storeResult.mockRejectedValue(new Error('Storage failed'));

      await expect(service.generateTryOn(mockRequest)).rejects.toThrow('Storage failed');
    });
  });

  describe('buildTryOnPrompt', () => {
    it('should build prompt with all parameters', () => {
      const params = {
        garmentType: 'shirt',
        garmentColor: 'blue',
        fabricType: 'cotton',
        fitStyle: 'slim',
        userHeight: 175,
        style: 'formal'
      };

      const { generateTryOnPrompt } = require('../../../config/aiPrompts');
      const result = service.buildTryOnPrompt(params);

      expect(generateTryOnPrompt).toHaveBeenCalledWith({
        garmentType: 'shirt',
        garmentColor: 'blue',
        fabricType: 'cotton',
        fitStyle: 'slim',
        garmentSize: 'M',
        userHeight: 175,
        bodyType: 'average',
        stylePreference: 'formal',
        background: 'ORIGINAL'
      });
      
      expect(result).toBe('Generated prompt');
    });

    it('should use default values for missing parameters', () => {
      const params = { userHeight: 160 };
      const { generateTryOnPrompt } = require('../../../config/aiPrompts');
      
      service.buildTryOnPrompt(params);

      expect(generateTryOnPrompt).toHaveBeenCalledWith({
        garmentType: 'clothing item',
        garmentColor: 'original color',
        fabricType: 'standard fabric',
        fitStyle: 'regular',
        garmentSize: 'S',
        userHeight: 160,
        bodyType: 'average',
        stylePreference: 'casual',
        background: 'ORIGINAL'
      });
    });
  });

  describe('estimateSize', () => {
    it('should return correct sizes for different heights', () => {
      expect(service.estimateSize(155)).toBe('XS');
      expect(service.estimateSize(165)).toBe('S');
      expect(service.estimateSize(175)).toBe('M');
      expect(service.estimateSize(185)).toBe('L');
      expect(service.estimateSize(195)).toBe('XL');
      expect(service.estimateSize(205)).toBe('XXL');
    });

    it('should handle edge cases', () => {
      expect(service.estimateSize(160)).toBe('S');
      expect(service.estimateSize(170)).toBe('M');
      expect(service.estimateSize(180)).toBe('L');
      expect(service.estimateSize(190)).toBe('XL');
      expect(service.estimateSize(200)).toBe('XXL');
    });
  });

  describe('calculateScaleFactor', () => {
    it('should calculate scale factor correctly', () => {
      expect(service.calculateScaleFactor(170, {})).toBe(1.0);
      expect(service.calculateScaleFactor(180, {})).toBe(180 / 170);
      expect(service.calculateScaleFactor(160, {})).toBe(160 / 170);
    });

    it('should handle zero or negative heights', () => {
      expect(service.calculateScaleFactor(0, {})).toBe(0);
      expect(service.calculateScaleFactor(-10, {})).toBe(-10 / 170);
    });
  });

  describe('callGeminiAPI', () => {
    const mockParams = {
      prompt: 'test prompt',
      baseLookImage: 'base-image',
      garmentImage: 'garment-image',
      parameters: { quality: 'high' }
    };

    it('should return mock response with correct structure', async () => {
      const result = await service.callGeminiAPI(mockParams);

      expect(result).toEqual({
        imageUrl: 'generated-image-url',
        confidence: 0.95,
        processingTime: 3500
      });
    });

    it('should log API call details', async () => {
      const logger = require('../../../utils/logger');
      await service.callGeminiAPI(mockParams);

      expect(logger.info).toHaveBeenCalledWith('Calling Gemini Nano Banana API', {
        model: 'gemini-nano-banana-fashion-v1',
        mode: 'virtual-tryon'
      });
    });
  });

  describe('storeResult', () => {
    const mockStoreParams = {
      renderId: 'render-123',
      userId: 'user-456',
      image: 'image-data',
      metadata: { quality: 'high' }
    };

    it('should successfully store image and return URL', async () => {
      mockSupabase.storage.upload.mockResolvedValue({ data: { path: 'test-path' }, error: null });
      mockSupabase.storage.getPublicUrl.mockReturnValue({ 
        data: { publicUrl: 'https://example.com/stored-image.jpg' } 
      });

      const result = await service.storeResult(mockStoreParams);

      expect(result).toBe('https://example.com/stored-image.jpg');
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('renders');
      expect(mockSupabase.storage.upload).toHaveBeenCalledWith(
        'user-456/render-123/output.jpg',
        'image-data',
        {
          contentType: 'image/jpeg',
          upsert: true
        }
      );
    });

    it('should throw error when upload fails', async () => {
      mockSupabase.storage.upload.mockResolvedValue({ 
        data: null, 
        error: new Error('Upload failed') 
      });

      await expect(service.storeResult(mockStoreParams)).rejects.toThrow('Upload failed');
    });
  });

  describe('detectPose', () => {
    it('should return pose data structure', async () => {
      const result = await service.detectPose('image-data');

      expect(result).toEqual({
        keypoints: [],
        confidence: 0.95,
        boundingBox: { x: 0, y: 0, width: 1024, height: 1536 }
      });
    });
  });

  describe('extractGarment', () => {
    it('should return processed image', async () => {
      const result = await service.extractGarment('garment-image');
      expect(result).toBe('garment-image');
    });
  });

  describe('classifyGarment', () => {
    it('should return garment classification', async () => {
      const result = await service.classifyGarment('garment-image');

      expect(result).toEqual({
        type: 'shirt',
        confidence: 0.92,
        attributes: {
          sleeves: 'long',
          collar: 'regular',
          pattern: 'solid'
        }
      });
    });
  });

  describe('generateThumbnail', () => {
    it('should return thumbnail URL', async () => {
      const result = await service.generateThumbnail('image-url');
      expect(result).toBe('image-url');
    });
  });

  describe('enhanceEdgeBlending', () => {
    it('should return enhanced image', async () => {
      const result = await service.enhanceEdgeBlending('image-data');
      expect(result).toBe('image-data');
    });
  });

  describe('matchColorAndLighting', () => {
    it('should return color-matched image', async () => {
      const result = await service.matchColorAndLighting('generated', 'original');
      expect(result).toBe('generated');
    });
  });

  describe('applyQualityEnhancements', () => {
    it('should return quality-enhanced image', async () => {
      const result = await service.applyQualityEnhancements('image-data');
      expect(result).toBe('image-data');
    });
  });

  describe('preprocessImages', () => {
    beforeEach(() => {
      service.detectPose = jest.fn().mockResolvedValue({ keypoints: [] });
      service.extractGarment = jest.fn().mockResolvedValue('clean-garment');
      service.classifyGarment = jest.fn().mockResolvedValue({ type: 'shirt' });
    });

    it('should preprocess images successfully', async () => {
      const params = {
        baseLookImage: 'base-image',
        garmentImage: 'garment-image',
        userHeight: 175
      };

      const result = await service.preprocessImages(params);

      expect(result.baseLook.image).toBe('base-image');
      expect(result.baseLook.pose).toEqual({ keypoints: [] });
      expect(result.baseLook.scale).toBeCloseTo(1.029411764705882, 10);
      expect(result.garment).toEqual({
        image: 'clean-garment',
        type: { type: 'shirt' }
      });

      expect(service.detectPose).toHaveBeenCalledWith('base-image');
      expect(service.extractGarment).toHaveBeenCalledWith('garment-image');
      expect(service.classifyGarment).toHaveBeenCalledWith('clean-garment');
    });
  });

  describe('postProcessResult', () => {
    beforeEach(() => {
      service.enhanceEdgeBlending = jest.fn().mockResolvedValue('edge-enhanced');
      service.matchColorAndLighting = jest.fn().mockResolvedValue('color-matched');
      service.applyQualityEnhancements = jest.fn().mockResolvedValue('quality-enhanced');
    });

    it('should post-process result through all stages', async () => {
      const params = {
        aiOutput: 'ai-generated',
        originalBase: 'original-base',
        metadata: { quality: 'high' }
      };

      const result = await service.postProcessResult(params);

      expect(result).toBe('quality-enhanced');
      expect(service.enhanceEdgeBlending).toHaveBeenCalledWith('ai-generated');
      expect(service.matchColorAndLighting).toHaveBeenCalledWith('edge-enhanced', 'original-base');
      expect(service.applyQualityEnhancements).toHaveBeenCalledWith('color-matched');
    });
  });
});