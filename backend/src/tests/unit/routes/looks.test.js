/**
 * Unit tests for looks routes
 * Tests look generation, retrieval, rate limiting, and validation
 */

// No need to import jest - it's globally available
const request = require('supertest');
const express = require('express');
const looksRouter = require('../../../routes/looks');

// Mock dependencies
jest.mock('../../../config/environment', () => ({
  SUPABASE: {
    URL: 'test-supabase-url',
    SERVICE_KEY: 'test-service-key'
  }
}));

jest.mock('@supabase/supabase-js');
jest.mock('../../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn()
}));

jest.mock('../../../middleware/auth', () => ({
  optional: jest.fn((req, res, next) => next()),
  required: jest.fn((req, res, next) => {
    req.user = mockUser;
    next();
  })
}));

jest.mock('../../../services/imageProcessor', () => ({
  processLookImage: jest.fn().mockResolvedValue({
    optimizedBuffer: Buffer.from('optimized-image'),
    thumbnailBuffer: Buffer.from('thumbnail'),
    width: 512,
    height: 512
  })
}));

jest.mock('../../../services/aiPipeline', () => ({
  generateLooks: jest.fn().mockResolvedValue({
    success: true,
    suggestions: []
  })
}));

jest.mock('../../../middleware/errorHandler', () => ({
  asyncHandler: (fn) => fn,
  ValidationError: class ValidationError extends Error {
    constructor(message, errors) {
      super(message);
      this.name = 'ValidationError';
      this.errors = errors;
    }
  },
  RateLimitError: class RateLimitError extends Error {
    constructor(message) {
      super(message);
      this.name = 'RateLimitError';
    }
  }
}));

// Mock Supabase
const mockSupabase = {
  from: jest.fn().mockReturnThis(),
  storage: {
    from: jest.fn().mockReturnThis(),
    upload: jest.fn(),
    getPublicUrl: jest.fn(),
    createSignedUrl: jest.fn()
  },
  select: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  gte: jest.fn().mockReturnThis(),
  order: jest.fn().mockReturnThis(),
  range: jest.fn().mockReturnThis(),
  single: jest.fn(),
  then: jest.fn()
};

const { createClient } = require('@supabase/supabase-js');
createClient.mockReturnValue(mockSupabase);

// Mock user data
const mockUser = {
  id: 'test-user-id',
  email: 'test@example.com',
  subscription_status: 'active'
};

// Mock image file
const mockImageFile = {
  fieldname: 'images',
  originalname: 'test-image.jpg',
  encoding: '7bit',
  mimetype: 'image/jpeg',
  buffer: Buffer.from('fake-image-data'),
  size: 1024
};

describe('Looks Routes', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/v1/looks', looksRouter);
    
    jest.clearAllMocks();
  });

  describe('POST /v1/looks', () => {
    beforeEach(() => {
      // Mock successful Supabase operations
      mockSupabase.storage.upload.mockResolvedValue({
        data: { path: 'looks/test-id/input_1.webp' },
        error: null
      });
      
      mockSupabase.storage.getPublicUrl.mockReturnValue({
        data: { publicUrl: 'https://storage.test/image.webp' }
      });
      
      mockSupabase.single.mockResolvedValue({
        data: {
          id: 'test-look-id',
          status: 'processing',
          style: 'casual',
          occasion: 'everyday',
          created_at: new Date().toISOString()
        },
        error: null
      });
    });

    it('should successfully create a look generation request', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .field('style', 'casual')
        .field('occasion', 'work')
        .field('gender', 'female')
        .expect(201);

      expect(response.body).toMatchObject({
        message: 'Look generation started successfully',
        look: {
          id: 'test-look-id',
          status: 'processing',
          style: 'casual',
          occasion: 'everyday'
        }
      });

      expect(mockSupabase.storage.upload).toHaveBeenCalled();
      expect(mockSupabase.insert).toHaveBeenCalled();
    });

    it('should handle multiple image uploads', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'image1.jpg')
        .attach('images', mockImageFile.buffer, 'image2.jpg')
        .field('style', 'formal')
        .expect(201);

      expect(mockSupabase.storage.upload).toHaveBeenCalledTimes(2);
    });

    it('should validate required images', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .field('style', 'casual')
        .expect(400);

      expect(response.body.error).toBe('At least one image is required');
    });

    it('should validate style field', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .field('style', 'invalid-style')
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate occasion field', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .field('occasion', 'invalid-occasion')
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate colors array format', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .field('colors', 'not-an-array')
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate hex colors', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .send({ colors: ['invalid-color'] })
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate budget range', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .field('budget_range', 'invalid-budget')
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should validate gender field', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .field('gender', 'invalid-gender')
        .expect(400);

      expect(response.body.error).toBe('Validation failed');
    });

    it('should handle image upload errors', async () => {
      mockSupabase.storage.upload.mockResolvedValue({
        data: null,
        error: new Error('Upload failed')
      });

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(500);

      expect(response.body.error).toContain('Image upload failed');
    });

    it('should handle database insertion errors', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: new Error('Database error')
      });

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(500);

      expect(response.body.error).toBe('Failed to create look request');
    });

    it('should handle rate limiting for authenticated users', async () => {
      // Mock rate limit check returning many looks
      mockSupabase.select.mockReturnValueOnce(mockSupabase);
      mockSupabase.eq.mockReturnValueOnce(mockSupabase);
      mockSupabase.gte.mockReturnValueOnce({
        data: new Array(11).fill({ id: 'look-id' }), // Exceed free limit of 10
        error: null
      });

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(429);

      expect(response.body.error).toContain('Daily looks generation limit reached');
    });

    it('should use default values for optional fields', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(201);

      expect(mockSupabase.insert).toHaveBeenCalledWith([
        expect.objectContaining({
          style: 'casual',
          occasion: 'everyday',
          colors: [],
          budget_range: 'medium',
          gender: 'unisex'
        })
      ]);
    });

    it('should process with authenticated user context', async () => {
      require('../../../middleware/auth').optional.mockImplementation((req, res, next) => {
        req.user = mockUser;
        next();
      });

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(201);

      expect(mockSupabase.insert).toHaveBeenCalledWith([
        expect.objectContaining({
          user_id: 'test-user-id'
        })
      ]);
    });
  });

  describe('GET /v1/looks/:id', () => {
    const mockLook = {
      id: 'test-look-id',
      user_id: 'test-user-id',
      status: 'completed',
      style: 'casual',
      occasion: 'work',
      colors: ['#000000'],
      preferences: { fit: 'regular' },
      budget_range: 'medium',
      body_type: 'average',
      gender: 'female',
      created_at: '2024-01-01T10:00:00Z',
      completed_at: '2024-01-01T10:01:00Z',
      result_images: ['looks/test-look-id/result1.jpg'],
      suggestions: [{ id: 1, name: 'Casual Look' }],
      error_message: null
    };

    it('should return a specific look by ID', async () => {
      mockSupabase.single.mockResolvedValue({
        data: mockLook,
        error: null
      });

      mockSupabase.storage.createSignedUrl.mockResolvedValue({
        data: { signedUrl: 'https://storage.test/signed-url.jpg' }
      });

      const response = await request(app)
        .get('/v1/looks/test-look-id')
        .expect(200);

      expect(response.body.look).toMatchObject({
        id: 'test-look-id',
        status: 'completed',
        style: 'casual',
        occasion: 'work',
        resultImages: ['https://storage.test/signed-url.jpg'],
        suggestions: [{ id: 1, name: 'Casual Look' }],
        processingTime: 60
      });
    });

    it('should return 404 for non-existent look', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: new Error('Not found')
      });

      const response = await request(app)
        .get('/v1/looks/nonexistent-id')
        .expect(404);

      expect(response.body).toEqual({
        error: 'Look not found',
        code: 'LOOK_NOT_FOUND'
      });
    });

    it('should deny access to private looks for unauthorized users', async () => {
      const privateLook = { ...mockLook, user_id: 'different-user-id' };
      mockSupabase.single.mockResolvedValue({
        data: privateLook,
        error: null
      });

      // Mock no authenticated user
      require('../../../middleware/auth').optional.mockImplementation((req, res, next) => {
        req.user = null;
        next();
      });

      const response = await request(app)
        .get('/v1/looks/test-look-id')
        .expect(403);

      expect(response.body).toEqual({
        error: 'Access denied',
        code: 'ACCESS_DENIED'
      });
    });

    it('should allow access to own private looks', async () => {
      mockSupabase.single.mockResolvedValue({
        data: mockLook,
        error: null
      });

      require('../../../middleware/auth').optional.mockImplementation((req, res, next) => {
        req.user = { id: 'test-user-id' };
        next();
      });

      const response = await request(app)
        .get('/v1/looks/test-look-id')
        .expect(200);

      expect(response.body.look.id).toBe('test-look-id');
    });

    it('should handle looks without result images', async () => {
      const lookWithoutResults = { ...mockLook, result_images: null };
      mockSupabase.single.mockResolvedValue({
        data: lookWithoutResults,
        error: null
      });

      const response = await request(app)
        .get('/v1/looks/test-look-id')
        .expect(200);

      expect(response.body.look.resultImages).toEqual([]);
    });

    it('should handle processing looks (not completed)', async () => {
      const processingLook = { 
        ...mockLook, 
        status: 'processing', 
        completed_at: null 
      };
      mockSupabase.single.mockResolvedValue({
        data: processingLook,
        error: null
      });

      const response = await request(app)
        .get('/v1/looks/test-look-id')
        .expect(200);

      expect(response.body.look.status).toBe('processing');
      expect(response.body.look.processingTime).toBeNull();
    });
  });

  describe('GET /v1/looks', () => {
    const mockLooks = [
      {
        id: 'look-1',
        status: 'completed',
        style: 'casual',
        occasion: 'work',
        created_at: '2024-01-01T10:00:00Z',
        completed_at: '2024-01-01T10:01:00Z',
        result_images: ['image1.jpg', 'image2.jpg']
      },
      {
        id: 'look-2',
        status: 'processing',
        style: 'formal',
        occasion: 'date',
        created_at: '2024-01-01T09:00:00Z',
        completed_at: null,
        result_images: null
      }
    ];

    beforeEach(() => {
      require('../../../middleware/auth').required.mockImplementation((req, res, next) => {
        req.user = mockUser;
        next();
      });
    });

    it('should return user looks with pagination', async () => {
      mockSupabase.range.mockReturnValue({
        data: mockLooks,
        error: null,
        count: 2
      });

      const response = await request(app)
        .get('/v1/looks')
        .expect(200);

      expect(response.body).toMatchObject({
        looks: [
          {
            id: 'look-1',
            status: 'completed',
            style: 'casual',
            occasion: 'work',
            resultCount: 2,
            processingTime: 60
          },
          {
            id: 'look-2',
            status: 'processing',
            style: 'formal',
            occasion: 'date',
            resultCount: 0,
            processingTime: null
          }
        ],
        pagination: {
          page: 1,
          limit: 20,
          total: 2,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false
        }
      });
    });

    it('should handle pagination parameters', async () => {
      mockSupabase.range.mockReturnValue({
        data: mockLooks.slice(0, 1),
        error: null,
        count: 10
      });

      const response = await request(app)
        .get('/v1/looks?page=2&limit=1')
        .expect(200);

      expect(mockSupabase.range).toHaveBeenCalledWith(1, 1);
      expect(response.body.pagination).toMatchObject({
        page: 2,
        limit: 1,
        total: 10,
        totalPages: 10,
        hasNext: true,
        hasPrevious: true
      });
    });

    it('should filter by status', async () => {
      mockSupabase.eq.mockReturnValueOnce(mockSupabase);
      mockSupabase.range.mockReturnValue({
        data: [mockLooks[0]],
        error: null,
        count: 1
      });

      const response = await request(app)
        .get('/v1/looks?status=completed')
        .expect(200);

      expect(mockSupabase.eq).toHaveBeenCalledWith('status', 'completed');
      expect(response.body.looks).toHaveLength(1);
      expect(response.body.looks[0].status).toBe('completed');
    });

    it('should limit maximum page size', async () => {
      mockSupabase.range.mockReturnValue({
        data: [],
        error: null,
        count: 0
      });

      const response = await request(app)
        .get('/v1/looks?limit=100')
        .expect(200);

      expect(mockSupabase.range).toHaveBeenCalledWith(0, 49); // Max 50 items
    });

    it('should handle database errors', async () => {
      mockSupabase.range.mockReturnValue({
        data: null,
        error: new Error('Database error'),
        count: null
      });

      const response = await request(app)
        .get('/v1/looks')
        .expect(500);

      expect(response.body.error).toBe('Failed to fetch looks');
    });

    it('should return empty array when no looks found', async () => {
      mockSupabase.range.mockReturnValue({
        data: null,
        error: null,
        count: 0
      });

      const response = await request(app)
        .get('/v1/looks')
        .expect(200);

      expect(response.body.looks).toEqual([]);
      expect(response.body.pagination.total).toBe(0);
    });

    it('should require authentication', async () => {
      require('../../../middleware/auth').required.mockImplementation((req, res, next) => {
        return res.status(401).json({ error: 'Authentication required' });
      });

      const response = await request(app)
        .get('/v1/looks')
        .expect(401);

      expect(response.body.error).toBe('Authentication required');
    });
  });

  describe('Rate Limiting', () => {
    it('should check daily limits for free users', async () => {
      // Mock user with no active subscription
      require('../../../middleware/auth').optional.mockImplementation((req, res, next) => {
        req.user = { ...mockUser, subscription_status: 'inactive' };
        next();
      });

      mockSupabase.select.mockReturnValueOnce(mockSupabase);
      mockSupabase.eq.mockReturnValueOnce(mockSupabase);
      mockSupabase.gte.mockReturnValueOnce({
        data: new Array(10).fill({ id: 'look-id' }), // At free limit
        error: null
      });

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(201); // Should still work at limit

      expect(response.body.message).toBe('Look generation started successfully');
    });

    it('should allow higher limits for premium users', async () => {
      mockSupabase.select.mockReturnValueOnce(mockSupabase);
      mockSupabase.eq.mockReturnValueOnce(mockSupabase);
      mockSupabase.gte.mockReturnValueOnce({
        data: new Array(50).fill({ id: 'look-id' }), // Within premium limit
        error: null
      });

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(201);

      expect(response.body.message).toBe('Look generation started successfully');
    });

    it('should handle rate limit check errors gracefully', async () => {
      require('../../../middleware/auth').optional.mockImplementation((req, res, next) => {
        req.user = mockUser;
        next();
      });

      mockSupabase.select.mockReturnValueOnce(mockSupabase);
      mockSupabase.eq.mockReturnValueOnce(mockSupabase);
      mockSupabase.gte.mockReturnValueOnce({
        data: null,
        error: new Error('Database error')
      });

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', mockImageFile.buffer, 'test-image.jpg')
        .expect(201); // Should continue despite rate limit check error

      expect(response.body.message).toBe('Look generation started successfully');
    });
  });

  describe('File Upload Validation', () => {
    it('should accept JPEG images', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', Buffer.from('fake-jpeg'), 'test.jpg')
        .set('Content-Type', 'multipart/form-data')
        .expect(201);

      expect(response.body.message).toBe('Look generation started successfully');
    });

    it('should accept PNG images', async () => {
      const pngFile = {
        ...mockImageFile,
        mimetype: 'image/png',
        originalname: 'test.png'
      };

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', pngFile.buffer, pngFile.originalname)
        .expect(201);

      expect(response.body.message).toBe('Look generation started successfully');
    });

    it('should accept WebP images', async () => {
      const webpFile = {
        ...mockImageFile,
        mimetype: 'image/webp',
        originalname: 'test.webp'
      };

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', webpFile.buffer, webpFile.originalname)
        .expect(201);

      expect(response.body.message).toBe('Look generation started successfully');
    });

    it('should reject unsupported file types', async () => {
      const response = await request(app)
        .post('/v1/looks')
        .attach('images', Buffer.from('fake-gif'), 'test.gif')
        .expect(400);

      expect(response.body.error).toBe('Only JPEG, PNG, and WebP images are allowed');
    });

    it('should enforce file size limits', async () => {
      const largeFile = Buffer.alloc(11 * 1024 * 1024); // 11MB

      const response = await request(app)
        .post('/v1/looks')
        .attach('images', largeFile, 'large.jpg')
        .expect(400);

      expect(response.body.error).toContain('File too large');
    });

    it('should enforce maximum file count', async () => {
      let req = request(app).post('/v1/looks');
      
      // Attach 6 files (exceeds limit of 5)
      for (let i = 0; i < 6; i++) {
        req = req.attach('images', mockImageFile.buffer, `image${i}.jpg`);
      }

      const response = await req.expect(400);
      expect(response.body.error).toContain('Too many files');
    });
  });
});