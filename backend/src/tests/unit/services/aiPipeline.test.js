/**
 * Unit tests for AIPipeline service
 * Tests AI integration, look generation, render processing, and error handling
 */

// No need to import jest - it's globally available
const axios = require('axios');
const AIPipeline = require('../../../services/aiPipeline');

// Mock dependencies
jest.mock('axios');
jest.mock('@google/generative-ai');
jest.mock('@supabase/supabase-js');
jest.mock('../../../config/environment', () => ({
  GEMINI_API_KEY: 'test-gemini-key',
  SUPABASE: {
    URL: 'test-supabase-url',
    SERVICE_KEY: 'test-service-key'
  },
  AI_RENDER_SERVICE_URL: 'https://api.render.test',
  AI_RENDER_API_KEY: 'test-render-key'
}));

jest.mock('../../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn()
}));

// Mock Google AI
const mockGeminiModel = {
  generateContent: jest.fn()
};

const mockGoogleGenerativeAI = {
  getGenerativeModel: jest.fn().mockReturnValue(mockGeminiModel)
};

// Mock Supabase
const mockSupabase = {
  from: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  eq: jest.fn().mockResolvedValue({ data: null, error: null }),
  storage: {
    from: jest.fn().mockReturnThis(),
    createSignedUrl: jest.fn().mockResolvedValue({
      data: { signedUrl: 'https://storage.test/signed-url' }
    })
  }
};

const { GoogleGenerativeAI } = require('@google/generative-ai');
const { createClient } = require('@supabase/supabase-js');

GoogleGenerativeAI.mockImplementation(() => mockGoogleGenerativeAI);
createClient.mockReturnValue(mockSupabase);

describe('AIPipeline', () => {
  let aiPipeline;

  beforeEach(() => {
    // Reset the singleton instance
    aiPipeline = AIPipeline;
    aiPipeline.isInitialized = false;
    aiPipeline.geminiAI = null;
    aiPipeline.supabase = null;
    aiPipeline.models = { gemini: null, vision: null };
    
    jest.clearAllMocks();
    
    // Don't initialize here - let each test control initialization
  });

  describe('initialize', () => {
    beforeEach(() => {
      aiPipeline.isInitialized = false;
      aiPipeline.geminiAI = null;
    });

    it('should initialize successfully with all services', async () => {
      await aiPipeline.initialize();

      expect(GoogleGenerativeAI).toHaveBeenCalledWith('test-gemini-key');
      expect(mockGoogleGenerativeAI.getGenerativeModel).toHaveBeenCalledTimes(2);
      expect(createClient).toHaveBeenCalledWith('test-supabase-url', 'test-service-key');
      expect(aiPipeline.isInitialized).toBe(true);
    });

    it('should handle missing Gemini API key', async () => {
      const originalApiKey = require('../../../config/environment').GEMINI_API_KEY;
      require('../../../config/environment').GEMINI_API_KEY = null;

      await aiPipeline.initialize();

      expect(aiPipeline.models.gemini).toBeNull();
      expect(aiPipeline.isInitialized).toBe(true);
      
      // Restore
      require('../../../config/environment').GEMINI_API_KEY = originalApiKey;
    });

    it('should skip re-initialization if already initialized', async () => {
      aiPipeline.isInitialized = true;
      
      await aiPipeline.initialize();
      
      expect(GoogleGenerativeAI).not.toHaveBeenCalled();
    });

    it('should throw error on initialization failure', async () => {
      GoogleGenerativeAI.mockImplementationOnce(() => {
        throw new Error('API key invalid');
      });

      await expect(aiPipeline.initialize()).rejects.toThrow('API key invalid');
    });
  });

  describe('generateLooks', () => {
    const mockRequest = {
      lookId: 'look-123',
      userId: 'user-456',
      inputImages: ['https://example.com/image1.jpg'],
      style: 'casual',
      occasion: 'weekend',
      colors: ['blue', 'white'],
      preferences: { fit: 'regular' },
      budgetRange: '$50-100',
      bodyType: 'average',
      gender: 'female'
    };

    beforeEach(async () => {
      await aiPipeline.initialize();
      aiPipeline.analyzeImages = jest.fn().mockResolvedValue([{
        imageUrl: 'https://example.com/image1.jpg',
        analysis: { type: 'shirt', colors: ['blue'] },
        confidence: 0.9
      }]);
      
      aiPipeline.generateLookSuggestions = jest.fn().mockResolvedValue([{
        id: 1,
        name: 'Casual Weekend',
        description: 'Comfortable casual outfit'
      }]);
      
      aiPipeline.generateLookVisuals = jest.fn().mockResolvedValue([{
        suggestionId: 0,
        visualUrl: 'https://example.com/visual.jpg'
      }]);
      
      aiPipeline.updateLookStatus = jest.fn().mockResolvedValue();
      aiPipeline.storeLookResults = jest.fn().mockResolvedValue();
      aiPipeline.notifyUser = jest.fn();
    });

    it('should generate looks successfully', async () => {
      const result = await aiPipeline.generateLooks(mockRequest);

      expect(result).toEqual({
        success: true,
        lookId: 'look-123',
        suggestions: [{
          id: 1,
          name: 'Casual Weekend',
          description: 'Comfortable casual outfit'
        }],
        visuals: [{
          suggestionId: 0,
          visualUrl: 'https://example.com/visual.jpg'
        }]
      });

      expect(aiPipeline.updateLookStatus).toHaveBeenCalledWith('look-123', 'processing', { stage: 'analyzing_images' });
      expect(aiPipeline.updateLookStatus).toHaveBeenCalledWith('look-123', 'completed', {
        stage: 'completed',
        suggestions_count: 1
      });
      
      expect(aiPipeline.notifyUser).toHaveBeenCalledWith('user-456', 'look_completed', {
        lookId: 'look-123',
        suggestions: 1,
        visuals: 1
      });
    });

    it('should handle image analysis failure', async () => {
      aiPipeline.analyzeImages.mockRejectedValue(new Error('Analysis failed'));

      await expect(aiPipeline.generateLooks(mockRequest)).rejects.toThrow('Analysis failed');
      
      expect(aiPipeline.updateLookStatus).toHaveBeenCalledWith('look-123', 'failed', {
        error_message: 'Analysis failed',
        failed_at: expect.any(String)
      });
      
      expect(aiPipeline.notifyUser).toHaveBeenCalledWith('user-456', 'look_failed', {
        lookId: 'look-123',
        error: 'Look generation failed'
      });
    });

    it('should handle suggestion generation failure', async () => {
      aiPipeline.generateLookSuggestions.mockRejectedValue(new Error('Suggestion failed'));

      await expect(aiPipeline.generateLooks(mockRequest)).rejects.toThrow('Suggestion failed');
    });
  });

  describe('processRender', () => {
    const mockRequest = {
      renderId: 'render-123',
      userId: 'user-456',
      baseImagePath: 'users/456/base.jpg',
      garmentImagePath: 'garments/789/item.jpg',
      style: 'realistic',
      quality: 'high',
      prompt: 'Try on this shirt',
      negativePrompt: 'low quality'
    };

    beforeEach(async () => {
      await aiPipeline.initialize();
      aiPipeline.preprocessRenderImages = jest.fn().mockResolvedValue({
        baseImage: 'https://storage.test/base-signed',
        garmentImage: 'https://storage.test/garment-signed'
      });
      
      aiPipeline.callExternalRenderAPI = jest.fn().mockResolvedValue({
        renderedImageUrl: 'https://api.render.test/result.jpg',
        confidence: 0.9,
        processingTime: 5000
      });
      
      aiPipeline.postprocessRenderResult = jest.fn().mockResolvedValue({
        publicUrl: 'https://storage.test/final-result.jpg',
        thumbnailUrl: 'https://storage.test/thumbnail.jpg',
        confidence: 0.9
      });
      
      aiPipeline.updateRenderStatus = jest.fn().mockResolvedValue();
      aiPipeline.storeRenderResult = jest.fn().mockResolvedValue();
      aiPipeline.notifyUser = jest.fn();
    });

    it('should process render successfully', async () => {
      const result = await aiPipeline.processRender(mockRequest);

      expect(result).toEqual({
        success: true,
        renderId: 'render-123',
        result: {
          publicUrl: 'https://storage.test/final-result.jpg',
          thumbnailUrl: 'https://storage.test/thumbnail.jpg',
          confidence: 0.9
        }
      });

      expect(aiPipeline.updateRenderStatus).toHaveBeenCalledWith('render-123', 'processing', { stage: 'preprocessing' });
      expect(aiPipeline.updateRenderStatus).toHaveBeenCalledWith('render-123', 'completed', {
        stage: 'completed',
        processing_time: expect.any(Number)
      });
      
      expect(aiPipeline.notifyUser).toHaveBeenCalledWith('user-456', 'render_completed', {
        renderId: 'render-123',
        resultUrl: 'https://storage.test/final-result.jpg'
      });
    });

    it('should use mock rendering when external API not configured', async () => {
      const originalUrl = require('../../../config/environment').AI_RENDER_SERVICE_URL;
      require('../../../config/environment').AI_RENDER_SERVICE_URL = null;
      
      aiPipeline.mockRenderGeneration = jest.fn().mockResolvedValue({
        renderedImageUrl: 'mock-result.jpg',
        confidence: 0.85
      });

      await aiPipeline.processRender(mockRequest);

      expect(aiPipeline.mockRenderGeneration).toHaveBeenCalled();
      expect(aiPipeline.callExternalRenderAPI).not.toHaveBeenCalled();
      
      // Restore
      require('../../../config/environment').AI_RENDER_SERVICE_URL = originalUrl;
    });

    it('should handle render processing failure', async () => {
      aiPipeline.callExternalRenderAPI.mockRejectedValue(new Error('Render failed'));

      await expect(aiPipeline.processRender(mockRequest)).rejects.toThrow('Render failed');
      
      expect(aiPipeline.updateRenderStatus).toHaveBeenCalledWith('render-123', 'failed', {
        error_message: 'Render failed',
        failed_at: expect.any(String)
      });
    });
  });

  describe('analyzeImages', () => {
    const mockImageUrls = ['https://example.com/image.jpg'];

    beforeEach(() => {
      axios.get.mockResolvedValue({
        data: Buffer.from('mock-image-data')
      });
      
      mockGeminiModel.generateContent.mockResolvedValue({
        response: {
          text: () => JSON.stringify({
            type: 'shirt',
            colors: ['blue', 'white'],
            style: 'casual'
          })
        }
      });
    });

    it('should analyze images successfully', async () => {
      const result = await aiPipeline.analyzeImages(mockImageUrls);

      expect(result).toEqual([{
        imageUrl: 'https://example.com/image.jpg',
        analysis: {
          type: 'shirt',
          colors: ['blue', 'white'],
          style: 'casual'
        },
        confidence: 0.8
      }]);

      expect(axios.get).toHaveBeenCalledWith(
        'https://example.com/image.jpg',
        { responseType: 'arraybuffer' }
      );
    });

    it('should handle JSON parsing errors', async () => {
      mockGeminiModel.generateContent.mockResolvedValue({
        response: {
          text: () => 'Invalid JSON response'
        }
      });

      const result = await aiPipeline.analyzeImages(mockImageUrls);

      expect(result[0]).toEqual({
        imageUrl: 'https://example.com/image.jpg',
        analysis: { description: 'Invalid JSON response' },
        confidence: 0.6
      });
    });

    it('should fallback when vision model unavailable', async () => {
      aiPipeline.models.vision = null;

      const result = await aiPipeline.analyzeImages(mockImageUrls);

      expect(result).toEqual([{
        imageUrl: 'https://example.com/image.jpg',
        analysis: {
          type: 'unknown',
          colors: ['#808080'],
          style: 'casual',
          description: 'Image analysis not available'
        },
        confidence: 0.1
      }]);
    });

    it('should handle image fetch errors', async () => {
      axios.get.mockRejectedValue(new Error('Image fetch failed'));

      const result = await aiPipeline.analyzeImages(mockImageUrls);

      expect(result).toEqual([{
        imageUrl: 'https://example.com/image.jpg',
        analysis: {
          type: 'unknown',
          colors: ['#808080'],
          style: 'casual',
          description: 'Image analysis not available'
        },
        confidence: 0.1
      }]);
    });
  });

  describe('generateLookSuggestions', () => {
    const mockParams = {
      imageAnalysis: [{
        analysis: { type: 'shirt', colors: ['blue'] }
      }],
      style: 'casual',
      occasion: 'work',
      colors: ['blue', 'white'],
      preferences: { fit: 'regular' },
      budgetRange: '$50-100',
      bodyType: 'average',
      gender: 'female'
    };

    beforeEach(() => {
      mockGeminiModel.generateContent.mockResolvedValue({
        response: {
          text: () => JSON.stringify([{
            id: 1,
            name: 'Professional Casual',
            description: 'Perfect work outfit'
          }])
        }
      });
    });

    it('should generate suggestions successfully', async () => {
      const result = await aiPipeline.generateLookSuggestions(mockParams);

      expect(result).toEqual([{
        id: 1,
        name: 'Professional Casual',
        description: 'Perfect work outfit'
      }]);
    });

    it('should handle single suggestion object', async () => {
      mockGeminiModel.generateContent.mockResolvedValue({
        response: {
          text: () => JSON.stringify({
            id: 1,
            name: 'Single Look'
          })
        }
      });

      const result = await aiPipeline.generateLookSuggestions(mockParams);

      expect(result).toEqual([{
        id: 1,
        name: 'Single Look'
      }]);
    });

    it('should parse text response when JSON fails', async () => {
      mockGeminiModel.generateContent.mockResolvedValue({
        response: {
          text: () => 'Look 1: Casual outfit\n\nLook 2: Formal outfit'
        }
      });

      aiPipeline.parseTextToSuggestions = jest.fn().mockReturnValue([
        { id: 1, description: 'Look 1: Casual outfit' },
        { id: 2, description: 'Look 2: Formal outfit' }
      ]);

      const result = await aiPipeline.generateLookSuggestions(mockParams);

      expect(aiPipeline.parseTextToSuggestions).toHaveBeenCalled();
      expect(result).toHaveLength(2);
    });

    it('should fallback when Gemini unavailable', async () => {
      aiPipeline.models.gemini = null;

      const result = await aiPipeline.generateLookSuggestions(mockParams);

      expect(result).toEqual([{
        id: 1,
        name: 'casual work look',
        description: 'A casual outfit perfect for work occasions',
        pieces: ['Top', 'Bottom', 'Shoes'],
        colors: ['#000000', '#FFFFFF'],
        styleNotes: 'Classic casual styling',
        occasionSuitability: 'work',
        shoppingSuggestions: ['Department stores', 'Online retailers'],
        stylingTips: ['Perfect for female casual look']
      }]);
    });
  });

  describe('callExternalRenderAPI', () => {
    const mockParams = {
      baseImage: 'base64-image',
      garmentImage: 'base64-garment',
      style: 'realistic',
      quality: 'high'
    };

    it('should call external API successfully', async () => {
      axios.post.mockResolvedValue({
        data: { renderedImageUrl: 'result.jpg' }
      });

      const result = await aiPipeline.callExternalRenderAPI(mockParams);

      expect(result).toEqual({ renderedImageUrl: 'result.jpg' });
      expect(axios.post).toHaveBeenCalledWith(
        'https://api.render.test',
        mockParams,
        {
          timeout: 5 * 60 * 1000,
          headers: {
            'Authorization': 'Bearer test-render-key',
            'Content-Type': 'application/json'
          }
        }
      );
    });

    it('should handle API errors', async () => {
      axios.post.mockRejectedValue(new Error('Network error'));

      await expect(aiPipeline.callExternalRenderAPI(mockParams))
        .rejects.toThrow('AI render service unavailable');
    });
  });

  describe('mockRenderGeneration', () => {
    const mockProcessedImages = {
      baseImage: 'base-url',
      garmentImage: 'garment-url'
    };

    it('should return mock render result', async () => {
      const result = await aiPipeline.mockRenderGeneration(mockProcessedImages);

      expect(result).toEqual({
        renderedImageUrl: 'base-url',
        confidence: 0.85,
        processingTime: 10000,
        metadata: {
          model: 'mock-v1',
          parameters: {
            style: 'realistic',
            quality: 'high'
          }
        }
      });
    });
  });

  describe('healthCheck', () => {
    it('should return healthy status when all services available', async () => {
      mockGeminiModel.generateContent.mockResolvedValue({ response: { text: () => 'Hello' } });
      axios.get.mockResolvedValue({ status: 200 });

      const health = await aiPipeline.healthCheck();

      expect(health).toEqual({
        status: 'healthy',
        services: {
          gemini: 'available',
          renderAPI: 'available'
        },
        timestamp: expect.any(String)
      });
    });

    it('should return degraded status when Gemini fails', async () => {
      mockGeminiModel.generateContent.mockRejectedValue(new Error('Gemini error'));
      axios.get.mockResolvedValue({ status: 200 });

      const health = await aiPipeline.healthCheck();

      expect(health.status).toBe('degraded');
      expect(health.services.gemini).toBe('unavailable');
    });

    it('should return degraded status when render API fails', async () => {
      mockGeminiModel.generateContent.mockResolvedValue({ response: { text: () => 'Hello' } });
      axios.get.mockRejectedValue(new Error('API error'));

      const health = await aiPipeline.healthCheck();

      expect(health.status).toBe('degraded');
      expect(health.services.renderAPI).toBe('unavailable');
    });

    it('should handle complete failure', async () => {
      aiPipeline.ensureInitialized = jest.fn().mockRejectedValue(new Error('Init failed'));

      const health = await aiPipeline.healthCheck();

      expect(health).toEqual({
        status: 'unhealthy',
        error: 'Init failed',
        timestamp: expect.any(String)
      });
    });
  });

  describe('parseTextToSuggestions', () => {
    it('should parse text into structured suggestions', () => {
      const text = 'Look 1: Casual outfit\n\nLook 2: Formal outfit\n\nLook 3: Weekend style';
      
      const result = aiPipeline.parseTextToSuggestions(text);

      expect(result).toHaveLength(3);
      expect(result[0]).toMatchObject({
        id: 1,
        description: 'Look 1: Casual outfit',
        name: 'Look 1'
      });
    });

    it('should limit to 5 suggestions', () => {
      const text = Array(10).fill('Look: description').join('\n\n');
      
      const result = aiPipeline.parseTextToSuggestions(text);

      expect(result).toHaveLength(5);
    });
  });
});