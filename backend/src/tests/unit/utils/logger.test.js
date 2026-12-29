/**
 * Test suite for Logger utility
 * Tests logging functionality and configuration
 */

// Mock winston before requiring logger
const mockWinstonLogger = {
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  debug: jest.fn(),
  log: jest.fn()
};

jest.mock('winston', () => ({
  createLogger: jest.fn(() => mockWinstonLogger),
  addColors: jest.fn(),
  format: {
    combine: jest.fn(),
    timestamp: jest.fn(),
    errors: jest.fn(),
    json: jest.fn(),
    printf: jest.fn(),
    colorize: jest.fn(),
    simple: jest.fn(),
    prettyPrint: jest.fn()
  },
  transports: {
    Console: jest.fn(),
    File: jest.fn()
  }
}));

jest.mock('winston-daily-rotate-file', () => jest.fn());

jest.mock('../../../config/environment', () => ({
  NODE_ENV: 'test',
  MONITORING: {
    LOG_LEVEL: 'info',
    LOG_FILE_PATH: './logs/test.log'
  }
}));

const winston = require('winston');

// Now require the logger after mocking
const logger = require('../../../utils/logger');

describe('Logger Utility', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Winston Logger Creation', () => {
    test('should create winston logger instance', () => {
      expect(winston.createLogger).toHaveBeenCalled();
    });

    test('should configure with correct log level', () => {
      expect(winston.createLogger).toHaveBeenCalledWith(
        expect.objectContaining({
          level: 'info'
        })
      );
    });
  });

  describe('Basic Logging Methods', () => {
    test('should log info messages', () => {
      logger.info('Test info message');
      
      expect(mockWinstonLogger.info).toHaveBeenCalledWith('Test info message');
    });

    test('should log error messages', () => {
      logger.error('Test error message');
      
      expect(mockWinstonLogger.error).toHaveBeenCalledWith('Test error message');
    });

    test('should log warning messages', () => {
      logger.warn('Test warning message');
      
      expect(mockWinstonLogger.warn).toHaveBeenCalledWith('Test warning message');
    });

    test('should log debug messages', () => {
      logger.debug('Test debug message');
      
      expect(mockWinstonLogger.debug).toHaveBeenCalledWith('Test debug message');
    });
  });

  describe('Enhanced Logging Methods', () => {
    test('should log errors with context', () => {
      const error = new Error('Test error');
      const context = {
        userId: 'user-123',
        action: 'test-action'
      };

      logger.logError(error, context);

      expect(mockWinstonLogger.error).toHaveBeenCalledWith(
        'Test error',
        expect.objectContaining({
          userId: 'user-123',
          action: 'test-action',
          stack: expect.any(String)
        })
      );
    });

    test('should log security events', () => {
      const event = 'Authentication failed';
      const details = {
        ip: '127.0.0.1',
        userAgent: 'Mozilla/5.0'
      };

      logger.logSecurity(event, details);

      expect(mockWinstonLogger.warn).toHaveBeenCalledWith(
        event,
        expect.objectContaining({
          type: 'security',
          ip: '127.0.0.1',
          userAgent: 'Mozilla/5.0',
          timestamp: expect.any(String)
        })
      );
    });

    test('should log performance metrics', () => {
      const metrics = {
        operation: 'database-query',
        duration: 150,
        success: true
      };

      logger.logPerformance(metrics);

      expect(mockWinstonLogger.info).toHaveBeenCalledWith(
        'Performance metric',
        expect.objectContaining({
          type: 'performance',
          operation: 'database-query',
          duration: 150,
          success: true
        })
      );
    });

    test('should log API requests', () => {
      const requestInfo = {
        method: 'POST',
        url: '/api/test',
        status: 200,
        duration: 50
      };

      logger.logRequest(requestInfo);

      expect(mockWinstonLogger.info).toHaveBeenCalledWith(
        'API Request',
        expect.objectContaining({
          type: 'api',
          method: 'POST',
          url: '/api/test',
          status: 200,
          duration: 50
        })
      );
    });
  });

  describe('Error Handling', () => {
    test('should handle error without message', () => {
      const error = new Error();
      error.message = '';

      logger.logError(error);

      expect(mockWinstonLogger.error).toHaveBeenCalledWith(
        'Unknown error',
        expect.objectContaining({
          stack: expect.any(String)
        })
      );
    });

    test('should handle null error', () => {
      logger.logError(null);

      expect(mockWinstonLogger.error).toHaveBeenCalledWith(
        'Unknown error',
        expect.any(Object)
      );
    });

    test('should handle string errors', () => {
      logger.logError('String error message');

      expect(mockWinstonLogger.error).toHaveBeenCalledWith(
        'String error message',
        expect.any(Object)
      );
    });
  });

  describe('Metadata Handling', () => {
    test('should include timestamp in security logs', () => {
      logger.logSecurity('Test event', {});

      expect(mockWinstonLogger.warn).toHaveBeenCalledWith(
        'Test event',
        expect.objectContaining({
          timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/)
        })
      );
    });

    test('should handle empty context', () => {
      logger.logError(new Error('Test'), {});

      expect(mockWinstonLogger.error).toHaveBeenCalledWith(
        'Test',
        expect.objectContaining({
          stack: expect.any(String)
        })
      );
    });

    test('should merge context with default metadata', () => {
      const error = new Error('Test error');
      const context = { userId: 'user-123' };

      logger.logError(error, context);

      expect(mockWinstonLogger.error).toHaveBeenCalledWith(
        'Test error',
        expect.objectContaining({
          userId: 'user-123',
          stack: expect.any(String)
        })
      );
    });
  });

  describe('Integration Tests', () => {
    test('should work with real error objects', () => {
      const error = new TypeError('Cannot read property of undefined');
      
      logger.logError(error, { operation: 'user-lookup' });

      expect(mockWinstonLogger.error).toHaveBeenCalledWith(
        'Cannot read property of undefined',
        expect.objectContaining({
          operation: 'user-lookup',
          stack: expect.stringContaining('TypeError')
        })
      );
    });

    test('should handle complex security event', () => {
      const event = 'Rate limit exceeded';
      const details = {
        ip: '192.168.1.1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        endpoint: '/api/auth/login',
        attemptCount: 5
      };

      logger.logSecurity(event, details);

      expect(mockWinstonLogger.warn).toHaveBeenCalledWith(
        'Rate limit exceeded',
        expect.objectContaining({
          type: 'security',
          ip: '192.168.1.1',
          userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
          endpoint: '/api/auth/login',
          attemptCount: 5
        })
      );
    });
  });

  describe('Edge Cases', () => {
    test('should handle undefined parameters', () => {
      logger.info(undefined);
      
      expect(mockWinstonLogger.info).toHaveBeenCalledWith(undefined);
    });

    test('should handle number parameters', () => {
      logger.info(12345);
      
      expect(mockWinstonLogger.info).toHaveBeenCalledWith(12345);
    });

    test('should handle object parameters', () => {
      const obj = { key: 'value', nested: { data: 'test' } };
      logger.info('Object test', obj);
      
      expect(mockWinstonLogger.info).toHaveBeenCalledWith('Object test', obj);
    });
  });
});