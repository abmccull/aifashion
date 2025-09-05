/**
 * Comprehensive test suite for Auth Routes
 * Tests all authentication endpoints and error cases
 */

// Jest globals are available by default
const request = require('supertest');
const express = require('express');
const authRoutes = require('../../../routes/auth');

// Mock dependencies
jest.mock('@supabase/supabase-js');
jest.mock('bcrypt');
jest.mock('jsonwebtoken');
jest.mock('../../../middleware/auth');
jest.mock('../../../middleware/validation');
jest.mock('../../../middleware/rateLimit');
jest.mock('../../../utils/logger');
jest.mock('../../../config/environment', () => ({
  NODE_ENV: 'test',
  JWT: { 
    SECRET: 'test-secret-12345678901234567890123456789012',
    EXPIRES_IN: '24h',
    REFRESH_EXPIRES_IN: '7d'
  },
  SUPABASE: {
    URL: 'test-supabase-url',
    SERVICE_KEY: 'test-service-key'
  },
  MONITORING: {
    LOG_LEVEL: 'error',
    LOG_FILE_PATH: './logs/test.log'
  },
  SECURITY: {
    BCRYPT_ROUNDS: 12
  }
}));

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');
const authMiddleware = require('../../../middleware/auth');
const ValidationMiddleware = require('../../../middleware/validation');
const rateLimitMiddleware = require('../../../middleware/rateLimit');
const logger = require('../../../utils/logger');

// Mock Supabase client
const mockSupabase = {
  from: jest.fn().mockReturnThis(),
  select: jest.fn().mockReturnThis(),
  insert: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  single: jest.fn(),
  auth: {
    signUp: jest.fn(),
    signInWithPassword: jest.fn(),
    signOut: jest.fn(),
    resetPasswordForEmail: jest.fn(),
    updateUser: jest.fn()
  }
};

createClient.mockReturnValue(mockSupabase);

describe('Auth Routes', () => {
  let app;
  let mockUser;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    
    // Mock middleware
    authMiddleware.authenticateToken = jest.fn((req, res, next) => next());
    authMiddleware.optionalAuth = jest.fn((req, res, next) => next());
    ValidationMiddleware.handleValidationResult = jest.fn((req, res, next) => next());
    ValidationMiddleware.validateEmail = jest.fn(() => []);
    ValidationMiddleware.validatePassword = jest.fn(() => []);
    rateLimitMiddleware.createRateLimit = jest.fn(() => (req, res, next) => next());
    
    app.use('/auth', authRoutes);
    
    mockUser = {
      id: 'test-user-id',
      email: 'test@example.com',
      password_hash: 'hashed-password',
      is_active: true,
      role: 'user',
      subscription_status: 'active',
      email_verified: true,
      created_at: new Date().toISOString()
    };
    
    jest.clearAllMocks();
  });

  describe('POST /auth/signup', () => {
    test('should register new user successfully', async () => {
      const signupData = {
        email: 'newuser@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe'
      };

      bcrypt.hash = jest.fn().mockResolvedValue('hashed-password');
      jwt.sign = jest.fn().mockReturnValue('test-token');
      
      mockSupabase.auth.signUp.mockResolvedValue({
        data: {
          user: { id: 'new-user-id', email: signupData.email },
          session: { access_token: 'supabase-token' }
        },
        error: null
      });

      mockSupabase.insert.mockResolvedValue({
        data: [{ ...mockUser, id: 'new-user-id', email: signupData.email }],
        error: null
      });

      const response = await request(app)
        .post('/auth/signup')
        .send(signupData);

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('token');
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toBe(signupData.email);
      
      expect(bcrypt.hash).toHaveBeenCalledWith(signupData.password, 12);
      expect(mockSupabase.auth.signUp).toHaveBeenCalledWith({
        email: signupData.email,
        password: signupData.password
      });
    });

    test('should handle duplicate email error', async () => {
      const signupData = {
        email: 'existing@example.com',
        password: 'Password123!'
      };

      mockSupabase.auth.signUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'User already registered', code: 'signup_email_already_in_use' }
      });

      const response = await request(app)
        .post('/auth/signup')
        .send(signupData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('already registered');
    });

    test('should handle weak password', async () => {
      const signupData = {
        email: 'test@example.com',
        password: '123' // Weak password
      };

      mockSupabase.auth.signUp.mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Password should be at least 6 characters', code: 'signup_password_too_short' }
      });

      const response = await request(app)
        .post('/auth/signup')
        .send(signupData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
    });

    test('should handle server errors during signup', async () => {
      const signupData = {
        email: 'test@example.com',
        password: 'Password123!'
      };

      bcrypt.hash = jest.fn().mockRejectedValue(new Error('Hashing failed'));

      const response = await request(app)
        .post('/auth/signup')
        .send(signupData);

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /auth/signin', () => {
    test('should sign in user successfully', async () => {
      const signinData = {
        email: 'test@example.com',
        password: 'Password123!'
      };

      bcrypt.compare = jest.fn().mockResolvedValue(true);
      jwt.sign = jest.fn()
        .mockReturnValueOnce('access-token')
        .mockReturnValueOnce('refresh-token');

      mockSupabase.from.mockReturnThis();
      mockSupabase.select.mockReturnThis();
      mockSupabase.eq.mockReturnThis();
      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      // Mock update last login
      mockSupabase.update.mockResolvedValue({
        data: [mockUser],
        error: null
      });

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('token');
      expect(response.body).toHaveProperty('refreshToken');
      expect(response.body).toHaveProperty('user');
      
      expect(bcrypt.compare).toHaveBeenCalledWith(signinData.password, mockUser.password_hash);
      expect(jwt.sign).toHaveBeenCalledTimes(2); // Access token and refresh token
    });

    test('should reject invalid credentials', async () => {
      const signinData = {
        email: 'test@example.com',
        password: 'WrongPassword'
      };

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      bcrypt.compare = jest.fn().mockResolvedValue(false);

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Invalid credentials');
    });

    test('should reject inactive user', async () => {
      const signinData = {
        email: 'test@example.com',
        password: 'Password123!'
      };

      const inactiveUser = { ...mockUser, is_active: false };
      mockSupabase.single.mockResolvedValue({
        data: inactiveUser,
        error: null
      });

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Account deactivated');
    });

    test('should handle user not found', async () => {
      const signinData = {
        email: 'nonexistent@example.com',
        password: 'Password123!'
      };

      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'No rows returned', code: 'PGRST116' }
      });

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Invalid credentials');
    });
  });

  describe('POST /auth/refresh', () => {
    test('should refresh access token with valid refresh token', async () => {
      const refreshData = {
        refreshToken: 'valid-refresh-token'
      };

      jwt.verify = jest.fn().mockReturnValue({
        userId: mockUser.id,
        type: 'refresh'
      });

      jwt.sign = jest.fn().mockReturnValue('new-access-token');

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      const response = await request(app)
        .post('/auth/refresh')
        .send(refreshData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('token', 'new-access-token');
      
      expect(jwt.verify).toHaveBeenCalledWith(refreshData.refreshToken, 'test-secret');
    });

    test('should reject invalid refresh token', async () => {
      const refreshData = {
        refreshToken: 'invalid-refresh-token'
      };

      jwt.verify = jest.fn().mockImplementation(() => {
        throw new Error('Invalid token');
      });

      const response = await request(app)
        .post('/auth/refresh')
        .send(refreshData);

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Invalid refresh token');
    });

    test('should reject access token used as refresh token', async () => {
      const refreshData = {
        refreshToken: 'access-token-not-refresh'
      };

      jwt.verify = jest.fn().mockReturnValue({
        userId: mockUser.id,
        type: 'access' // Wrong type
      });

      const response = await request(app)
        .post('/auth/refresh')
        .send(refreshData);

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Invalid token type');
    });
  });

  describe('POST /auth/logout', () => {
    test('should logout user successfully', async () => {
      const mockReq = {
        user: mockUser,
        token: 'current-token'
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockReq.user;
        req.token = mockReq.token;
        next();
      });

      mockSupabase.auth.signOut.mockResolvedValue({
        error: null
      });

      const response = await request(app)
        .post('/auth/logout')
        .set('Authorization', 'Bearer current-token');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message', 'Logged out successfully');
    });

    test('should handle logout without authentication', async () => {
      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        const error = new Error('No token provided');
        error.status = 401;
        next(error);
      });

      const response = await request(app)
        .post('/auth/logout');

      expect(response.status).toBe(401);
    });
  });

  describe('POST /auth/forgot-password', () => {
    test('should send password reset email', async () => {
      const forgotData = {
        email: 'test@example.com'
      };

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      mockSupabase.auth.resetPasswordForEmail.mockResolvedValue({
        data: {},
        error: null
      });

      const response = await request(app)
        .post('/auth/forgot-password')
        .send(forgotData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message');
      expect(response.body.message).toContain('password reset email');
      
      expect(mockSupabase.auth.resetPasswordForEmail).toHaveBeenCalledWith(
        forgotData.email,
        expect.objectContaining({
          redirectTo: expect.stringContaining('/reset-password')
        })
      );
    });

    test('should handle non-existent email gracefully', async () => {
      const forgotData = {
        email: 'nonexistent@example.com'
      };

      mockSupabase.single.mockResolvedValue({
        data: null,
        error: { message: 'No rows returned' }
      });

      const response = await request(app)
        .post('/auth/forgot-password')
        .send(forgotData);

      // Should still return success to prevent email enumeration
      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body.message).toContain('If the email exists');
    });
  });

  describe('POST /auth/reset-password', () => {
    test('should reset password with valid token', async () => {
      const resetData = {
        token: 'valid-reset-token',
        password: 'NewPassword123!'
      };

      jwt.verify = jest.fn().mockReturnValue({
        userId: mockUser.id,
        type: 'reset'
      });

      bcrypt.hash = jest.fn().mockResolvedValue('new-hashed-password');

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      mockSupabase.update.mockResolvedValue({
        data: [{ ...mockUser, password_hash: 'new-hashed-password' }],
        error: null
      });

      const response = await request(app)
        .post('/auth/reset-password')
        .send(resetData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message', 'Password reset successfully');
      
      expect(bcrypt.hash).toHaveBeenCalledWith(resetData.password, 12);
      expect(mockSupabase.update).toHaveBeenCalled();
    });

    test('should reject invalid reset token', async () => {
      const resetData = {
        token: 'invalid-reset-token',
        password: 'NewPassword123!'
      };

      jwt.verify = jest.fn().mockImplementation(() => {
        throw new Error('Invalid token');
      });

      const response = await request(app)
        .post('/auth/reset-password')
        .send(resetData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Invalid or expired reset token');
    });

    test('should reject expired reset token', async () => {
      const resetData = {
        token: 'expired-reset-token',
        password: 'NewPassword123!'
      };

      jwt.verify = jest.fn().mockImplementation(() => {
        const error = new Error('Token expired');
        error.name = 'TokenExpiredError';
        throw error;
      });

      const response = await request(app)
        .post('/auth/reset-password')
        .send(resetData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Reset token has expired');
    });
  });

  describe('GET /auth/me', () => {
    test('should return current user profile', async () => {
      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer valid-token');

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.email).toBe(mockUser.email);
      expect(response.body.user).not.toHaveProperty('password_hash');
    });

    test('should handle unauthenticated request', async () => {
      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        const error = new Error('No token provided');
        error.status = 401;
        next(error);
      });

      const response = await request(app)
        .get('/auth/me');

      expect(response.status).toBe(401);
    });
  });

  describe('PUT /auth/me', () => {
    test('should update user profile', async () => {
      const updateData = {
        firstName: 'John',
        lastName: 'Updated',
        preferences: {
          theme: 'dark',
          notifications: true
        }
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      const updatedUser = {
        ...mockUser,
        first_name: updateData.firstName,
        last_name: updateData.lastName,
        preferences: updateData.preferences
      };

      mockSupabase.update.mockResolvedValue({
        data: [updatedUser],
        error: null
      });

      const response = await request(app)
        .put('/auth/me')
        .set('Authorization', 'Bearer valid-token')
        .send(updateData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('user');
      expect(response.body.user.first_name).toBe(updateData.firstName);
    });

    test('should handle profile update errors', async () => {
      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      mockSupabase.update.mockResolvedValue({
        data: null,
        error: { message: 'Update failed', code: 'update_error' }
      });

      const response = await request(app)
        .put('/auth/me')
        .set('Authorization', 'Bearer valid-token')
        .send({ firstName: 'Test' });

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });

  describe('POST /auth/change-password', () => {
    test('should change password with valid current password', async () => {
      const changeData = {
        currentPassword: 'OldPassword123!',
        newPassword: 'NewPassword123!'
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      bcrypt.compare = jest.fn().mockResolvedValue(true);
      bcrypt.hash = jest.fn().mockResolvedValue('new-hashed-password');

      mockSupabase.update.mockResolvedValue({
        data: [{ ...mockUser, password_hash: 'new-hashed-password' }],
        error: null
      });

      const response = await request(app)
        .post('/auth/change-password')
        .set('Authorization', 'Bearer valid-token')
        .send(changeData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message', 'Password changed successfully');
      
      expect(bcrypt.compare).toHaveBeenCalledWith(changeData.currentPassword, mockUser.password_hash);
      expect(bcrypt.hash).toHaveBeenCalledWith(changeData.newPassword, 12);
    });

    test('should reject invalid current password', async () => {
      const changeData = {
        currentPassword: 'WrongPassword',
        newPassword: 'NewPassword123!'
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      bcrypt.compare = jest.fn().mockResolvedValue(false);

      const response = await request(app)
        .post('/auth/change-password')
        .set('Authorization', 'Bearer valid-token')
        .send(changeData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Current password is incorrect');
    });

    test('should reject weak new password', async () => {
      const changeData = {
        currentPassword: 'OldPassword123!',
        newPassword: '123' // Too weak
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      // Mock validation middleware to reject weak password
      ValidationMiddleware.validatePassword = jest.fn(() => [
        {
          withMessage: jest.fn().mockReturnValue({
            matches: jest.fn().mockImplementation(() => {
              const error = new Error('Password too weak');
              error.status = 400;
              throw error;
            })
          })
        }
      ]);

      const response = await request(app)
        .post('/auth/change-password')
        .set('Authorization', 'Bearer valid-token')
        .send(changeData);

      expect(response.status).toBe(400);
    });
  });

  describe('DELETE /auth/me', () => {
    test('should delete user account', async () => {
      const deleteData = {
        password: 'Password123!',
        confirmDeletion: true
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      bcrypt.compare = jest.fn().mockResolvedValue(true);

      // Mock soft delete by setting is_active to false
      mockSupabase.update.mockResolvedValue({
        data: [{ ...mockUser, is_active: false, deleted_at: new Date() }],
        error: null
      });

      mockSupabase.auth.signOut.mockResolvedValue({ error: null });

      const response = await request(app)
        .delete('/auth/me')
        .set('Authorization', 'Bearer valid-token')
        .send(deleteData);

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('message', 'Account deleted successfully');
      
      expect(bcrypt.compare).toHaveBeenCalledWith(deleteData.password, mockUser.password_hash);
    });

    test('should reject account deletion without password confirmation', async () => {
      const deleteData = {
        password: 'WrongPassword',
        confirmDeletion: true
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      bcrypt.compare = jest.fn().mockResolvedValue(false);

      const response = await request(app)
        .delete('/auth/me')
        .set('Authorization', 'Bearer valid-token')
        .send(deleteData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Invalid password');
    });

    test('should reject account deletion without confirmation', async () => {
      const deleteData = {
        password: 'Password123!',
        confirmDeletion: false
      };

      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = mockUser;
        next();
      });

      const response = await request(app)
        .delete('/auth/me')
        .set('Authorization', 'Bearer valid-token')
        .send(deleteData);

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty('error');
      expect(response.body.error).toContain('Account deletion must be confirmed');
    });
  });

  describe('Rate Limiting and Security', () => {
    test('should apply rate limiting to auth endpoints', () => {
      expect(rateLimitMiddleware.createRateLimit).toHaveBeenCalled();
    });

    test('should log security events', async () => {
      const signinData = {
        email: 'test@example.com',
        password: 'WrongPassword'
      };

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      bcrypt.compare = jest.fn().mockResolvedValue(false);

      await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(logger.logSecurity).toHaveBeenCalledWith(
        'Failed login attempt',
        expect.objectContaining({
          email: signinData.email,
          ip: expect.any(String)
        })
      );
    });

    test('should sanitize user data in responses', async () => {
      authMiddleware.authenticateToken = jest.fn((req, res, next) => {
        req.user = { ...mockUser, password_hash: 'secret-hash' };
        next();
      });

      const response = await request(app)
        .get('/auth/me')
        .set('Authorization', 'Bearer valid-token');

      expect(response.body.user).not.toHaveProperty('password_hash');
      expect(response.body.user).toHaveProperty('email');
    });
  });

  describe('Error Handling', () => {
    test('should handle database connection errors', async () => {
      const signinData = {
        email: 'test@example.com',
        password: 'Password123!'
      };

      mockSupabase.single.mockRejectedValue(new Error('Database connection failed'));

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
      expect(logger.error).toHaveBeenCalledWith(
        'Database error during signin:',
        expect.any(Error)
      );
    });

    test('should handle JWT signing errors', async () => {
      const signinData = {
        email: 'test@example.com',
        password: 'Password123!'
      };

      bcrypt.compare = jest.fn().mockResolvedValue(true);
      jwt.sign = jest.fn().mockImplementation(() => {
        throw new Error('JWT signing failed');
      });

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });

    test('should handle bcrypt errors gracefully', async () => {
      const signinData = {
        email: 'test@example.com',
        password: 'Password123!'
      };

      mockSupabase.single.mockResolvedValue({
        data: mockUser,
        error: null
      });

      bcrypt.compare = jest.fn().mockRejectedValue(new Error('Bcrypt failed'));

      const response = await request(app)
        .post('/auth/signin')
        .send(signinData);

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty('error');
    });
  });
});