/**
 * Comprehensive test suite for TryOnService
 * Tests virtual try-on functionality, base look processing, and garment rendering
 */

// Jest globals are available by default
const TryOnService = require('../../../services/tryOnService');

// Mock dependencies
jest.mock('@supabase/supabase-js');
jest.mock('uuid');
jest.mock('sharp');
jest.mock('../../../config/environment', () => ({
  NODE_ENV: 'test',
  SUPABASE: {
    URL: 'test-supabase-url',
    SERVICE_KEY: 'test-service-key'
  },
  MONITORING: {
    LOG_LEVEL: 'error',
    LOG_FILE_PATH: './logs/test.log'
  },
  AI: {
    WORKER_CONCURRENCY: 5,
    REQUEST_TIMEOUT: 30000
  }
}));
jest.mock('../../../utils/logger');
jest.mock('../../../services/imageProcessor');
jest.mock('../../../services/geminiIntegration');
jest.mock('../../../services/queueManager');

const { createClient } = require('@supabase/supabase-js');
const { v4: uuidv4 } = require('uuid');
const sharp = require('sharp');
const logger = require('../../../utils/logger');
const imageProcessor = require('../../../services/imageProcessor');
const geminiIntegration = require('../../../services/geminiIntegration');
const queueManager = require('../../../services/queueManager');

// Mock Supabase client
const mockSupabase = {
  from: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  delete: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  neq: jest.fn().mockReturnThis(),
  single: jest.fn(),
  rpc: jest.fn(),
  storage: {
    from: jest.fn().mockReturnThis(),
    upload: jest.fn(),
    getPublicUrl: jest.fn(),
    createSignedUrl: jest.fn()
  }
};

createClient.mockReturnValue(mockSupabase);

describe('TryOnService', () => {
  let tryOnService;
  let mockImageBuffer;
  let mockUserId;
  let mockBaseLookId;
  let mockGarmentId;

  beforeEach(() => {
    tryOnService = new TryOnService();
    mockImageBuffer = Buffer.from('fake-image-data');
    mockUserId = 'user-123';
    mockBaseLookId = 'base-look-456';
    mockGarmentId = 'garment-789';

    // Mock UUID generation
    uuidv4.mockReturnValue('test-uuid-123');

    // Mock image processing functions
    imageProcessor.processBaseLookImage = jest.fn();
    imageProcessor.optimizeForAI = jest.fn().mockResolvedValue(Buffer.from('optimized'));
    imageProcessor.generateThumbnail = jest.fn().mockResolvedValue(Buffer.from('thumbnail'));
    imageProcessor.assessImageQuality = jest.fn().mockResolvedValue(85);

    // Mock Gemini integration
    geminiIntegration.analyzePose = jest.fn();
    geminiIntegration.generateTryOn = jest.fn();
    geminiIntegration.extractBodyMeasurements = jest.fn();

    // Mock queue manager
    queueManager.addTryOnJob = jest.fn();
    queueManager.getTryOnStatus = jest.fn();

    // Mock Sharp
    const mockSharpInstance = {
      metadata: jest.fn().mockResolvedValue({
        width: 1024,
        height: 768,
        format: 'jpeg'
      }),
      resize: jest.fn().mockReturnThis(),
      toBuffer: jest.fn().mockResolvedValue(mockImageBuffer)
    };
    sharp.mockReturnValue(mockSharpInstance);

    jest.clearAllMocks();
  });

  describe('processBaseLook', () => {
    beforeEach(() => {
      mockSupabase.from.mockReturnThis();
      mockSupabase.select.mockReturnThis();
      mockSupabase.eq.mockReturnThis();
      mockSupabase.single.mockResolvedValue({
        data: [],
        error: null
      });
      mockSupabase.insert.mockResolvedValue({
        data: [{ id: 'test-uuid-123' }],
        error: null
      });
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
    });

    test('should process base look successfully', async () => {
      const mockPoseData = {
        keypoints: [
          { name: 'nose', x: 512, y: 200, confidence: 0.95 },
          { name: 'left_shoulder', x: 400, y: 350, confidence: 0.9 },
          { name: 'right_shoulder', x: 624, y: 350, confidence: 0.9 }
        ],
        boundingBox: { x: 300, y: 150, width: 424, height: 600 }
      };

      const mockProcessedImage = {
        poseData: mockPoseData,
        metadata: { width: 1024, height: 768, format: 'jpeg' },
        qualityScore: 85
      };

      const mockImageVariants = {
        original: mockImageBuffer,
        processed: Buffer.from('processed'),
        thumbnail: Buffer.from('thumbnail'),
        mask: Buffer.from('mask')
      };

      const mockImageUrls = {
        original: 'https://storage.com/original.jpg',
        processed: 'https://storage.com/processed.jpg',
        thumbnail: 'https://storage.com/thumbnail.jpg',
        mask: 'https://storage.com/mask.png'
      };

      // Mock methods
      tryOnService.analyzeBaseLookImage = jest.fn().mockResolvedValue(mockProcessedImage);
      tryOnService.generateImageVariants = jest.fn().mockResolvedValue(mockImageVariants);
      tryOnService.storeBaseLookImages = jest.fn().mockResolvedValue(mockImageUrls);
      tryOnService.extractBodyMeasurements = jest.fn().mockReturnValue({
        height: 175,
        chest: 95,
        waist: 80,
        hips: 100
      });
      tryOnService.createSegmentationMask = jest.fn().mockResolvedValue('mask-data');
      tryOnService.calculateImageQuality = jest.fn().mockReturnValue(85);

      const result = await tryOnService.processBaseLook(mockUserId, mockImageBuffer);

      expect(result).toHaveProperty('id', 'test-uuid-123');
      expect(tryOnService.analyzeBaseLookImage).toHaveBeenCalledWith(mockImageBuffer);
      expect(tryOnService.generateImageVariants).toHaveBeenCalled();
      expect(tryOnService.storeBaseLookImages).toHaveBeenCalled();
      expect(mockSupabase.insert).toHaveBeenCalled();

      const insertCall = mockSupabase.insert.mock.calls[0][0][0];
      expect(insertCall).toHaveProperty('user_id', mockUserId);
      expect(insertCall).toHaveProperty('pose_keypoints', mockPoseData.keypoints);
      expect(insertCall).toHaveProperty('is_active', true);
    });

    test('should reject image without detectable person', async () => {
      const mockProcessedImage = {
        poseData: null, // No pose detected
        metadata: { width: 1024, height: 768, format: 'jpeg' }
      };

      tryOnService.analyzeBaseLookImage = jest.fn().mockResolvedValue(mockProcessedImage);

      await expect(
        tryOnService.processBaseLook(mockUserId, mockImageBuffer)
      ).rejects.toThrow('Unable to detect a person in the image');
    });

    test('should enforce maximum base looks limit', async () => {
      // Mock existing looks to be at maximum
      const existingLooks = Array(10).fill().map((_, i) => ({ id: `look-${i}` }));
      
      mockSupabase.single.mockResolvedValue({
        data: existingLooks,
        error: null
      });

      await expect(
        tryOnService.processBaseLook(mockUserId, mockImageBuffer)
      ).rejects.toThrow('Maximum base looks limit reached');
    });

    test('should handle database errors gracefully', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Database connection failed' }
      });

      await expect(
        tryOnService.processBaseLook(mockUserId, mockImageBuffer)
      ).rejects.toThrow('Failed to check existing base looks');
    });

    test('should validate pose data quality', async () => {
      const mockPoseData = {
        keypoints: [
          { name: 'nose', x: 512, y: 200, confidence: 0.3 } // Low confidence
        ]
      };

      const mockProcessedImage = {
        poseData: mockPoseData,
        metadata: { width: 1024, height: 768, format: 'jpeg' }
      };

      tryOnService.analyzeBaseLookImage = jest.fn().mockResolvedValue(mockProcessedImage);

      await expect(
        tryOnService.processBaseLook(mockUserId, mockImageBuffer)
      ).rejects.toThrow('Pose detection quality too low');
    });
  });

  describe('createTryOnRender', () => {
    const mockTryOnData = {
      baseLookId: mockBaseLookId,
      garmentId: mockGarmentId,
      style: 'realistic',
      quality: 'high'
    };

    beforeEach(() => {
      mockSupabase.single.mockResolvedValue({
        data: {
          id: mockBaseLookId,
          pose_keypoints: [{ name: 'nose', x: 512, y: 200 }],
          processed_image_url: 'https://storage.com/base.jpg'
        },
        error: null
      });

      mockSupabase.insert.mockResolvedValue({
        data: [{ id: 'render-123', status: 'queued' }],
        error: null
      });
    });

    test('should create try-on render successfully', async () => {
      queueManager.addTryOnJob.mockResolvedValue({
        id: 'job-123',
        status: 'queued'
      });

      const result = await tryOnService.createTryOnRender(mockUserId, mockTryOnData);

      expect(result).toHaveProperty('id', 'render-123');
      expect(result).toHaveProperty('status', 'queued');
      expect(mockSupabase.insert).toHaveBeenCalled();
      expect(queueManager.addTryOnJob).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: mockUserId,
          baseLookId: mockBaseLookId,
          garmentId: mockGarmentId
        })
      );
    });

    test('should validate base look exists', async () => {
      mockSupabase.single.mockResolvedValueOnce({
        data: null,
        error: { message: 'Base look not found' }
      });

      await expect(
        tryOnService.createTryOnRender(mockUserId, mockTryOnData)
      ).rejects.toThrow('Base look not found');
    });

    test('should validate garment compatibility', async () => {
      // Mock garment data
      mockSupabase.single.mockResolvedValueOnce({
        data: { id: mockBaseLookId },
        error: null
      }).mockResolvedValueOnce({
        data: {
          id: mockGarmentId,
          category: 'unsupported_category'
        },
        error: null
      });

      tryOnService.validateGarmentCompatibility = jest.fn().mockReturnValue(false);

      await expect(
        tryOnService.createTryOnRender(mockUserId, mockTryOnData)
      ).rejects.toThrow('Garment is not compatible with this base look');
    });

    test('should handle queue system errors', async () => {
      queueManager.addTryOnJob.mockRejectedValue(new Error('Queue system unavailable'));

      await expect(
        tryOnService.createTryOnRender(mockUserId, mockTryOnData)
      ).rejects.toThrow('Failed to queue try-on job');
    });

    test('should apply user subscription limits', async () => {
      // Mock user with basic subscription
      const mockUser = {
        subscription_plan: 'basic',
        render_credits: 0 // No credits left
      };

      tryOnService.checkUserRenderLimits = jest.fn().mockResolvedValue({
        canRender: false,
        reason: 'Insufficient render credits'
      });

      await expect(
        tryOnService.createTryOnRender(mockUserId, mockTryOnData)
      ).rejects.toThrow('Insufficient render credits');
    });
  });

  describe('getRenderStatus', () => {
    test('should return render status successfully', async () => {
      const mockRender = {
        id: 'render-123',
        status: 'completed',
        result_url: 'https://storage.com/result.jpg',
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString()
      };

      mockSupabase.single.mockResolvedValue({
        data: mockRender,
        error: null
      });

      const result = await tryOnService.getRenderStatus('render-123');

      expect(result).toEqual(mockRender);
      expect(mockSupabase.from).toHaveBeenCalledWith('renders');
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'render-123');
    });

    test('should handle render not found', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'Render not found' }
      });

      await expect(
        tryOnService.getRenderStatus('nonexistent-render')
      ).rejects.toThrow('Render not found');
    });

    test('should return processing status for queued renders', async () => {
      const mockRender = {
        id: 'render-123',
        status: 'processing',
        progress: 45
      };

      mockSupabase.single.mockResolvedValue({
        data: mockRender,
        error: null
      });

      queueManager.getTryOnStatus.mockResolvedValue({
        status: 'processing',
        progress: 45,
        estimatedTimeRemaining: 30
      });

      const result = await tryOnService.getRenderStatus('render-123');

      expect(result).toHaveProperty('status', 'processing');
      expect(result).toHaveProperty('progress', 45);
      expect(result).toHaveProperty('estimatedTimeRemaining', 30);
    });
  });

  describe('analyzeBaseLookImage', () => {
    test('should analyze image with pose detection', async () => {
      const mockAnalysis = {
        pose: {
          keypoints: [
            { name: 'nose', x: 512, y: 200, confidence: 0.95 }
          ],
          boundingBox: { x: 300, y: 150, width: 424, height: 600 }
        },
        bodyMeasurements: {
          height: 175,
          shoulderWidth: 45
        },
        imageQuality: 85
      };

      geminiIntegration.analyzePose.mockResolvedValue(mockAnalysis);

      const result = await tryOnService.analyzeBaseLookImage(mockImageBuffer);

      expect(result).toHaveProperty('poseData');
      expect(result).toHaveProperty('metadata');
      expect(result.poseData.keypoints).toEqual(mockAnalysis.pose.keypoints);
      expect(geminiIntegration.analyzePose).toHaveBeenCalledWith(mockImageBuffer);
    });

    test('should handle analysis failures', async () => {
      geminiIntegration.analyzePose.mockRejectedValue(new Error('Analysis failed'));

      await expect(
        tryOnService.analyzeBaseLookImage(mockImageBuffer)
      ).rejects.toThrow('Pose analysis failed');
    });

    test('should validate minimum pose confidence', async () => {
      const mockAnalysis = {
        pose: {
          keypoints: [
            { name: 'nose', x: 512, y: 200, confidence: 0.1 } // Very low confidence
          ]
        }
      };

      geminiIntegration.analyzePose.mockResolvedValue(mockAnalysis);

      await expect(
        tryOnService.analyzeBaseLookImage(mockImageBuffer)
      ).rejects.toThrow('Pose detection confidence too low');
    });
  });

  describe('generateImageVariants', () => {
    test('should generate all required image variants', async () => {
      const result = await tryOnService.generateImageVariants(mockImageBuffer, 'base-look-id');

      expect(result).toHaveProperty('original');
      expect(result).toHaveProperty('processed');
      expect(result).toHaveProperty('thumbnail');
      expect(result).toHaveProperty('mask');
      
      expect(imageProcessor.optimizeForAI).toHaveBeenCalled();
      expect(imageProcessor.generateThumbnail).toHaveBeenCalled();
    });

    test('should handle variant generation failures', async () => {
      imageProcessor.optimizeForAI.mockRejectedValue(new Error('Optimization failed'));

      await expect(
        tryOnService.generateImageVariants(mockImageBuffer, 'base-look-id')
      ).rejects.toThrow('Failed to generate image variants');
    });

    test('should apply different optimization settings for variants', async () => {
      await tryOnService.generateImageVariants(mockImageBuffer, 'base-look-id');

      expect(imageProcessor.optimizeForAI).toHaveBeenCalledWith(
        mockImageBuffer,
        expect.objectContaining({
          maxWidth: 1024,
          maxHeight: 1024,
          quality: 95
        })
      );

      expect(imageProcessor.generateThumbnail).toHaveBeenCalledWith(
        mockImageBuffer,
        expect.objectContaining({
          size: 256
        })
      );
    });
  });

  describe('storeBaseLookImages', () => {
    test('should upload all image variants to storage', async () => {
      const mockVariants = {
        original: Buffer.from('original'),
        processed: Buffer.from('processed'),
        thumbnail: Buffer.from('thumbnail'),
        mask: Buffer.from('mask')
      };

      const mockUrls = {
        original: 'https://storage.com/original.jpg',
        processed: 'https://storage.com/processed.jpg',
        thumbnail: 'https://storage.com/thumbnail.jpg',
        mask: 'https://storage.com/mask.png'
      };

      mockSupabase.storage.upload.mockResolvedValue({
        data: { path: 'uploaded-path' },
        error: null
      });

      mockSupabase.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.com/test.jpg' }
      });

      const result = await tryOnService.storeBaseLookImages(mockVariants, 'test-path');

      expect(mockSupabase.storage.upload).toHaveBeenCalledTimes(4);
      expect(mockSupabase.storage.getPublicUrl).toHaveBeenCalledTimes(4);
      expect(result).toHaveProperty('original');
      expect(result).toHaveProperty('processed');
      expect(result).toHaveProperty('thumbnail');
      expect(result).toHaveProperty('mask');
    });

    test('should handle storage upload failures', async () => {
      const mockVariants = {
        original: Buffer.from('original')
      };

      mockSupabase.storage.upload.mockResolvedValue({
        data: null,
        error: { message: 'Upload failed' }
      });

      await expect(
        tryOnService.storeBaseLookImages(mockVariants, 'test-path')
      ).rejects.toThrow('Failed to upload images');
    });
  });

  describe('extractBodyMeasurements', () => {
    test('should extract body measurements from pose data', () => {
      const mockPoseData = {
        keypoints: [
          { name: 'left_shoulder', x: 400, y: 350, confidence: 0.9 },
          { name: 'right_shoulder', x: 624, y: 350, confidence: 0.9 },
          { name: 'left_hip', x: 450, y: 600, confidence: 0.8 },
          { name: 'right_hip', x: 574, y: 600, confidence: 0.8 }
        ]
      };

      const mockMetadata = {
        width: 1024,
        height: 768
      };

      const result = tryOnService.extractBodyMeasurements(mockPoseData, mockMetadata);

      expect(result).toHaveProperty('shoulderWidth');
      expect(result).toHaveProperty('torsoLength');
      expect(result).toHaveProperty('hipWidth');
      expect(typeof result.shoulderWidth).toBe('number');
      expect(result.shoulderWidth).toBeGreaterThan(0);
    });

    test('should handle missing keypoints gracefully', () => {
      const mockPoseData = {
        keypoints: [
          { name: 'nose', x: 512, y: 200, confidence: 0.95 }
          // Missing shoulder and hip points
        ]
      };

      const result = tryOnService.extractBodyMeasurements(mockPoseData, {});

      expect(result).toHaveProperty('shoulderWidth', 0);
      expect(result).toHaveProperty('hipWidth', 0);
    });
  });

  describe('validateGarmentCompatibility', () => {
    test('should validate compatible garment types', () => {
      const mockBaseLook = {
        pose_keypoints: [{ name: 'nose', x: 512, y: 200 }],
        body_measurements: { shoulderWidth: 45 }
      };

      const mockGarment = {
        category: 'shirt',
        subcategory: 't-shirt',
        fit_type: 'regular'
      };

      const result = tryOnService.validateGarmentCompatibility(mockBaseLook, mockGarment);

      expect(result).toBe(true);
    });

    test('should reject incompatible garment types', () => {
      const mockBaseLook = {
        pose_keypoints: [{ name: 'nose', x: 512, y: 200 }]
      };

      const mockGarment = {
        category: 'hat', // Not supported for body try-on
        subcategory: 'baseball_cap'
      };

      const result = tryOnService.validateGarmentCompatibility(mockBaseLook, mockGarment);

      expect(result).toBe(false);
    });

    test('should validate size compatibility', () => {
      const mockBaseLook = {
        body_measurements: { shoulderWidth: 50 } // Large shoulders
      };

      const mockGarment = {
        category: 'shirt',
        size_data: {
          shoulder_width: 35, // Too small
          fit_tolerance: 5
        }
      };

      const result = tryOnService.validateGarmentCompatibility(mockBaseLook, mockGarment);

      expect(result).toBe(false);
    });
  });

  describe('checkUserRenderLimits', () => {
    test('should allow render for premium user', async () => {
      const mockUser = {
        subscription_plan: 'premium',
        render_credits: 100
      };

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      const result = await tryOnService.checkUserRenderLimits(mockUserId);

      expect(result.canRender).toBe(true);
      expect(result).not.toHaveProperty('reason');
    });

    test('should reject render for user without credits', async () => {
      const mockUser = {
        subscription_plan: 'basic',
        render_credits: 0
      };

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      const result = await tryOnService.checkUserRenderLimits(mockUserId);

      expect(result.canRender).toBe(false);
      expect(result.reason).toContain('credits');
    });

    test('should apply daily limits for free users', async () => {
      const mockUser = {
        subscription_plan: 'free',
        render_credits: 10
      };

      // Mock recent renders count
      mockSupabase.single.mockResolvedValueOnce({
        data: mockUser,
        error: null
      });

      mockSupabase.single.mockResolvedValueOnce({
        data: [
          { id: '1' }, { id: '2' }, { id: '3' } // 3 renders today (limit is 2 for free)
        ],
        error: null
      });

      const result = await tryOnService.checkUserRenderLimits(mockUserId);

      expect(result.canRender).toBe(false);
      expect(result.reason).toContain('daily limit');
    });
  });

  describe('Error Handling', () => {
    test('should handle Supabase connection errors', async () => {
      mockSupabase.from.mockImplementation(() => {
        throw new Error('Connection failed');
      });

      await expect(
        tryOnService.processBaseLook(mockUserId, mockImageBuffer)
      ).rejects.toThrow('Connection failed');
    });

    test('should handle image processing errors', async () => {
      imageProcessor.assessImageQuality.mockRejectedValue(new Error('Processing failed'));

      tryOnService.analyzeBaseLookImage = jest.fn().mockRejectedValue(new Error('Analysis failed'));

      await expect(
        tryOnService.processBaseLook(mockUserId, mockImageBuffer)
      ).rejects.toThrow('Analysis failed');
    });

    test('should handle storage quota exceeded', async () => {
      mockSupabase.storage.upload.mockResolvedValue({
        data: null,
        error: { message: 'Storage quota exceeded', code: 'storage_quota_exceeded' }
      });

      const mockVariants = {
        original: Buffer.from('original')
      };

      await expect(
        tryOnService.storeBaseLookImages(mockVariants, 'test-path')
      ).rejects.toThrow('Storage quota exceeded');
    });
  });

  describe('Performance Tests', () => {
    test('should handle concurrent base look processing', async () => {
      const promises = Array(5).fill().map((_, i) => 
        tryOnService.processBaseLook(`user-${i}`, mockImageBuffer)
      );

      // Mock successful processing for all
      mockSupabase.single.mockResolvedValue({ data: [], error: null });
      mockSupabase.insert.mockResolvedValue({ data: [{ id: 'test' }], error: null });
      
      tryOnService.analyzeBaseLookImage = jest.fn().mockResolvedValue({
        poseData: { keypoints: [{ name: 'nose', x: 512, y: 200 }] },
        metadata: { width: 1024, height: 768 }
      });
      tryOnService.generateImageVariants = jest.fn().mockResolvedValue({
        original: mockImageBuffer, processed: mockImageBuffer,
        thumbnail: mockImageBuffer, mask: mockImageBuffer
      });
      tryOnService.storeBaseLookImages = jest.fn().mockResolvedValue({
        original: 'url1', processed: 'url2', thumbnail: 'url3', mask: 'url4'
      });
      tryOnService.extractBodyMeasurements = jest.fn().mockReturnValue({});
      tryOnService.createSegmentationMask = jest.fn().mockResolvedValue('mask');
      tryOnService.calculateImageQuality = jest.fn().mockReturnValue(85);

      const results = await Promise.all(promises);

      expect(results).toHaveLength(5);
      expect(results.every(result => result.id)).toBe(true);
    });

    test('should timeout on long-running operations', async () => {
      // Mock a very slow operation
      geminiIntegration.analyzePose.mockImplementation(() => 
        new Promise(resolve => setTimeout(resolve, 60000)) // 1 minute delay
      );

      await expect(
        Promise.race([
          tryOnService.analyzeBaseLookImage(mockImageBuffer),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Timeout')), 30000)
          )
        ])
      ).rejects.toThrow('Timeout');
    }, 35000);
  });
});