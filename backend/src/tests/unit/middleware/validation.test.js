/**
 * Comprehensive test suite for ValidationMiddleware
 * Tests all validation methods and edge cases
 */

const ValidationMiddleware = require('../../../middleware/validation');
const { ValidationError } = require('../../../middleware/errorHandler');

// Mock express-validator with proper chaining
const mockChainMethods = {
  isEmail: jest.fn().mockReturnThis(),
  normalizeEmail: jest.fn().mockReturnThis(),
  isUUID: jest.fn().mockReturnThis(),
  isString: jest.fn().mockReturnThis(),
  trim: jest.fn().mockReturnThis(),
  isLength: jest.fn().mockReturnThis(),
  isIn: jest.fn().mockReturnThis(),
  isArray: jest.fn().mockReturnThis(),
  isHexColor: jest.fn().mockReturnThis(),
  isObject: jest.fn().mockReturnThis(),
  isFloat: jest.fn().mockReturnThis(),
  isISO8601: jest.fn().mockReturnThis(),
  isBoolean: jest.fn().mockReturnThis(),
  toBoolean: jest.fn().mockReturnThis(),
  toFloat: jest.fn().mockReturnThis(),
  toInt: jest.fn().mockReturnThis(),
  optional: jest.fn().mockReturnThis(),
  notEmpty: jest.fn().mockReturnThis(),
  escape: jest.fn().mockReturnThis(),
  isURL: jest.fn().mockReturnThis(),
  isMobilePhone: jest.fn().mockReturnThis(),
  isInt: jest.fn().mockReturnThis(),
  matches: jest.fn().mockReturnThis(),
  custom: jest.fn().mockReturnThis(),
  withMessage: jest.fn().mockReturnThis()
};

jest.mock('express-validator', () => {
  const mockValidationResult = jest.fn();
  const mockBody = jest.fn(() => mockChainMethods);
  const mockParam = jest.fn(() => mockChainMethods);
  const mockQuery = jest.fn(() => mockChainMethods);
  
  return {
    body: mockBody,
    param: mockParam,
    query: mockQuery,
    validationResult: mockValidationResult
  };
});

// Mock logger
jest.mock('../../../utils/logger', () => ({
  warn: jest.fn(),
  info: jest.fn(),
  error: jest.fn()
}));

describe('ValidationMiddleware', () => {
  let mockReq, mockRes, mockNext;
  let mockValidationResult, mockBody, mockParam, mockQuery;

  beforeEach(() => {
    // Get mocked functions
    const expressValidator = require('express-validator');
    mockValidationResult = expressValidator.validationResult;
    mockBody = expressValidator.body;
    mockParam = expressValidator.param;
    mockQuery = expressValidator.query;
    
    mockReq = {
      originalUrl: '/test',
      method: 'POST',
      ip: '127.0.0.1',
      get: jest.fn(),
      body: {},
      params: {},
      query: {},
      file: null,
      files: null,
      isBot: false
    };
    
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    
    mockNext = jest.fn();

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('handleValidationResult', () => {
    test('should proceed to next middleware when validation passes', () => {
      mockValidationResult.mockReturnValue({
        isEmpty: () => true,
        array: () => []
      });

      ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should create ValidationError when validation fails', () => {
      const validationErrors = [
        {
          param: 'email',
          msg: 'Invalid email',
          value: 'invalid-email',
          location: 'body'
        },
        {
          param: 'password',
          msg: 'Password too short',
          value: '123',
          location: 'body'
        }
      ];

      mockValidationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => validationErrors
      });

      mockReq.get.mockReturnValue('Mozilla/5.0');

      ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toBe('Validation failed');
      expect(Array.isArray(error.errors)).toBe(true);
      expect(error.errors).toHaveLength(2);
      expect(error.errors[0].field).toBe('email');
      expect(error.errors[1].field).toBe('password');
    });

    test('should handle validation errors with missing param field', () => {
      const validationErrors = [
        {
          path: 'username',
          msg: 'Username required',
          value: undefined,
          location: 'body'
        }
      ];

      mockValidationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => validationErrors
      });

      ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);

      const error = mockNext.mock.calls[0][0];
      expect(Array.isArray(error.errors)).toBe(true);
      expect(error.errors[0].field).toBe('username');
    });
  });

  describe('validateImageFile', () => {
    test('should pass validation for valid single image file', () => {
      mockReq.file = {
        mimetype: 'image/jpeg',
        size: 5 * 1024 * 1024 // 5MB
      };

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should reject invalid mime type', () => {
      mockReq.file = {
        mimetype: 'image/gif',
        size: 1024 * 1024
      };

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain('Invalid file type');
    });

    test('should reject file too large', () => {
      mockReq.file = {
        mimetype: 'image/jpeg',
        size: 15 * 1024 * 1024 // 15MB
      };

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
      const error = mockNext.mock.calls[0][0];
      expect(error.message).toContain('File too large');
    });

    test('should validate multiple files', () => {
      mockReq.files = [
        { mimetype: 'image/jpeg', size: 1024 * 1024 },
        { mimetype: 'image/png', size: 2 * 1024 * 1024 }
      ];

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should reject multiple files with invalid types', () => {
      mockReq.files = [
        { mimetype: 'image/jpeg', size: 1024 * 1024 },
        { mimetype: 'image/gif', size: 1024 * 1024 }
      ];

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should pass when no files are present', () => {
      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should handle WebP images', () => {
      mockReq.file = {
        mimetype: 'image/webp',
        size: 1024 * 1024
      };

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('validatePagination', () => {
    test('should return validation chain for pagination', () => {
      const result = ValidationMiddleware.validatePagination();

      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(2);
      expect(mockQuery).toHaveBeenCalledWith('page');
      expect(mockQuery).toHaveBeenCalledWith('limit');
    });
  });

  describe('validateLooksRequest', () => {
    test('should return validation chain for looks request', () => {
      const result = ValidationMiddleware.validateLooksRequest();

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
      expect(mockBody).toHaveBeenCalledWith('style');
      expect(mockBody).toHaveBeenCalledWith('occasion');
      expect(mockBody).toHaveBeenCalledWith('colors');
      expect(mockBody).toHaveBeenCalledWith('budget_range');
      expect(mockBody).toHaveBeenCalledWith('body_type');
      expect(mockBody).toHaveBeenCalledWith('gender');
      expect(mockBody).toHaveBeenCalledWith('preferences');
    });
  });

  describe('validateWardrobeItem', () => {
    test('should return validation chain for wardrobe item', () => {
      const result = ValidationMiddleware.validateWardrobeItem();

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBeGreaterThan(0);
      expect(mockBody).toHaveBeenCalledWith('name');
      expect(mockBody).toHaveBeenCalledWith('category');
    });
  });

  describe('validateRenderRequest', () => {
    test('should return validation chain for render request', () => {
      const result = ValidationMiddleware.validateRenderRequest();

      expect(Array.isArray(result)).toBe(true);
      expect(mockBody).toHaveBeenCalledWith('baseImageId');
      expect(mockBody).toHaveBeenCalledWith('garmentImageId');
    });
  });

  describe('validateReceiptVerification', () => {
    test('should return validation chain for receipt verification', () => {
      const result = ValidationMiddleware.validateReceiptVerification();

      expect(Array.isArray(result)).toBe(true);
      expect(mockBody).toHaveBeenCalledWith('receipt');
      expect(mockBody).toHaveBeenCalledWith('platform');
      expect(mockBody).toHaveBeenCalledWith('productId');
    });
  });

  describe('validateUUID', () => {
    test('should create UUID validation for parameter', () => {
      const result = ValidationMiddleware.validateUUID('id');

      expect(mockParam).toHaveBeenCalledWith('id');
      expect(result).toBe(mockChainMethods);
    });

    test('should use custom message when provided', () => {
      const customMessage = 'Custom UUID message';
      ValidationMiddleware.validateUUID('userId', customMessage);

      expect(mockParam).toHaveBeenCalledWith('userId');
    });
  });

  describe('validateEmail', () => {
    test('should create email validation with default field', () => {
      ValidationMiddleware.validateEmail();

      expect(mockBody).toHaveBeenCalledWith('email');
    });

    test('should create email validation with custom field', () => {
      ValidationMiddleware.validateEmail('userEmail');

      expect(mockBody).toHaveBeenCalledWith('userEmail');
    });
  });

  describe('validatePassword', () => {
    test('should create password validation with default options', () => {
      ValidationMiddleware.validatePassword();

      expect(mockBody).toHaveBeenCalledWith('password');
    });

    test('should create password validation with custom options', () => {
      const options = { minLength: 12, requireSpecialChars: true };
      ValidationMiddleware.validatePassword('password', options);

      expect(mockBody).toHaveBeenCalledWith('password');
    });

    test('should create password validation for field with custom options', () => {
      ValidationMiddleware.validatePassword('newPassword', { minLength: 10 });

      expect(mockBody).toHaveBeenCalledWith('newPassword');
    });
  });

  describe('validateURL', () => {
    test('should create URL validation', () => {
      ValidationMiddleware.validateURL('website');

      expect(mockBody).toHaveBeenCalledWith('website');
    });

    test('should use custom message when provided', () => {
      const customMessage = 'Custom URL message';
      ValidationMiddleware.validateURL('url', customMessage);

      expect(mockBody).toHaveBeenCalledWith('url');
    });
  });

  describe('validatePhoneNumber', () => {
    test('should create phone number validation with default field', () => {
      ValidationMiddleware.validatePhoneNumber();

      expect(mockBody).toHaveBeenCalledWith('phone');
    });

    test('should create phone number validation with custom field', () => {
      ValidationMiddleware.validatePhoneNumber('mobile');

      expect(mockBody).toHaveBeenCalledWith('mobile');
    });
  });

  describe('validateDateRange', () => {
    test('should return validation chain for date range', () => {
      const result = ValidationMiddleware.validateDateRange('startDate', 'endDate');

      expect(Array.isArray(result)).toBe(true);
      expect(result).toHaveLength(2);
      expect(mockBody).toHaveBeenCalledWith('startDate');
      expect(mockBody).toHaveBeenCalledWith('endDate');
    });
  });

  describe('sanitizeHtml', () => {
    test('should create HTML sanitization validation', () => {
      ValidationMiddleware.sanitizeHtml('content');

      expect(mockBody).toHaveBeenCalledWith('content');
    });
  });

  describe('validateArray', () => {
    test('should create array validation with default options', () => {
      ValidationMiddleware.validateArray('items');

      expect(mockBody).toHaveBeenCalledWith('items');
    });

    test('should create array validation with custom options', () => {
      const options = { minLength: 1, maxLength: 10 };
      ValidationMiddleware.validateArray('tags', options);

      expect(mockBody).toHaveBeenCalledWith('tags');
    });
  });

  describe('customValidation', () => {
    test('should create custom validation', () => {
      const validator = (value) => value === 'valid';
      const message = 'Value must be valid';
      
      ValidationMiddleware.customValidation('field', validator, message);

      expect(mockBody).toHaveBeenCalledWith('field');
    });
  });

  describe('validateRequestPattern', () => {
    test('should proceed with normal request', () => {
      mockReq.get.mockReturnValue('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');

      ValidationMiddleware.validateRequestPattern(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockReq.isBot).toBeFalsy();
    });

    test('should detect bot requests', () => {
      mockReq.get.mockReturnValue('Googlebot/2.1');

      ValidationMiddleware.validateRequestPattern(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockReq.isBot).toBe(true);
    });

    test('should warn about suspicious short user agent', () => {
      mockReq.get.mockReturnValue('short');

      ValidationMiddleware.validateRequestPattern(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    test('should handle missing user agent', () => {
      mockReq.get.mockReturnValue(undefined);

      ValidationMiddleware.validateRequestPattern(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    test('should detect various bot patterns', () => {
      const botUserAgents = [
        'crawler-bot/1.0',
        'WebSpider/2.0',
        'DataScraper/1.5'
      ];

      botUserAgents.forEach(userAgent => {
        jest.clearAllMocks();
        mockReq.get.mockReturnValue(userAgent);

        ValidationMiddleware.validateRequestPattern(mockReq, mockRes, mockNext);

        expect(mockNext).toHaveBeenCalledWith();
        expect(mockReq.isBot).toBe(true);
      });
    });
  });

  describe('validateContentType', () => {
    test('should accept valid content type', () => {
      const middleware = ValidationMiddleware.validateContentType(['application/json']);
      mockReq.get.mockReturnValue('application/json');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should reject invalid content type', () => {
      const middleware = ValidationMiddleware.validateContentType(['application/json']);
      mockReq.get.mockReturnValue('text/plain');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should reject missing content type', () => {
      const middleware = ValidationMiddleware.validateContentType(['application/json']);
      mockReq.get.mockReturnValue(undefined);

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should accept multiple allowed content types', () => {
      const middleware = ValidationMiddleware.validateContentType(['application/json', 'application/xml']);
      mockReq.get.mockReturnValue('application/xml');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('validateRequestSize', () => {
    test('should accept request within size limit', () => {
      const middleware = ValidationMiddleware.validateRequestSize(1024 * 1024); // 1MB
      mockReq.get.mockReturnValue('512000'); // 500KB

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
      expect(mockNext).not.toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should reject request exceeding size limit', () => {
      const middleware = ValidationMiddleware.validateRequestSize(1024 * 1024); // 1MB
      mockReq.get.mockReturnValue('2097152'); // 2MB

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
    });

    test('should handle missing content length', () => {
      const middleware = ValidationMiddleware.validateRequestSize(1024 * 1024);
      mockReq.get.mockReturnValue(undefined);

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    test('should handle zero content length', () => {
      const middleware = ValidationMiddleware.validateRequestSize(1024 * 1024);
      mockReq.get.mockReturnValue('0');

      middleware(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('Edge Cases and Error Handling', () => {
    test('should handle validation with null req.body', () => {
      mockReq.body = null;
      mockValidationResult.mockReturnValue({
        isEmpty: () => true,
        array: () => []
      });

      ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    test('should handle empty validation errors array', () => {
      mockValidationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => []
      });

      ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
      const error = mockNext.mock.calls[0][0];
      expect(Array.isArray(error.errors)).toBe(true);
      expect(error.errors).toHaveLength(0);
    });

    test('should handle malformed validation error objects', () => {
      mockValidationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => [
          { msg: 'Error without param or path', value: 'test', location: 'body' },
          null,
          { param: 'valid', msg: 'Valid error', value: 'value', location: 'body' }
        ]
      });

      ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
      const error = mockNext.mock.calls[0][0];
      expect(Array.isArray(error.errors)).toBe(true);
      expect(error.errors).toHaveLength(2);
      expect(error.errors[0].field).toBeUndefined();
      expect(error.errors[1].field).toBe('valid');
    });

    test('should handle very large file arrays', () => {
      mockReq.files = Array.from({ length: 100 }, () => ({
        mimetype: 'image/jpeg',
        size: 1024 * 1024
      }));

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });

    test('should handle files with edge case sizes', () => {
      mockReq.files = [
        { mimetype: 'image/jpeg', size: 0 }, // Empty file
        { mimetype: 'image/png', size: 10 * 1024 * 1024 }, // Max size
        { mimetype: 'image/webp', size: 1 } // Minimal size
      ];

      ValidationMiddleware.validateImageFile(mockReq, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalledWith();
    });
  });

  describe('Performance and Stress Tests', () => {
    test('should handle many validation errors efficiently', () => {
      const errors = Array.from({ length: 1000 }, (_, i) => ({
        param: `field${i}`,
        msg: `Error ${i}`,
        value: `value${i}`,
        location: 'body'
      }));

      mockValidationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => errors
      });

      const start = Date.now();
      ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);
      const end = Date.now();

      expect(mockNext).toHaveBeenCalledWith(expect.any(ValidationError));
      const error = mockNext.mock.calls[0][0];
      expect(Array.isArray(error.errors)).toBe(true);
      expect(error.errors).toHaveLength(1000);
      expect(end - start).toBeLessThan(100); // Should complete in less than 100ms
    });

    test('should handle rapid consecutive validations', () => {
      mockValidationResult.mockReturnValue({
        isEmpty: () => true,
        array: () => []
      });

      const start = Date.now();
      for (let i = 0; i < 1000; i++) {
        ValidationMiddleware.handleValidationResult(mockReq, mockRes, mockNext);
      }
      const end = Date.now();

      expect(mockNext).toHaveBeenCalledTimes(1000);
      expect(end - start).toBeLessThan(500); // Should complete in less than 500ms
    });
  });
});