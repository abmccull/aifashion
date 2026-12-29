/**
 * Unit tests for Auth Middleware
 * Tests authentication, authorization, role checking, and subscription validation
 */

// No need to import jest - it's globally available
const authMiddleware = require('../../../middleware/auth');
const { AuthenticationError, AuthorizationError } = require('../../../middleware/errorHandler');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

// Mock dependencies
jest.mock('jsonwebtoken');
jest.mock('@supabase/supabase-js');
jest.mock('../../../config/environment', () => ({
  NODE_ENV: 'test',
  JWT: { SECRET: 'test-secret-12345678901234567890123456789012' },
  SUPABASE: {
    URL: 'test-supabase-url',
    SERVICE_KEY: 'test-service-key'
  },
  SECURITY: {
    SESSION_SECRET: 'test-session-secret-for-testing-purposes-only'
  },
  MONITORING: {
    LOG_LEVEL: 'error',
    LOG_FILE_PATH: './logs/test.log'
  }
}));
jest.mock('../../../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  logSecurity: jest.fn()
}));
jest.mock('../../../security', () => ({
  tokenManager: {
    verifyToken: jest.fn(),
    generateToken: jest.fn()
  },
  auditLogger: {
    logSecurityEvent: jest.fn()
  }
}));
jest.mock('../../../middleware/errorHandler');

// Mock Supabase client
const mockSupabase = {
  from: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  single: jest.fn()
};

createClient.mockReturnValue(mockSupabase);

describe('Auth Middleware', () => {
  let mockReq, mockRes, mockNext, mockUser;

  beforeEach(() => {
    mockReq = {
      headers: {},
      query: {},
      ip: '127.0.0.1',
      get: jest.fn().mockReturnValue('test-user-agent'),
      originalUrl: '/test',
      params: {}
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      set: jest.fn()
    };
    mockNext = jest.fn();
    
    // Mock user data
    mockUser = {
      id: 'test-user-id',
      email: 'test@example.com',
      is_active: true,
      role: 'user',
      roles: ['user'],
      subscription_status: 'active',
      subscription_plan: 'basic'
    };
    
    jest.clearAllMocks();
  });

  describe('extractToken', () => {
    it('should extract token from Authorization header', () => {
      mockReq.headers.authorization = 'Bearer test-token';
      const token = authMiddleware.extractToken(mockReq);
      expect(token).toBe('test-token');
    });

    it('should extract token from query params only for websocket upgrades', () => {
      mockReq.query.token = 'query-token';
      mockReq.headers.upgrade = 'websocket';
      const token = authMiddleware.extractToken(mockReq);
      expect(token).toBe('query-token');
    });

    it('should ignore query param tokens on ordinary HTTP requests', () => {
      mockReq.query.token = 'query-token';
      const token = authMiddleware.extractToken(mockReq);
      expect(token).toBeNull();
    });

    it('should prioritize Authorization header over query params', () => {
      mockReq.headers.authorization = 'Bearer header-token';
      mockReq.query.token = 'query-token';
      const token = authMiddleware.extractToken(mockReq);
      expect(token).toBe('header-token');
    });

    it('should handle malformed Authorization header', () => {
      mockReq.headers.authorization = 'Malformed header';
      const token = authMiddleware.extractToken(mockReq);
      expect(token).toBeNull();
    });

    it('should return null if no token found', () => {
      const token = authMiddleware.extractToken(mockReq);
      expect(token).toBeNull();
    });
  });

  describe('verifyToken', () => {
    it('should verify valid JWT token', async () => {
      const mockDecoded = { userId: 'test-user', exp: Date.now() / 1000 + 3600 };
      jwt.verify.mockReturnValue(mockDecoded);

      const result = await authMiddleware.verifyToken('valid-token');
      expect(result).toEqual(mockDecoded);
      expect(jwt.verify).toHaveBeenCalledWith('valid-token', 'test-secret');
    });

    it('should throw AuthenticationError for expired token', async () => {
      jwt.verify.mockImplementation(() => {
        const error = new Error('Token expired');
        error.name = 'TokenExpiredError';
        throw error;
      });

      await expect(authMiddleware.verifyToken('expired-token'))
        .rejects.toThrow(AuthenticationError);
      await expect(authMiddleware.verifyToken('expired-token'))
        .rejects.toThrow('Token expired');
    });

    it('should throw AuthenticationError for invalid token', async () => {
      jwt.verify.mockImplementation(() => {
        const error = new Error('Invalid token');
        error.name = 'JsonWebTokenError';
        throw error;
      });

      await expect(authMiddleware.verifyToken('invalid-token'))
        .rejects.toThrow(AuthenticationError);
      await expect(authMiddleware.verifyToken('invalid-token'))
        .rejects.toThrow('Invalid token');
    });

    it('should throw AuthenticationError for general JWT error', async () => {
      jwt.verify.mockImplementation(() => {
        throw new Error('Some JWT error');
      });

      await expect(authMiddleware.verifyToken('bad-token'))
        .rejects.toThrow(AuthenticationError);
      await expect(authMiddleware.verifyToken('bad-token'))
        .rejects.toThrow('Token verification failed');
    });
  });

  describe('getUserFromSupabase', () => {
    it('should fetch user successfully', async () => {
      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      const result = await authMiddleware.getUserFromSupabase('test-user-id');
      
      expect(mockSupabase.from).toHaveBeenCalledWith('users');
      expect(mockSupabase.select).toHaveBeenCalledWith('*');
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'test-user-id');
      expect(result).toEqual(mockUser);
    });

    it('should return null when user not found', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: new Error('User not found')
      });

      const result = await authMiddleware.getUserFromSupabase('nonexistent-user');
      expect(result).toBeNull();
    });

    it('should handle database errors gracefully', async () => {
      mockSupabase.single.mockRejectedValue(new Error('Database connection failed'));

      const result = await authMiddleware.getUserFromSupabase('test-user-id');
      expect(result).toBeNull();
    });
  });

  describe('authenticateToken', () => {
    beforeEach(() => {
      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });
    });

    it('should authenticate valid request with token', async () => {
      mockReq.headers.authorization = 'Bearer valid-token';
      jwt.verify.mockReturnValue({ userId: 'test-user-id' });

      await authMiddleware.authenticateToken(mockReq, mockRes, mockNext);

      expect(mockReq.user).toEqual(mockUser);
      expect(mockReq.token).toBe('valid-token');
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should handle token with sub field instead of userId', async () => {
      mockReq.headers.authorization = 'Bearer valid-token';
      jwt.verify.mockReturnValue({ sub: 'test-user-id' });

      await authMiddleware.authenticateToken(mockReq, mockRes, mockNext);

      expect(mockReq.user).toEqual(mockUser);
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should reject request without token', async () => {
      await authMiddleware.authenticateToken(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
      expect(mockNext.mock.calls[0][0].message).toBe('No token provided');
    });

    it('should reject request for inactive user', async () => {
      mockReq.headers.authorization = 'Bearer valid-token';
      jwt.verify.mockReturnValue({ userId: 'test-user-id' });
      
      const inactiveUser = { ...mockUser, is_active: false };
      mockSupabase.single.mockResolvedValue({
        data: inactiveUser,
        error: null
      });

      await authMiddleware.authenticateToken(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
      expect(mockNext.mock.calls[0][0].message).toBe('Account deactivated');
    });

    it('should reject request when user not found', async () => {
      mockReq.headers.authorization = 'Bearer valid-token';
      jwt.verify.mockReturnValue({ userId: 'nonexistent-user' });
      
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: new Error('User not found')
      });

      await authMiddleware.authenticateToken(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
      expect(mockNext.mock.calls[0][0].message).toBe('User not found');
    });

    it('should log security events on authentication failure', async () => {
      const logger = require('../../../utils/logger');
      
      await authMiddleware.authenticateToken(mockReq, mockRes, mockNext);

      expect(logger.logSecurity).toHaveBeenCalledWith('Authentication failed', {
        ip: '127.0.0.1',
        userAgent: 'test-user-agent',
        url: '/test',
        error: 'No token provided'
      });
    });

    it('should log successful authentication', async () => {
      const logger = require('../../../utils/logger');
      mockReq.headers.authorization = 'Bearer valid-token';
      jwt.verify.mockReturnValue({ userId: 'test-user-id' });

      await authMiddleware.authenticateToken(mockReq, mockRes, mockNext);

      expect(logger.info).toHaveBeenCalledWith('User authenticated', {
        userId: 'test-user-id',
        email: 'test@example.com',
        ip: '127.0.0.1'
      });
    });
  });

  describe('optionalAuth', () => {
    it('should add user to request if valid token provided', async () => {
      mockReq.headers.authorization = 'Bearer valid-token';
      jwt.verify.mockReturnValue({ userId: 'test-user-id' });
      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      await authMiddleware.optionalAuth(mockReq, mockRes, mockNext);

      expect(mockReq.user).toEqual(mockUser);
      expect(mockReq.token).toBe('valid-token');
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should proceed without user if no token provided', async () => {
      await authMiddleware.optionalAuth(mockReq, mockRes, mockNext);

      expect(mockReq.user).toBeUndefined();
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should proceed without user if invalid token provided', async () => {
      const logger = require('../../../utils/logger');
      mockReq.headers.authorization = 'Bearer invalid-token';
      jwt.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await authMiddleware.optionalAuth(mockReq, mockRes, mockNext);

      expect(mockReq.user).toBeUndefined();
      expect(mockNext).toHaveBeenCalledWith();
      expect(logger.warn).toHaveBeenCalledWith('Optional auth failed', {
        error: 'Token verification failed',
        ip: '127.0.0.1'
      });
    });

    it('should proceed without user if user is inactive', async () => {
      mockReq.headers.authorization = 'Bearer valid-token';
      jwt.verify.mockReturnValue({ userId: 'test-user-id' });
      mockSupabase.single.mockResolvedValue({
        data: { ...mockUser, is_active: false },
        error: null
      });

      await authMiddleware.optionalAuth(mockReq, mockRes, mockNext);

      expect(mockReq.user).toBeUndefined();
      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('requireRole', () => {
    it('should allow access for user with required role (string role)', () => {
      mockReq.user = { ...mockUser, role: 'admin' };
      const middleware = authMiddleware.requireRole('admin');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should allow access for user with required role (array roles)', () => {
      mockReq.user = { ...mockUser, roles: ['user', 'admin'] };
      const middleware = authMiddleware.requireRole('admin');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should allow access for user with any of multiple required roles', () => {
      mockReq.user = { ...mockUser, role: 'moderator' };
      const middleware = authMiddleware.requireRole(['admin', 'moderator']);

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should deny access for user without required role', () => {
      const logger = require('../../../utils/logger');
      mockReq.user = { ...mockUser, role: 'user' };
      const middleware = authMiddleware.requireRole('admin');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthorizationError));
      expect(logger.logSecurity).toHaveBeenCalledWith('Authorization failed', {
        userId: 'test-user-id',
        requiredRoles: ['admin'],
        userRoles: ['user'],
        ip: '127.0.0.1',
        url: '/test'
      });
    });

    it('should deny access for unauthenticated user', () => {
      mockReq.user = null;
      const middleware = authMiddleware.requireRole('admin');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
    });
  });

  describe('requireSubscription', () => {
    it('should allow access for user with active subscription', () => {
      mockReq.user = { ...mockUser, subscription_status: 'active' };
      const middleware = authMiddleware.requireSubscription();

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should deny access for user without active subscription', () => {
      mockReq.user = { ...mockUser, subscription_status: 'inactive' };
      const middleware = authMiddleware.requireSubscription();

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthorizationError));
      expect(mockNext.mock.calls[0][0].message).toBe('Active subscription required');
    });

    it('should deny access for user with null subscription status', () => {
      mockReq.user = { ...mockUser, subscription_status: null };
      const middleware = authMiddleware.requireSubscription();

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthorizationError));
    });

    it('should check specific subscription plan', () => {
      mockReq.user = { 
        ...mockUser, 
        subscription_status: 'active', 
        subscription_plan: 'premium' 
      };
      const middleware = authMiddleware.requireSubscription('premium');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should deny access for user with wrong subscription plan', () => {
      mockReq.user = { 
        ...mockUser, 
        subscription_status: 'active', 
        subscription_plan: 'basic' 
      };
      const middleware = authMiddleware.requireSubscription('premium');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthorizationError));
      expect(mockNext.mock.calls[0][0].message).toBe('premium subscription required');
    });

    it('should deny access for unauthenticated user', () => {
      mockReq.user = null;
      const middleware = authMiddleware.requireSubscription();

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
    });
  });

  describe('userRateLimit', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2024-01-01T00:00:00.000Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should allow requests under the limit', () => {
      mockReq.user = mockUser;
      const middleware = authMiddleware.userRateLimit({ max: 5, windowMs: 60000 });

      // Make 3 requests - should all pass
      for (let i = 0; i < 3; i++) {
        middleware(mockReq, mockRes, mockNext);
        expect(mockNext).toHaveBeenCalledWith();
        mockNext.mockClear();
      }
    });

    it('should block requests over the limit', () => {
      const logger = require('../../../utils/logger');
      mockReq.user = mockUser;
      const middleware = authMiddleware.userRateLimit({ max: 2, windowMs: 60000 });

      // First 2 requests should pass
      middleware(mockReq, mockRes, mockNext);
      middleware(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledTimes(2);

      // Third request should be blocked
      middleware(mockReq, mockRes, mockNext);
      expect(mockRes.status).toHaveBeenCalledWith(429);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
        resetTime: expect.any(String)
      });
      expect(logger.logSecurity).toHaveBeenCalledWith('Rate limit exceeded', expect.any(Object));
    });

    it('should set rate limit headers', () => {
      mockReq.user = mockUser;
      const middleware = authMiddleware.userRateLimit({ max: 10 });

      middleware(mockReq, mockRes, mockNext);

      expect(mockRes.set).toHaveBeenCalledWith({
        'X-RateLimit-Limit': 10,
        'X-RateLimit-Remaining': 9,
        'X-RateLimit-Reset': expect.any(String)
      });
    });

    it('should use custom key generator', () => {
      const customKeyGen = jest.fn().mockReturnValue('custom-key');
      const middleware = authMiddleware.userRateLimit({ 
        keyGenerator: customKeyGen 
      });

      middleware(mockReq, mockRes, mockNext);

      expect(customKeyGen).toHaveBeenCalledWith(mockReq);
    });

    it('should reset window after time expires', () => {
      mockReq.user = mockUser;
      const middleware = authMiddleware.userRateLimit({ max: 1, windowMs: 1000 });

      // First request should pass
      middleware(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith();
      mockNext.mockClear();

      // Second request should be blocked
      middleware(mockReq, mockRes, mockNext);
      expect(mockRes.status).toHaveBeenCalledWith(429);

      // Advance time past window
      jest.advanceTimersByTime(2000);

      // Third request should pass (window reset)
      middleware(mockReq, mockRes, mockNext);
      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('requireOwnership', () => {
    beforeEach(() => {
      mockReq.user = mockUser;
      mockReq.params = { id: 'resource-123' };
    });

    it('should store ownership check data when no table specified', () => {
      const middleware = authMiddleware.requireOwnership('id', 'user_id');

      middleware(mockReq, mockRes, mockNext);

      expect(mockReq.ownershipCheck).toEqual({
        resourceId: 'resource-123',
        userId: 'test-user-id',
        userIdField: 'user_id'
      });
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should validate ownership with database check', async () => {
      mockSupabase.single.mockResolvedValue({
        data: { user_id: 'test-user-id' },
        error: null
      });

      const middleware = authMiddleware.requireOwnership('id', 'user_id', 'resources');

      await middleware(mockReq, mockRes, mockNext);

      expect(mockSupabase.from).toHaveBeenCalledWith('resources');
      expect(mockSupabase.select).toHaveBeenCalledWith('user_id');
      expect(mockSupabase.eq).toHaveBeenCalledWith('id', 'resource-123');
      expect(mockNext).toHaveBeenCalledWith();
    });

    it('should deny access when resource not found', async () => {
      mockSupabase.single.mockResolvedValue({
        data: null,
        error: new Error('Not found')
      });

      const middleware = authMiddleware.requireOwnership('id', 'user_id', 'resources');

      await middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthorizationError));
      expect(mockNext.mock.calls[0][0].message).toBe('Resource not found');
    });

    it('should deny access when user does not own resource', async () => {
      const logger = require('../../../utils/logger');
      mockSupabase.single.mockResolvedValue({
        data: { user_id: 'different-user-id' },
        error: null
      });

      const middleware = authMiddleware.requireOwnership('id', 'user_id', 'resources');

      await middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthorizationError));
      expect(mockNext.mock.calls[0][0].message).toBe('Access denied');
      expect(logger.logSecurity).toHaveBeenCalledWith('Ownership check failed', {
        userId: 'test-user-id',
        resourceId: 'resource-123',
        tableName: 'resources',
        ip: '127.0.0.1',
        url: '/test'
      });
    });

    it('should deny access for unauthenticated user', async () => {
      mockReq.user = null;
      const middleware = authMiddleware.requireOwnership();

      await middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
    });

    it('should handle database errors gracefully', async () => {
      mockSupabase.single.mockRejectedValue(new Error('Database error'));

      const middleware = authMiddleware.requireOwnership('id', 'user_id', 'resources');

      await middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(AuthorizationError));
      expect(mockNext.mock.calls[0][0].message).toBe('Access validation failed');
    });
  });

  describe('legacy exports', () => {
    it('should export required as authenticateToken', () => {
      expect(authMiddleware.required).toBe(authMiddleware.authenticateToken);
    });

    it('should export optional as optionalAuth', () => {
      expect(authMiddleware.optional).toBe(authMiddleware.optionalAuth);
    });
  });
});