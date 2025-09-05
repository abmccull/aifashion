/**
 * Comprehensive test suite for Try-On Routes
 * Tests virtual try-on API endpoints and error handling
 */

// Jest globals are available by default
const request = require('supertest');
const express = require('express');
const tryOnRoutes = require('../../../routes/tryOn');

// Mock dependencies
jest.mock('../../../services/tryOnService');
jest.mock('../../../middleware/auth');
jest.mock('../../../middleware/validation');
jest.mock('../../../middleware/rateLimit');
jest.mock('../../../utils/logger');
jest.mock('multer');
jest.mock('../../../config/environment', () => ({
  NODE_ENV: 'test',
  SUPABASE: {
    URL: 'test-supabase-url',
    SERVICE_KEY: 'test-service-key'
  },
  MONITORING: {
    LOG_LEVEL: 'error',
    LOG_FILE_PATH: './logs/test.log'
  }
}));
jest.mock('@supabase/supabase-js');
jest.mock('../../../middleware/errorHandler');

const TryOnService = require('../../../services/tryOnService');
const authMiddleware = require('../../../middleware/auth');
const ValidationMiddleware = require('../../../middleware/validation');
const rateLimitMiddleware = require('../../../middleware/rateLimit');
const logger = require('../../../utils/logger');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');
const { asyncHandler, ValidationError } = require('../../../middleware/errorHandler');

// Mock Supabase client
const mockSupabase = {
  from: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  single: jest.fn(),
  storage: {
    from: jest.fn().mockReturnThis(),
    upload: jest.fn(),
    getPublicUrl: jest.fn()
  }
};
createClient.mockReturnValue(mockSupabase);

// Mock error handler
asyncHandler.mockImplementation(fn => fn);
ValidationError.mockImplementation(function(message) {
  this.message = message;
  this.statusCode = 400;
});

describe('Try-On Routes', () => {
  let app;
  let mockTryOnService;
  let mockUser;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    
    // Mock TryOnService
    mockTryOnService = {
      processBaseLook: jest.fn(),
      createTryOnRender: jest.fn(),
      getRenderStatus: jest.fn(),
      getUserBaseLooks: jest.fn(),
      deleteBaseLook: jest.fn(),
      updateBaseLook: jest.fn()
    };
    TryOnService.mockImplementation(() => mockTryOnService);

    // Mock middleware
    authMiddleware.authenticateToken = jest.fn((req, res, next) => {
      req.user = mockUser;
      next();
    });
    authMiddleware.requireSubscription = jest.fn(() => (req, res, next) => next());
    ValidationMiddleware.handleValidationResult = jest.fn((req, res, next) => next());
    ValidationMiddleware.validateImageFile = jest.fn((req, res, next) => next());
    ValidationMiddleware.validateRenderRequest = jest.fn(() => []);
    rateLimitMiddleware.createRateLimit = jest.fn(() => (req, res, next) => next());

    // Mock multer
    const mockMulter = {
      single: jest.fn(() => (req, res, next) => {
        req.file = {
          buffer: Buffer.from('fake-image'),
          originalname: 'test-image.jpg',
          mimetype: 'image/jpeg',
          size: 1024
        };
        next();
      })
    };
    multer.mockReturnValue(mockMulter);

    app.use('/try-on', tryOnRoutes);
    
    mockUser = {
      id: 'user-123',
      email: 'test@example.com',
      subscription_plan: 'premium',
      render_credits: 100
    };
    
    jest.clearAllMocks();
  });

  describe('POST /try-on/base-looks', () => {
    test('should upload and process base look successfully', async () => {
      const mockResult = {
        id: 'base-look-123',
        user_id: 'user-123',
        original_image_url: 'https://storage.com/original.jpg',
        processed_image_url: 'https://storage.com/processed.jpg',
        thumbnail_url: 'https://storage.com/thumbnail.jpg',
        pose_keypoints: [{ name: 'nose', x: 512, y: 200 }],
        body_measurements: { shoulderWidth: 45 },
        quality_score: 85,
        created_at: new Date().toISOString()
      };

      mockTryOnService.processBaseLook.mockResolvedValue(mockResult);

      const response = await request(app)
        .post('/try-on/base-looks')
        .attach('image', Buffer.from('fake-image'), 'test.jpg')
        .field('name', 'My Base Look')
        .field('description', 'Test base look');

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('baseLook');
      expect(response.body.baseLook.id).toBe('base-look-123');
      
      expect(mockTryOnService.processBaseLook).toHaveBeenCalledWith(
        'user-123',
        expect.any(Buffer),
        expect.objectContaining({
          originalName: 'test.jpg',
          name: 'My Base Look',
          description: 'Test base look'
        })
      );
    });

    test('should handle missing image file', async () => {
      // Mock multer to not provide file
      multer.mockReturnValue({
        single: jest.fn(() => (req, res, next) => next())
      });

      const response = await request(app)
        .post('/try-on/base-looks')
        .send({ name: 'Test Look' });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Image file is required');
    });

    test('should handle base look processing errors', async () => {
      mockTryOnService.processBaseLook.mockRejectedValue(
        new Error('Unable to detect a person in the image')
      );

      const response = await request(app)
        .post('/try-on/base-looks')
        .attach('image', Buffer.from('fake-image'), 'test.jpg');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Unable to detect a person');
    });

    test('should handle maximum base looks limit', async () => {
      mockTryOnService.processBaseLook.mockRejectedValue(
        new Error('Maximum base looks limit reached (10)')
      );

      const response = await request(app)
        .post('/try-on/base-looks')
        .attach('image', Buffer.from('fake-image'), 'test.jpg');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Maximum base looks limit');
    });

    test('should validate subscription for premium features', async () => {
      mockUser.subscription_plan = 'basic';
      
      authMiddleware.requireSubscription = jest.fn(() => (req, res, next) => {
        const error = new Error('Premium subscription required');
        error.status = 403;
        next(error);
      });

      const response = await request(app)
        .post('/try-on/base-looks')
        .attach('image', Buffer.from('fake-image'), 'test.jpg');

      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty('error');
    });

    test('should log base look creation events', async () => {
      const mockResult = {
        id: 'base-look-123',
        quality_score: 85
      };

      mockTryOnService.processBaseLook.mockResolvedValue(mockResult);

      await request(app)
        .post('/try-on/base-looks')
        .attach('image', Buffer.from('fake-image'), 'test.jpg');

      expect(logger.info).toHaveBeenCalledWith(
        'Base look created successfully',
        expect.objectContaining({
          userId: 'user-123',
          baseLookId: 'base-look-123',
          qualityScore: 85
        })
      );
    });
  });

  describe('GET /try-on/base-looks', () => {
    test('should return user base looks', async () => {
      const mockBaseLooks = [
        {
          id: 'base-look-1',
          name: 'Look 1',
          thumbnail_url: 'https://storage.com/thumb1.jpg',
          created_at: new Date().toISOString()
        },
        {
          id: 'base-look-2',
          name: 'Look 2',
          thumbnail_url: 'https://storage.com/thumb2.jpg',
          created_at: new Date().toISOString()
        }
      ];

      mockTryOnService.getUserBaseLooks.mockResolvedValue(mockBaseLooks);

      const response = await request(app)
        .get('/try-on/base-looks');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('baseLooks');
      expect(response.body.baseLooks).toHaveLength(2);
      
      expect(mockTryOnService.getUserBaseLooks).toHaveBeenCalledWith('user-123');
    });

    test('should handle empty base looks list', async () => {
      mockTryOnService.getUserBaseLooks.mockResolvedValue([]);

      const response = await request(app)
        .get('/try-on/base-looks');

      expect(response.status).toBe(200);
      expect(response.body.baseLooks).toHaveLength(0);
    });

    test('should apply pagination', async () => {
      const mockBaseLooks = Array(5).fill().map((_, i) => ({
        id: `base-look-${i}`,
        name: `Look ${i}`
      }));

      mockTryOnService.getUserBaseLooks.mockResolvedValue(mockBaseLooks);

      const response = await request(app)
        .get('/try-on/base-looks')
        .query({ page: 1, limit: 3 });

      expect(response.status).toBe(200);
      expect(mockTryOnService.getUserBaseLooks).toHaveBeenCalledWith(
        'user-123',
        expect.objectContaining({
          offset: 0,
          limit: 3
        })
      );
    });
  });

  describe('GET /try-on/base-looks/:id', () => {
    test('should return specific base look', async () => {
      const mockBaseLook = {
        id: 'base-look-123',
        name: 'My Look',
        original_image_url: 'https://storage.com/original.jpg',
        processed_image_url: 'https://storage.com/processed.jpg',
        pose_keypoints: [{ name: 'nose', x: 512, y: 200 }],
        body_measurements: { shoulderWidth: 45 },
        quality_score: 85
      };

      mockTryOnService.getBaseLook = jest.fn().mockResolvedValue(mockBaseLook);

      const response = await request(app)
        .get('/try-on/base-looks/base-look-123');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('baseLook');
      expect(response.body.baseLook.id).toBe('base-look-123');
    });

    test('should handle base look not found', async () => {
      mockTryOnService.getBaseLook = jest.fn().mockResolvedValue(null);

      const response = await request(app)
        .get('/try-on/base-looks/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Base look not found');
    });

    test('should check ownership', async () => {
      const mockBaseLook = {
        id: 'base-look-123',
        user_id: 'different-user' // Different user
      };

      mockTryOnService.getBaseLook = jest.fn().mockResolvedValue(mockBaseLook);

      const response = await request(app)
        .get('/try-on/base-looks/base-look-123');

      expect(response.status).toBe(403);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Access denied');
    });
  });

  describe('DELETE /try-on/base-looks/:id', () => {
    test('should delete base look successfully', async () => {
      mockTryOnService.deleteBaseLook.mockResolvedValue({
        success: true,
        deletedId: 'base-look-123'
      });

      const response = await request(app)
        .delete('/try-on/base-looks/base-look-123');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message', 'Base look deleted successfully');
      
      expect(mockTryOnService.deleteBaseLook).toHaveBeenCalledWith(
        'user-123',
        'base-look-123'
      );
    });

    test('should handle deletion errors', async () => {
      mockTryOnService.deleteBaseLook.mockRejectedValue(
        new Error('Cannot delete base look with active renders')
      );

      const response = await request(app)
        .delete('/try-on/base-looks/base-look-123');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Cannot delete base look');
    });
  });

  describe('POST /try-on/renders', () => {
    test('should create try-on render successfully', async () => {
      const renderData = {
        baseLookId: 'base-look-123',
        garmentId: 'garment-456',
        style: 'realistic',
        quality: 'high'
      };

      const mockRender = {
        id: 'render-789',
        status: 'queued',
        created_at: new Date().toISOString(),
        estimated_completion: new Date(Date.now() + 300000).toISOString() // 5 minutes
      };

      mockTryOnService.createTryOnRender.mockResolvedValue(mockRender);

      const response = await request(app)
        .post('/try-on/renders')
        .send(renderData);

      expect(response.status).toBe(202);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('render');
      expect(response.body.render.id).toBe('render-789');
      expect(response.body.render.status).toBe('queued');
      
      expect(mockTryOnService.createTryOnRender).toHaveBeenCalledWith(
        'user-123',
        renderData
      );
    });

    test('should handle insufficient render credits', async () => {
      mockTryOnService.createTryOnRender.mockRejectedValue(
        new Error('Insufficient render credits')
      );

      const renderData = {
        baseLookId: 'base-look-123',
        garmentId: 'garment-456'
      };

      const response = await request(app)
        .post('/try-on/renders')
        .send(renderData);

      expect(response.status).toBe(402);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Insufficient render credits');
    });

    test('should handle garment compatibility errors', async () => {
      mockTryOnService.createTryOnRender.mockRejectedValue(
        new Error('Garment is not compatible with this base look')
      );

      const renderData = {
        baseLookId: 'base-look-123',
        garmentId: 'garment-456'
      };

      const response = await request(app)
        .post('/try-on/renders')
        .send(renderData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('not compatible');
    });

    test('should validate render request data', async () => {
      ValidationMiddleware.validateRenderRequest = jest.fn(() => [
        {
          withMessage: jest.fn().mockReturnValue({
            isUUID: jest.fn().mockImplementation(() => {
              const error = new Error('Invalid base look ID');
              error.status = 400;
              throw error;
            })
          })
        }
      ]);

      const response = await request(app)
        .post('/try-on/renders')
        .send({
          baseLookId: 'invalid-id',
          garmentId: 'garment-456'
        });

      expect(response.status).toBe(400);
    });

    test('should apply rate limiting', async () => {
      rateLimitMiddleware.createRateLimit = jest.fn(() => (req, res, next) => {
        res.status(429).json({
          error: 'Too many render requests',
          retryAfter: 60
        });
      });

      const response = await request(app)
        .post('/try-on/renders')
        .send({
          baseLookId: 'base-look-123',
          garmentId: 'garment-456'
        });

      expect(response.status).toBe(429);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('GET /try-on/renders/:id', () => {
    test('should return render status', async () => {
      const mockRender = {
        id: 'render-123',
        status: 'completed',
        result_url: 'https://storage.com/result.jpg',
        thumbnail_url: 'https://storage.com/thumb.jpg',
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        processing_time_seconds: 45
      };

      mockTryOnService.getRenderStatus.mockResolvedValue(mockRender);

      const response = await request(app)
        .get('/try-on/renders/render-123');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('render');
      expect(response.body.render.status).toBe('completed');
      expect(response.body.render.result_url).toBeDefined();
    });

    test('should return processing status with progress', async () => {
      const mockRender = {
        id: 'render-123',
        status: 'processing',
        progress: 65,
        estimated_time_remaining: 30,
        current_step: 'Applying garment'
      };

      mockTryOnService.getRenderStatus.mockResolvedValue(mockRender);

      const response = await request(app)
        .get('/try-on/renders/render-123');

      expect(response.status).toBe(200);
      expect(response.body.render.progress).toBe(65);
      expect(response.body.render.estimated_time_remaining).toBe(30);
    });

    test('should handle failed renders', async () => {
      const mockRender = {
        id: 'render-123',
        status: 'failed',
        error_message: 'Processing failed due to insufficient image quality',
        failed_at: new Date().toISOString()
      };

      mockTryOnService.getRenderStatus.mockResolvedValue(mockRender);

      const response = await request(app)
        .get('/try-on/renders/render-123');

      expect(response.status).toBe(200);
      expect(response.body.render.status).toBe('failed');
      expect(response.body.render.error_message).toBeDefined();
    });

    test('should handle render not found', async () => {
      mockTryOnService.getRenderStatus.mockRejectedValue(
        new Error('Render not found')
      );

      const response = await request(app)
        .get('/try-on/renders/nonexistent');

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Render not found');
    });
  });

  describe('GET /try-on/renders', () => {
    test('should return user renders with pagination', async () => {
      const mockRenders = [
        {
          id: 'render-1',
          status: 'completed',
          result_url: 'https://storage.com/result1.jpg',
          created_at: new Date().toISOString()
        },
        {
          id: 'render-2',
          status: 'processing',
          progress: 50,
          created_at: new Date().toISOString()
        }
      ];

      mockTryOnService.getUserRenders = jest.fn().mockResolvedValue({
        renders: mockRenders,
        total: 15,
        page: 1,
        limit: 10
      });

      const response = await request(app)
        .get('/try-on/renders')
        .query({ page: 1, limit: 10 });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('renders');
      expect(response.body).toHaveProperty('pagination');
      expect(response.body.renders).toHaveLength(2);
      expect(response.body.pagination.total).toBe(15);
    });

    test('should filter renders by status', async () => {
      mockTryOnService.getUserRenders = jest.fn().mockResolvedValue({
        renders: [],
        total: 0
      });

      const response = await request(app)
        .get('/try-on/renders')
        .query({ status: 'completed' });

      expect(response.status).toBe(200);
      expect(mockTryOnService.getUserRenders).toHaveBeenCalledWith(
        'user-123',
        expect.objectContaining({
          status: 'completed'
        })
      );
    });

    test('should sort renders by creation date', async () => {
      const response = await request(app)
        .get('/try-on/renders')
        .query({ sortBy: 'created_at', sortOrder: 'desc' });

      expect(response.status).toBe(200);
      expect(mockTryOnService.getUserRenders).toHaveBeenCalledWith(
        'user-123',
        expect.objectContaining({
          sortBy: 'created_at',
          sortOrder: 'desc'
        })
      );
    });
  });

  describe('DELETE /try-on/renders/:id', () => {
    test('should delete render successfully', async () => {
      mockTryOnService.deleteRender = jest.fn().mockResolvedValue({
        success: true,
        deletedId: 'render-123'
      });

      const response = await request(app)
        .delete('/try-on/renders/render-123');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message', 'Render deleted successfully');
    });

    test('should handle deletion of processing render', async () => {
      mockTryOnService.deleteRender.mockRejectedValue(
        new Error('Cannot delete render that is currently processing')
      );

      const response = await request(app)
        .delete('/try-on/renders/render-123');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /try-on/renders/:id/retry', () => {
    test('should retry failed render', async () => {
      const mockRetryResult = {
        id: 'render-124',
        status: 'queued',
        retried_from: 'render-123'
      };

      mockTryOnService.retryRender = jest.fn().mockResolvedValue(mockRetryResult);

      const response = await request(app)
        .post('/try-on/renders/render-123/retry');

      expect(response.status).toBe(202);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('render');
      expect(response.body.render.retried_from).toBe('render-123');
    });

    test('should handle retry of non-failed render', async () => {
      mockTryOnService.retryRender.mockRejectedValue(
        new Error('Only failed renders can be retried')
      );

      const response = await request(app)
        .post('/try-on/renders/render-123/retry');

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Error Handling and Edge Cases', () => {
    test('should handle service unavailable errors', async () => {
      mockTryOnService.createTryOnRender.mockRejectedValue(
        new Error('Try-on service temporarily unavailable')
      );

      const response = await request(app)
        .post('/try-on/renders')
        .send({
          baseLookId: 'base-look-123',
          garmentId: 'garment-456'
        });

      expect(response.status).toBe(503);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('temporarily unavailable');
    });

    test('should handle malformed request bodies', async () => {
      const response = await request(app)
        .post('/try-on/renders')
        .send('invalid json');

      expect(response.status).toBe(400);
    });

    test('should handle large file uploads gracefully', async () => {
      const largeBuffer = Buffer.alloc(20 * 1024 * 1024); // 20MB
      
      multer.mockReturnValue({
        single: jest.fn(() => (req, res, next) => {
          const error = new Error('File too large');
          error.code = 'LIMIT_FILE_SIZE';
          next(error);
        })
      });

      const response = await request(app)
        .post('/try-on/base-looks')
        .attach('image', largeBuffer, 'large.jpg');

      expect(response.status).toBe(413);
      expect(response.body).toHaveProperty('error');
    });

    test('should handle concurrent render creation', async () => {
      // Simulate rate limiting for concurrent requests
      let callCount = 0;
      mockTryOnService.createTryOnRender.mockImplementation(() => {
        callCount++;
        if (callCount > 3) {
          throw new Error('Too many concurrent renders');
        }
        return Promise.resolve({ id: `render-${callCount}`, status: 'queued' });
      });

      const promises = Array(5).fill().map(() =>
        request(app)
          .post('/try-on/renders')
          .send({
            baseLookId: 'base-look-123',
            garmentId: 'garment-456'
          })
      );

      const results = await Promise.allSettled(promises);
      
      const successful = results.filter(r => r.status === 'fulfilled' && r.value.status < 400);
      const failed = results.filter(r => r.status === 'fulfilled' && r.value.status >= 400);
      
      expect(successful.length).toBe(3);
      expect(failed.length).toBe(2);
    });
  });

  describe('Authentication and Authorization', () => {
    test('should require authentication for all endpoints', async () => {
      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        const error = new Error('No token provided');
        error.status = 401;
        next(error);
      });

      const endpoints = [
        { method: 'get', path: '/try-on/base-looks' },
        { method: 'post', path: '/try-on/base-looks' },
        { method: 'post', path: '/try-on/renders' },
        { method: 'get', path: '/try-on/renders/test-id' }
      ];

      for (const endpoint of endpoints) {
        const response = await request(app)[endpoint.method](endpoint.path);
        expect(response.status).toBe(401);
      }
    });

    test('should check resource ownership', async () => {
      // Mock different user accessing resource
      const differentUser = { id: 'different-user', email: 'other@example.com' };
      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = differentUser;
        next();
      });

      mockTryOnService.getRenderStatus.mockResolvedValue({
        id: 'render-123',
        user_id: 'user-123' // Original user
      });

      const response = await request(app)
        .get('/try-on/renders/render-123');

      expect(response.status).toBe(403);
    });
  });
});