/**
 * Comprehensive test suite for useErrorHandler hook
 * Tests error handling, logging, user notifications, and retry mechanisms
 */

import { renderHook, act } from '@testing-library/react-native';
import { useErrorHandler } from '../useErrorHandler';
import Toast from 'react-native-toast-message';
import * as errorLogger from '../../services/errorLogger';

// Mock dependencies
jest.mock('react-native-toast-message', () => ({
  show: jest.fn(),
  hide: jest.fn(),
}));

jest.mock('../../services/errorLogger', () => ({
  logError: jest.fn(),
  logWarning: jest.fn(),
  reportCrash: jest.fn(),
}));

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

describe('useErrorHandler', () => {
  const mockConsoleError = jest.spyOn(console, 'error').mockImplementation();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    mockConsoleError.mockClear();
  });

  afterAll(() => {
    mockConsoleError.mockRestore();
  });

  describe('Basic Error Handling', () => {
    test('handles simple error correctly', () => {
      const { result } = renderHook(() => useErrorHandler());
      const error = new Error('Test error message');

      act(() => {
        result.current.handleError(error);
      });

      expect(errorLogger.logError).toHaveBeenCalledWith(error, {
        context: 'useErrorHandler',
        timestamp: expect.any(String)
      });

      expect(Toast.show).toHaveBeenCalledWith({
        type: 'error',
        text1: 'Error',
        text2: 'Test error message',
        visibilityTime: 4000,
        autoHide: true,
      });
    });

    test('handles error with custom context', () => {
      const { result } = renderHook(() => useErrorHandler());
      const error = new Error('Context error');

      act(() => {
        result.current.handleError(error, { context: 'CustomComponent' });
      });

      expect(errorLogger.logError).toHaveBeenCalledWith(error, {
        context: 'CustomComponent',
        timestamp: expect.any(String)
      });
    });

    test('handles error with additional metadata', () => {
      const { result } = renderHook(() => useErrorHandler());
      const error = new Error('Metadata error');
      const metadata = {
        userId: 'user123',
        action: 'uploadImage',
        extra: { fileSize: 1024 }
      };

      act(() => {
        result.current.handleError(error, metadata);
      });

      expect(errorLogger.logError).toHaveBeenCalledWith(error, {
        context: 'useErrorHandler',
        timestamp: expect.any(String),
        ...metadata
      });
    });

    test('handles non-Error objects', () => {
      const { result } = renderHook(() => useErrorHandler());

      act(() => {
        result.current.handleError('String error');
      });

      expect(errorLogger.logError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'String error' }),
        expect.any(Object)
      );

      act(() => {
        result.current.handleError({ message: 'Object error', code: 500 });
      });

      expect(errorLogger.logError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Object error', code: 500 }),
        expect.any(Object)
      );
    });
  });

  describe('Error Classification', () => {
    test('handles network errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const networkError = new Error('Network request failed');
      networkError.name = 'NetworkError';

      act(() => {
        result.current.handleError(networkError);
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          text1: 'Network Error',
          text2: expect.stringContaining('connection')
        })
      );
    });

    test('handles authentication errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const authError = new Error('Authentication failed');
      authError.name = 'AuthenticationError';

      act(() => {
        result.current.handleError(authError);
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          text1: 'Authentication Error',
          text2: expect.stringContaining('sign in')
        })
      );
    });

    test('handles validation errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const validationError = new Error('Validation failed');
      validationError.name = 'ValidationError';

      act(() => {
        result.current.handleError(validationError);
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'error',
          text1: 'Validation Error'
        })
      );
    });

    test('handles timeout errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const timeoutError = new Error('Request timeout');
      timeoutError.name = 'TimeoutError';

      act(() => {
        result.current.handleError(timeoutError);
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          text1: 'Timeout Error',
          text2: expect.stringContaining('try again')
        })
      );
    });

    test('handles server errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const serverError = new Error('Internal Server Error');
      serverError.name = 'ServerError';

      act(() => {
        result.current.handleError(serverError);
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          text1: 'Server Error',
          text2: expect.stringContaining('temporarily unavailable')
        })
      );
    });
  });

  describe('Warning Handling', () => {
    test('handles warnings correctly', () => {
      const { result } = renderHook(() => useErrorHandler());
      const warning = 'This is a warning message';

      act(() => {
        result.current.handleWarning(warning);
      });

      expect(errorLogger.logWarning).toHaveBeenCalledWith(warning, {
        context: 'useErrorHandler',
        timestamp: expect.any(String)
      });

      expect(Toast.show).toHaveBeenCalledWith({
        type: 'info',
        text1: 'Warning',
        text2: warning,
        visibilityTime: 3000,
        autoHide: true,
      });
    });

    test('handles warnings with custom context', () => {
      const { result } = renderHook(() => useErrorHandler());
      const warning = 'Custom warning';

      act(() => {
        result.current.handleWarning(warning, { context: 'TestComponent' });
      });

      expect(errorLogger.logWarning).toHaveBeenCalledWith(warning, {
        context: 'TestComponent',
        timestamp: expect.any(String)
      });
    });
  });

  describe('Silent Error Handling', () => {
    test('logs error without showing toast when silent is true', () => {
      const { result } = renderHook(() => useErrorHandler());
      const error = new Error('Silent error');

      act(() => {
        result.current.handleError(error, { silent: true });
      });

      expect(errorLogger.logError).toHaveBeenCalled();
      expect(Toast.show).not.toHaveBeenCalled();
    });

    test('respects silent flag in options', () => {
      const { result } = renderHook(() => useErrorHandler({ silent: true }));
      const error = new Error('Default silent error');

      act(() => {
        result.current.handleError(error);
      });

      expect(errorLogger.logError).toHaveBeenCalled();
      expect(Toast.show).not.toHaveBeenCalled();
    });

    test('overrides default silent with explicit parameter', () => {
      const { result } = renderHook(() => useErrorHandler({ silent: true }));
      const error = new Error('Override silent error');

      act(() => {
        result.current.handleError(error, { silent: false });
      });

      expect(Toast.show).toHaveBeenCalled();
    });
  });

  describe('Error Recovery', () => {
    test('provides retry mechanism', () => {
      const { result } = renderHook(() => useErrorHandler());
      const retryFn = jest.fn();
      const error = new Error('Retryable error');

      act(() => {
        result.current.handleError(error, { 
          retry: retryFn,
          retryLabel: 'Try Again'
        });
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          onPress: expect.any(Function)
        })
      );
    });

    test('executes retry function when toast is pressed', () => {
      const { result } = renderHook(() => useErrorHandler());
      const retryFn = jest.fn();
      const error = new Error('Retryable error');

      act(() => {
        result.current.handleError(error, { retry: retryFn });
      });

      const toastCall = (Toast.show as jest.Mock).mock.calls[0][0];
      act(() => {
        toastCall.onPress();
      });

      expect(retryFn).toHaveBeenCalled();
    });

    test('tracks retry attempts', () => {
      const { result } = renderHook(() => useErrorHandler());
      const retryFn = jest.fn();
      const error = new Error('Retryable error');

      act(() => {
        result.current.handleError(error, { 
          retry: retryFn,
          maxRetries: 3
        });
      });

      // Simulate multiple retry attempts
      const toastCall = (Toast.show as jest.Mock).mock.calls[0][0];
      act(() => {
        toastCall.onPress(); // Retry 1
      });
      act(() => {
        toastCall.onPress(); // Retry 2
      });
      act(() => {
        toastCall.onPress(); // Retry 3
      });
      act(() => {
        toastCall.onPress(); // Should not retry (max reached)
      });

      expect(retryFn).toHaveBeenCalledTimes(3);
    });
  });

  describe('Error Persistence', () => {
    test('persists critical errors', async () => {
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      AsyncStorage.getItem.mockResolvedValue(null);
      AsyncStorage.setItem.mockResolvedValue(undefined);

      const { result } = renderHook(() => useErrorHandler());
      const criticalError = new Error('Critical system error');

      await act(async () => {
        await result.current.handleError(criticalError, { 
          critical: true,
          persist: true
        });
      });

      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'persistedErrors',
        expect.stringContaining('Critical system error')
      );
    });

    test('retrieves persisted errors on initialization', async () => {
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      const persistedErrors = JSON.stringify([
        { error: 'Persisted error', timestamp: Date.now() }
      ]);
      AsyncStorage.getItem.mockResolvedValue(persistedErrors);

      renderHook(() => useErrorHandler({ loadPersistedErrors: true }));

      expect(AsyncStorage.getItem).toHaveBeenCalledWith('persistedErrors');
    });

    test('clears persisted errors when requested', async () => {
      const AsyncStorage = require('@react-native-async-storage/async-storage');
      const { result } = renderHook(() => useErrorHandler());

      await act(async () => {
        await result.current.clearPersistedErrors();
      });

      expect(AsyncStorage.removeItem).toHaveBeenCalledWith('persistedErrors');
    });
  });

  describe('Crash Reporting', () => {
    test('reports crashes for critical errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const crashError = new Error('Application crash');

      act(() => {
        result.current.handleError(crashError, { 
          critical: true,
          reportCrash: true
        });
      });

      expect(errorLogger.reportCrash).toHaveBeenCalledWith(
        crashError,
        expect.any(Object)
      );
    });

    test('includes device info in crash reports', () => {
      const { result } = renderHook(() => useErrorHandler({
        deviceInfo: {
          platform: 'ios',
          version: '14.5',
          model: 'iPhone 12'
        }
      }));
      const crashError = new Error('Crash with device info');

      act(() => {
        result.current.handleError(crashError, { 
          critical: true,
          reportCrash: true
        });
      });

      expect(errorLogger.reportCrash).toHaveBeenCalledWith(
        crashError,
        expect.objectContaining({
          deviceInfo: {
            platform: 'ios',
            version: '14.5',
            model: 'iPhone 12'
          }
        })
      );
    });
  });

  describe('Error Boundaries Integration', () => {
    test('handles error boundary errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const boundaryError = new Error('Component error');
      const errorInfo = {
        componentStack: 'in Component\n    in App'
      };

      act(() => {
        result.current.handleComponentError(boundaryError, errorInfo);
      });

      expect(errorLogger.logError).toHaveBeenCalledWith(
        boundaryError,
        expect.objectContaining({
          componentStack: errorInfo.componentStack,
          errorBoundary: true
        })
      );
    });

    test('provides fallback UI suggestion for component errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      const boundaryError = new Error('Render error');

      act(() => {
        result.current.handleComponentError(boundaryError, {});
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          text2: expect.stringContaining('refresh')
        })
      );
    });
  });

  describe('Performance Monitoring', () => {
    test('tracks error frequency', () => {
      const { result } = renderHook(() => useErrorHandler());

      // Generate multiple errors
      for (let i = 0; i < 5; i++) {
        act(() => {
          result.current.handleError(new Error(`Error ${i}`));
        });
      }

      expect(result.current.getErrorStats()).toEqual(
        expect.objectContaining({
          totalErrors: 5,
          recentErrors: expect.any(Number)
        })
      );
    });

    test('detects error patterns', () => {
      const { result } = renderHook(() => useErrorHandler());

      // Generate similar errors
      for (let i = 0; i < 3; i++) {
        act(() => {
          result.current.handleError(new Error('Network timeout'));
        });
      }

      const stats = result.current.getErrorStats();
      expect(stats.patterns).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            message: 'Network timeout',
            count: 3
          })
        ])
      );
    });

    test('throttles repeated identical errors', () => {
      const { result } = renderHook(() => useErrorHandler({ 
        throttleThreshold: 3,
        throttleWindow: 1000
      }));

      const sameError = new Error('Repeated error');

      // Generate same error multiple times
      for (let i = 0; i < 5; i++) {
        act(() => {
          result.current.handleError(sameError);
        });
      }

      // Should only show toast for first few occurrences
      expect(Toast.show).toHaveBeenCalledTimes(3);
    });
  });

  describe('Memory Management', () => {
    test('cleans up old error records', () => {
      const { result } = renderHook(() => useErrorHandler({
        maxErrorHistory: 10
      }));

      // Generate more errors than the limit
      for (let i = 0; i < 15; i++) {
        act(() => {
          result.current.handleError(new Error(`Error ${i}`));
        });
      }

      const stats = result.current.getErrorStats();
      expect(stats.totalErrors).toBe(15);
      expect(stats.errorHistory?.length).toBeLessThanOrEqual(10);
    });

    test('handles memory pressure gracefully', () => {
      const { result } = renderHook(() => useErrorHandler());
      
      // Simulate memory pressure
      global.gc = jest.fn();
      
      act(() => {
        result.current.handleMemoryPressure();
      });

      // Should clear non-essential error history
      const stats = result.current.getErrorStats();
      expect(stats.errorHistory?.length).toBeLessThanOrEqual(5);
    });
  });

  describe('Hook Cleanup', () => {
    test('cleans up timers on unmount', () => {
      jest.useFakeTimers();
      
      const { unmount } = renderHook(() => useErrorHandler());
      
      unmount();
      
      // Should not throw errors when running pending timers
      expect(() => jest.runAllTimers()).not.toThrow();
      
      jest.useRealTimers();
    });

    test('cancels pending operations on unmount', () => {
      const { result, unmount } = renderHook(() => useErrorHandler());
      
      // Start an async operation
      act(() => {
        result.current.handleError(new Error('Async error'), {
          persist: true
        });
      });
      
      // Unmount before completion
      unmount();
      
      // Should not cause memory leaks or unhandled promises
      expect(() => unmount()).not.toThrow();
    });
  });

  describe('Edge Cases', () => {
    test('handles null and undefined errors', () => {
      const { result } = renderHook(() => useErrorHandler());

      act(() => {
        result.current.handleError(null as any);
      });

      act(() => {
        result.current.handleError(undefined as any);
      });

      expect(errorLogger.logError).toHaveBeenCalledTimes(2);
    });

    test('handles circular reference errors', () => {
      const { result } = renderHook(() => useErrorHandler());
      
      const circularObj: any = { message: 'Circular error' };
      circularObj.circular = circularObj;

      expect(() => {
        act(() => {
          result.current.handleError(circularObj);
        });
      }).not.toThrow();
    });

    test('handles very long error messages', () => {
      const { result } = renderHook(() => useErrorHandler());
      const longMessage = 'A'.repeat(10000);
      const longError = new Error(longMessage);

      act(() => {
        result.current.handleError(longError);
      });

      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
          text2: expect.stringMatching(/^A+\.\.\./) // Should be truncated
        })
      );
    });

    test('handles concurrent error handling', async () => {
      const { result } = renderHook(() => useErrorHandler());
      
      const errors = Array(10).fill(null).map((_, i) => 
        new Error(`Concurrent error ${i}`)
      );

      // Handle all errors simultaneously
      await act(async () => {
        await Promise.all(
          errors.map(error => result.current.handleError(error))
        );
      });

      expect(errorLogger.logError).toHaveBeenCalledTimes(10);
    });
  });
});