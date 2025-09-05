import { useCallback } from 'react';
import { ErrorLogger } from '@/services/errorLogger';
import { showErrorToast, showNetworkErrorToast, showWarningToast } from '@/components/ErrorBoundary/ErrorToast';
import NetInfo from '@react-native-community/netinfo';

interface UseErrorHandlerOptions {
  context?: string;
  component?: string;
  logErrors?: boolean;
  showToasts?: boolean;
}

export const useErrorHandler = (options: UseErrorHandlerOptions = {}) => {
  const {
    context = 'Unknown',
    component = 'Unknown Component',
    logErrors = true,
    showToasts = true,
  } = options;

  // Generic error handler
  const handleError = useCallback(async (
    error: Error | unknown,
    customContext?: string,
    customData?: any,
    severity: 'low' | 'medium' | 'high' | 'critical' = 'medium'
  ) => {
    const errorInstance = error instanceof Error ? error : new Error(String(error));
    
    if (logErrors) {
      await ErrorLogger.logError(errorInstance, {
        context: customContext || context,
        component,
        customData,
      }, severity);
    }

    if (showToasts) {
      showErrorToast({
        title: 'Something went wrong',
        message: errorInstance.message || 'Please try again',
        duration: 4000,
      });
    }

    return errorInstance;
  }, [context, component, logErrors, showToasts]);

  // Network error handler
  const handleNetworkError = useCallback(async (
    error: Error | unknown,
    url?: string,
    method?: string,
    statusCode?: number,
    onRetry?: () => void
  ) => {
    const errorInstance = error instanceof Error ? error : new Error(String(error));
    
    // Check if we're offline
    const networkState = await NetInfo.fetch();
    const isOffline = !networkState.isConnected;

    if (logErrors) {
      if (url && method) {
        await ErrorLogger.logNetworkError(errorInstance, url, method, statusCode);
      } else {
        await ErrorLogger.logError(errorInstance, {
          context: `${context} - Network Error`,
          component,
          customData: { isOffline, statusCode },
        }, statusCode && statusCode >= 500 ? 'high' : 'medium');
      }
    }

    if (showToasts) {
      if (isOffline) {
        showNetworkErrorToast(onRetry);
      } else {
        const title = statusCode ? `Network Error (${statusCode})` : 'Network Error';
        const message = statusCode === 429 
          ? 'Too many requests. Please wait and try again.'
          : statusCode && statusCode >= 500
          ? 'Server error. Please try again later.'
          : 'Network request failed. Please check your connection.';
        
        showErrorToast({
          title,
          message,
          action: onRetry ? { label: 'Retry', onPress: onRetry } : undefined,
          duration: 5000,
        });
      }
    }

    return errorInstance;
  }, [context, component, logErrors, showToasts]);

  // API error handler
  const handleAPIError = useCallback(async (
    error: Error | unknown,
    endpoint: string,
    method: string = 'GET',
    onRetry?: () => void
  ) => {
    const errorInstance = error instanceof Error ? error : new Error(String(error));
    
    // Extract status code from error if available
    const statusCode = (error as any)?.response?.status || (error as any)?.status;
    
    return handleNetworkError(errorInstance, endpoint, method, statusCode, onRetry);
  }, [handleNetworkError]);

  // User action error handler
  const handleUserActionError = useCallback(async (
    action: string,
    error: Error | unknown,
    customData?: any
  ) => {
    const errorInstance = error instanceof Error ? error : new Error(String(error));
    
    if (logErrors) {
      await ErrorLogger.logUserAction(action, errorInstance, {
        context: `${context} - User Action`,
        component,
        customData,
      });
    }

    if (showToasts) {
      showErrorToast({
        title: `${action} failed`,
        message: errorInstance.message || 'Please try again',
        duration: 3000,
      });
    }

    return errorInstance;
  }, [context, component, logErrors, showToasts]);

  // Async wrapper with error handling
  const withErrorHandling = useCallback(<T>(
    asyncFn: () => Promise<T>,
    customContext?: string,
    onError?: (error: Error) => void
  ): Promise<T | null> => {
    return asyncFn().catch(async (error) => {
      const errorInstance = await handleError(error, customContext);
      onError?.(errorInstance);
      return null;
    });
  }, [handleError]);

  // API call wrapper with error handling
  const withAPIErrorHandling = useCallback(<T>(
    apiCall: () => Promise<T>,
    endpoint: string,
    method: string = 'GET',
    onRetry?: () => void,
    onError?: (error: Error) => void
  ): Promise<T | null> => {
    return apiCall().catch(async (error) => {
      const errorInstance = await handleAPIError(error, endpoint, method, onRetry);
      onError?.(errorInstance);
      return null;
    });
  }, [handleAPIError]);

  // Permission error handler
  const handlePermissionError = useCallback(async (
    permission: string,
    error: Error | unknown
  ) => {
    const errorInstance = error instanceof Error ? error : new Error(String(error));
    
    if (logErrors) {
      await ErrorLogger.logError(errorInstance, {
        context: `${context} - Permission Error`,
        component,
        customData: { permission },
      }, 'medium');
    }

    if (showToasts) {
      const permissionMessages: Record<string, string> = {
        camera: 'Camera access is required for photo capture. Please enable it in settings.',
        photos: 'Photo library access is needed to save images. Please enable it in settings.',
        notifications: 'Notification permission helps keep you updated on your try-on results.',
        location: 'Location access helps provide better shopping recommendations.',
      };

      showWarningToast(
        'Permission Required',
        permissionMessages[permission] || `${permission} permission is required for this feature.`,
        5000
      );
    }

    return errorInstance;
  }, [context, component, logErrors, showToasts]);

  // Camera error handler
  const handleCameraError = useCallback(async (
    error: Error | unknown,
    cameraAction: string
  ) => {
    const errorInstance = error instanceof Error ? error : new Error(String(error));
    
    if (logErrors) {
      await ErrorLogger.logError(errorInstance, {
        context: `${context} - Camera Error`,
        component,
        customData: { cameraAction },
      }, 'medium');
    }

    if (showToasts) {
      const message = errorInstance.message.includes('permission') 
        ? 'Camera permission is required. Please enable it in settings.'
        : errorInstance.message.includes('not available')
        ? 'Camera is not available on this device.'
        : 'Camera error occurred. Please try again.';

      showErrorToast({
        title: 'Camera Error',
        message,
        duration: 4000,
      });
    }

    return errorInstance;
  }, [context, component, logErrors, showToasts]);

  // Try-on specific error handler
  const handleTryOnError = useCallback(async (
    error: Error | unknown,
    stage: 'upload' | 'processing' | 'result' | 'save',
    onRetry?: () => void
  ) => {
    const errorInstance = error instanceof Error ? error : new Error(String(error));
    
    if (logErrors) {
      await ErrorLogger.logError(errorInstance, {
        context: `${context} - Try-On Error`,
        component,
        customData: { stage },
      }, stage === 'processing' ? 'high' : 'medium');
    }

    if (showToasts) {
      const stageMessages = {
        upload: 'Photo upload failed. Please check your connection and try again.',
        processing: 'Try-on processing failed. Please try with better lighting or a clearer photo.',
        result: 'Unable to generate try-on result. Please try again.',
        save: 'Failed to save your look. Please try again.',
      };

      showErrorToast({
        title: 'Try-On Error',
        message: stageMessages[stage],
        action: onRetry ? { label: 'Try Again', onPress: onRetry } : undefined,
        duration: 5000,
      });
    }

    return errorInstance;
  }, [context, component, logErrors, showToasts]);

  return {
    handleError,
    handleNetworkError,
    handleAPIError,
    handleUserActionError,
    handlePermissionError,
    handleCameraError,
    handleTryOnError,
    withErrorHandling,
    withAPIErrorHandling,
  };
};

export default useErrorHandler;