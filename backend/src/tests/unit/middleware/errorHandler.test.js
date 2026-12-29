/**
 * Focused test suite for Error Handler Middleware
 * Tests error handling, custom error classes, and middleware functionality
 */

const { 
  errorHandler, 
  asyncHandler, 
  notFoundHandler,
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  ServiceUnavailableError 
} = require('../../../middleware/errorHandler');

// Mock dependencies
jest.mock('../../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  logError: jest.fn(),
  logSecurity: jest.fn()
}));
jest.mock('../../../config/environment', () => ({
  NODE_ENV: 'test',
  MONITORING: {
    LOG_LEVEL: 'error',
    LOG_FILE_PATH: './logs/test.log'
  }
}));

const logger = require('../../../utils/logger');

describe('Error Handler Middleware', () => {
  let mockReq, mockRes, mockNext;

  beforeEach(() => {
    mockReq = {
      originalUrl: '/test',
      method: 'POST',
      ip: '127.0.0.1',
      get: jest.fn().mockReturnValue('Mozilla/5.0'),
      user: { id: 'user-123' },
      body: { test: 'data' },
      params: { id: '123' },
      query: { filter: 'test' }
    };
    
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    
    mockNext = jest.fn();
    
    jest.clearAllMocks();
    logger.logError = jest.fn();
  });

  describe('Custom Error Classes', () => {
    test('AppError should create error with statusCode and code', () => {
      const error = new AppError('Test error', 400, 'TEST_ERROR');
      
      expect(error.message).toBe('Test error');
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('TEST_ERROR');
      expect(error.isOperational).toBe(true);
    });

    test('ValidationError should extend AppError with 400 status', () => {
      const errors = [{ field: 'email', message: 'Invalid email' }];
      const error = new ValidationError('Validation failed', errors);
      
      expect(error.message).toBe('Validation failed');
      expect(error.statusCode).toBe(400);
      expect(error.code).toBe('VALIDATION_ERROR');
      expect(error.errors).toEqual(errors);
    });

    test('AuthenticationError should extend AppError with 401 status', () => {
      const error = new AuthenticationError();
      
      expect(error.message).toBe('Authentication required');
      expect(error.statusCode).toBe(401);
      expect(error.code).toBe('AUTHENTICATION_ERROR');
    });

    test('AuthorizationError should extend AppError with 403 status', () => {
      const error = new AuthorizationError('Custom message');
      
      expect(error.message).toBe('Custom message');
      expect(error.statusCode).toBe(403);
      expect(error.code).toBe('AUTHORIZATION_ERROR');
    });

    test('NotFoundError should extend AppError with 404 status', () => {
      const error = new NotFoundError('User');
      
      expect(error.message).toBe('User not found');
      expect(error.statusCode).toBe(404);
      expect(error.code).toBe('NOT_FOUND');
    });

    test('ConflictError should extend AppError with 409 status', () => {
      const error = new ConflictError('Resource exists');
      
      expect(error.message).toBe('Resource exists');
      expect(error.statusCode).toBe(409);
      expect(error.code).toBe('CONFLICT_ERROR');
    });

    test('RateLimitError should extend AppError with 429 status', () => {
      const error = new RateLimitError();
      
      expect(error.message).toBe('Too many requests');
      expect(error.statusCode).toBe(429);
      expect(error.code).toBe('RATE_LIMIT_ERROR');
    });

    test('ServiceUnavailableError should extend AppError with 503 status', () => {
      const error = new ServiceUnavailableError();
      
      expect(error.message).toBe('Service temporarily unavailable');
      expect(error.statusCode).toBe(503);
      expect(error.code).toBe('SERVICE_UNAVAILABLE');
    });
  });

  describe('errorHandler', () => {
    test('should handle ValidationError properly', () => {
      const validationErrors = [
        { field: 'email', message: 'Invalid email' },
        { field: 'password', message: 'Too short' }
      ];
      const error = new ValidationError('Validation failed', validationErrors);

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(logger.logError).toHaveBeenCalledWith(error, expect.objectContaining({
        url: '/test',
        method: 'POST',
        ip: '127.0.0.1',
        userId: 'user-123'
      }));

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        details: validationErrors,
        requestId: expect.any(Number)
      }));
    });

    test('should handle Mongoose CastError', () => {
      const error = {
        name: 'CastError',
        message: 'Cast to ObjectId failed'
      };

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Invalid resource ID format',
        code: 'VALIDATION_ERROR',
        statusCode: 400
      }));
    });

    test('should handle Mongoose duplicate key error', () => {
      const error = {
        code: 11000,
        keyValue: { email: 'test@example.com' },
        message: 'Duplicate key error'
      };

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(409);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Duplicate value for field: email',
        code: 'CONFLICT_ERROR',
        statusCode: 409
      }));
    });

    test('should handle Mongoose validation error', () => {
      const error = {
        name: 'ValidationError',
        errors: {
          email: { path: 'email', message: 'Email is required' },
          name: { path: 'name', message: 'Name is required' }
        },
        message: 'Validation failed'
      };

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        statusCode: 400,
        details: expect.arrayContaining([
          { field: 'email', message: 'Email is required' },
          { field: 'name', message: 'Name is required' }
        ])
      }));
    });

    test('should handle JWT errors', () => {
      const jwtError = {
        name: 'JsonWebTokenError',
        message: 'invalid token'
      };

      errorHandler(jwtError, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Invalid authentication token',
        code: 'AUTHENTICATION_ERROR',
        statusCode: 401
      }));
    });

    test('should handle JWT expired errors', () => {
      const expiredError = {
        name: 'TokenExpiredError',
        message: 'jwt expired'
      };

      errorHandler(expiredError, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Authentication token expired',
        code: 'AUTHENTICATION_ERROR',
        statusCode: 401
      }));
    });

    test('should handle Multer file size error', () => {
      const multerError = {
        code: 'LIMIT_FILE_SIZE',
        message: 'File too large'
      };

      errorHandler(multerError, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'File size too large',
        code: 'VALIDATION_ERROR',
        statusCode: 400
      }));
    });

    test('should handle Axios errors', () => {
      const axiosError = {
        isAxiosError: true,
        response: { status: 500 },
        message: 'Network Error'
      };

      errorHandler(axiosError, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(503);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'External service error',
        code: 'SERVICE_UNAVAILABLE',
        statusCode: 503
      }));
    });

    test('should handle unknown errors as internal server error', () => {
      const unknownError = new Error('Something went wrong');

      errorHandler(unknownError, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Internal server error',
        code: 'INTERNAL_ERROR',
        statusCode: 500
      }));
    });

    test('should include request ID in response', () => {
      mockReq.id = 'request-123';
      const error = new ValidationError('Test error');

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        requestId: 'request-123'
      }));
    });
  });

  describe('asyncHandler', () => {
    test('should handle successful async operations', async () => {
      const asyncFn = async (req, res, next) => {
        res.status(200).json({ success: true });
      };
      
      const wrappedFn = asyncHandler(asyncFn);
      await wrappedFn(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith({ success: true });
      expect(mockNext).not.toHaveBeenCalled();
    });

    test('should catch and forward async errors', async () => {
      const error = new Error('Async error');
      const asyncFn = async () => {
        throw error;
      };
      
      const wrappedFn = asyncHandler(asyncFn);
      await wrappedFn(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });

    test('should handle rejected promises', async () => {
      const error = new ValidationError('Promise rejection');
      const asyncFn = async () => Promise.reject(error);
      
      const wrappedFn = asyncHandler(asyncFn);
      await wrappedFn(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('notFoundHandler', () => {
    test('should create NotFoundError for unmatched routes', () => {
      mockReq.originalUrl = '/api/nonexistent';

      notFoundHandler(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(NotFoundError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe('Route /api/nonexistent not found');
    });
  });

  describe('Error logging', () => {
    test('should log error details with request context', () => {
      const error = new ValidationError('Test error');

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(logger.logError).toHaveBeenCalledWith(error, expect.objectContaining({
        url: '/test',
        method: 'POST',
        ip: '127.0.0.1',
        userAgent: 'Mozilla/5.0',
        userId: 'user-123',
        body: { test: 'data' },
        params: { id: '123' },
        query: { filter: 'test' }
      }));
    });

    test('should handle missing user in request', () => {
      const error = new ValidationError('Test error');
      delete mockReq.user;

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(logger.logError).toHaveBeenCalledWith(error, expect.objectContaining({
        url: '/test',
        method: 'POST',
        ip: '127.0.0.1',
        userId: undefined
      }));
    });
  });

  describe('Edge cases', () => {
    test('should handle error without message', () => {
      const error = new Error();
      error.message = '';

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({
        error: 'Internal server error'
      }));
    });

    test('should handle null error', () => {
      const error = null;

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
    });

    test('should handle error with non-numeric statusCode', () => {
      const error = new Error('Test error');
      error.statusCode = 'invalid';

      errorHandler(error, mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(500);
    });
  });
});