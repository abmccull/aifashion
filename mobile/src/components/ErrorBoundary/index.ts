// Export all error boundary components and utilities
// Error boundary hook for functional components
import { ErrorLogger } from '@/services/errorLogger';

export { default as GlobalErrorBoundary } from './GlobalErrorBoundary';
export { default as ScreenErrorBoundary, withScreenErrorBoundary } from './ScreenErrorBoundary';
export { default as OfflineHandler, withOfflineHandling, useNetworkState } from './OfflineHandler';
export { 
  default as ErrorToast, 
  errorToastConfig,
  showErrorToast,
  showNetworkErrorToast,
  showWarningToast,
  showSuccessToast,
  showInfoToast,
  type ErrorToastData 
} from './ErrorToast';

// Re-export error logger
export { ErrorLogger } from '@/services/errorLogger';
export type { ErrorLogEntry, ErrorContext } from '@/services/errorLogger';

export const useErrorHandler = () => {
  const logError = (error: Error, context?: string, customData?: any) => {
    ErrorLogger.logError(error, {
      context,
      customData,
      component: 'useErrorHandler',
    });
  };

  const logNetworkError = (error: Error, url: string, method: string, statusCode?: number) => {
    ErrorLogger.logNetworkError(error, url, method, statusCode);
  };

  const logUserAction = (action: string, error?: Error) => {
    ErrorLogger.logUserAction(action, error);
  };

  // Async error wrapper
  const withAsyncErrorHandling = async <T>(
    asyncFn: () => Promise<T>,
    context?: string,
    onError?: (error: Error) => void
  ): Promise<T | null> => {
    try {
      return await asyncFn();
    } catch (error) {
      const errorInstance = error instanceof Error ? error : new Error(String(error));
      logError(errorInstance, context);
      onError?.(errorInstance);
      return null;
    }
  };

  return {
    logError,
    logNetworkError,
    logUserAction,
    withAsyncErrorHandling,
  };
};

// Global error handler setup function
export const setupGlobalErrorHandlers = () => {
  // Handle unhandled promise rejections
  if (typeof global !== 'undefined') {
    const errorUtils = (global as typeof globalThis & {
      ErrorUtils?: {
        getGlobalHandler: () => ((error: Error, isFatal?: boolean) => void) | undefined;
        setGlobalHandler: (handler: (error: Error, isFatal?: boolean) => void) => void;
      };
    }).ErrorUtils;
    const originalHandler = errorUtils?.getGlobalHandler();

    errorUtils?.setGlobalHandler((error: Error, isFatal?: boolean) => {
      ErrorLogger.logError(error, {
        context: 'Global Error Handler',
        customData: { isFatal },
      }, isFatal ? 'critical' : 'high');

      // Call original handler if it exists
      if (originalHandler) {
        originalHandler(error, isFatal);
      }
    });
  }

  // Handle console.error calls in development
  if (__DEV__) {
    const originalConsoleError = console.error;
    console.error = (...args: any[]) => {
      // Create error from console arguments
      const errorMessage = args.join(' ');
      const error = new Error(errorMessage);
      
      ErrorLogger.logError(error, {
        context: 'Console Error',
        customData: { originalArgs: args },
      }, 'low');

      // Call original console.error
      originalConsoleError.apply(console, args);
    };
  }
};