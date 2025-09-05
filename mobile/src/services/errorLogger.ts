import { ErrorInfo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { format } from 'date-fns';

export interface ErrorContext {
  errorInfo?: ErrorInfo;
  context?: string;
  component?: string;
  userId?: string;
  sessionId?: string;
  isOnline?: boolean;
  retryCount?: number;
  userAction?: string;
  previousError?: string;
  customData?: Record<string, any>;
}

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  error: {
    message: string;
    stack?: string;
    name?: string;
  };
  context: ErrorContext;
  deviceInfo: DeviceInfo;
  appInfo: AppInfo;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

interface DeviceInfo {
  platform: string;
  osVersion: string;
  deviceModel?: string;
  manufacturer?: string;
  isDevice: boolean;
  memoryWarning?: boolean;
}

interface AppInfo {
  version: string;
  buildVersion: string;
  environment: 'development' | 'production';
  expoVersion?: string;
}

class ErrorLoggerService {
  private static readonly STORAGE_KEY = 'error_logs';
  private static readonly MAX_LOGS = 100; // Keep only the most recent 100 errors
  private static readonly BATCH_SIZE = 10; // Send errors in batches
  
  private sessionId: string;
  private userId?: string;

  constructor() {
    this.sessionId = this.generateSessionId();
    this.initializeErrorLogger();
  }

  private generateSessionId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private async initializeErrorLogger() {
    // Set up global error handlers
    if (__DEV__) {
      console.log('ErrorLogger initialized with session:', this.sessionId);
    }

    // Clean up old logs on app start
    this.cleanupOldLogs();
  }

  public setUserId(userId: string) {
    this.userId = userId;
  }

  public async logError(
    error: Error,
    context: ErrorContext = {},
    severity: ErrorLogEntry['severity'] = 'medium'
  ): Promise<void> {
    try {
      const networkState = await NetInfo.fetch();
      const deviceInfo = await this.getDeviceInfo();
      const appInfo = this.getAppInfo();

      const errorLogEntry: ErrorLogEntry = {
        id: `error_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date().toISOString(),
        error: {
          message: error.message,
          stack: error.stack,
          name: error.name,
        },
        context: {
          ...context,
          userId: this.userId,
          sessionId: this.sessionId,
          isOnline: networkState.isConnected ?? false,
        },
        deviceInfo,
        appInfo,
        severity,
      };

      // Store locally first
      await this.storeErrorLocally(errorLogEntry);

      // Try to send to remote service if online
      if (networkState.isConnected) {
        this.sendErrorToRemote(errorLogEntry);
      }

      // Log to console in development
      if (__DEV__) {
        console.group(`🚨 Error Logged [${severity.toUpperCase()}]`);
        console.log('Error:', error);
        console.log('Context:', context);
        console.log('Device Info:', deviceInfo);
        console.groupEnd();
      }

    } catch (loggingError) {
      if (__DEV__) {
        console.error('Failed to log error:', loggingError);
      }
    }
  }

  public async logCrash(error: Error, context: ErrorContext = {}): Promise<void> {
    return this.logError(error, {
      ...context,
      context: `CRASH: ${context.context || 'Unknown'}`,
    }, 'critical');
  }

  public async logNetworkError(
    error: Error,
    url: string,
    method: string,
    statusCode?: number,
    context: ErrorContext = {}
  ): Promise<void> {
    return this.logError(error, {
      ...context,
      context: `NETWORK_ERROR: ${method} ${url}`,
      customData: {
        url,
        method,
        statusCode,
        ...context.customData,
      },
    }, statusCode && statusCode >= 500 ? 'high' : 'medium');
  }

  public async logUserAction(action: string, error?: Error, context: ErrorContext = {}): Promise<void> {
    if (error) {
      return this.logError(error, {
        ...context,
        userAction: action,
        context: `USER_ACTION: ${action}`,
      }, 'low');
    }
  }

  private async getDeviceInfo(): Promise<DeviceInfo> {
    return {
      platform: Constants.platform?.ios ? 'ios' : 'android',
      osVersion: Constants.platform?.ios?.systemVersion || Constants.platform?.android?.versionNumber || 'unknown',
      deviceModel: Device.modelName || 'unknown',
      manufacturer: Device.manufacturer || 'unknown',
      isDevice: Device.isDevice,
    };
  }

  private getAppInfo(): AppInfo {
    return {
      version: Constants.manifest?.version || '1.0.0',
      buildVersion: Constants.manifest?.android?.versionCode?.toString() || 
                   Constants.manifest?.ios?.buildNumber || '1',
      environment: __DEV__ ? 'development' : 'production',
      expoVersion: Constants.expoVersion,
    };
  }

  private async storeErrorLocally(errorLog: ErrorLogEntry): Promise<void> {
    try {
      const existingLogs = await this.getStoredErrors();
      const updatedLogs = [errorLog, ...existingLogs].slice(0, ErrorLoggerService.MAX_LOGS);
      
      await AsyncStorage.setItem(
        ErrorLoggerService.STORAGE_KEY,
        JSON.stringify(updatedLogs)
      );
    } catch (storageError) {
      if (__DEV__) {
        console.error('Failed to store error locally:', storageError);
      }
    }
  }

  private async getStoredErrors(): Promise<ErrorLogEntry[]> {
    try {
      const stored = await AsyncStorage.getItem(ErrorLoggerService.STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      if (__DEV__) {
        console.error('Failed to retrieve stored errors:', error);
      }
      return [];
    }
  }

  private async sendErrorToRemote(errorLog: ErrorLogEntry): Promise<void> {
    try {
      // This would typically send to your logging service (e.g., Sentry, LogRocket, etc.)
      // For now, we'll just simulate the API call structure
      
      if (__DEV__) {
        console.log('Would send error to remote service:', {
          id: errorLog.id,
          severity: errorLog.severity,
          message: errorLog.error.message,
        });
        return;
      }

      // Example implementation for sending to your backend:
      /*
      const response = await fetch(`${API_BASE_URL}/errors`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${await getAuthToken()}`,
        },
        body: JSON.stringify(errorLog),
      });

      if (!response.ok) {
        throw new Error(`Failed to send error log: ${response.status}`);
      }
      */

    } catch (sendError) {
      if (__DEV__) {
        console.error('Failed to send error to remote service:', sendError);
      }
      // Don't throw here - we don't want logging failures to crash the app
    }
  }

  public async syncPendingErrors(): Promise<void> {
    try {
      const networkState = await NetInfo.fetch();
      if (!networkState.isConnected) {
        return;
      }

      const storedErrors = await this.getStoredErrors();
      const pendingErrors = storedErrors.filter(error => 
        // Only sync errors from the last 24 hours to avoid overwhelming the service
        new Date(error.timestamp).getTime() > Date.now() - (24 * 60 * 60 * 1000)
      );

      // Send errors in batches
      for (let i = 0; i < pendingErrors.length; i += ErrorLoggerService.BATCH_SIZE) {
        const batch = pendingErrors.slice(i, i + ErrorLoggerService.BATCH_SIZE);
        await Promise.all(batch.map(error => this.sendErrorToRemote(error)));
        
        // Add small delay between batches to avoid overwhelming the server
        if (i + ErrorLoggerService.BATCH_SIZE < pendingErrors.length) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }

    } catch (syncError) {
      if (__DEV__) {
        console.error('Failed to sync pending errors:', syncError);
      }
    }
  }

  private async cleanupOldLogs(): Promise<void> {
    try {
      const storedErrors = await this.getStoredErrors();
      const cutoffTime = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days
      
      const recentErrors = storedErrors.filter(error => 
        new Date(error.timestamp).getTime() > cutoffTime
      );

      if (recentErrors.length !== storedErrors.length) {
        await AsyncStorage.setItem(
          ErrorLoggerService.STORAGE_KEY,
          JSON.stringify(recentErrors)
        );
      }
    } catch (cleanupError) {
      if (__DEV__) {
        console.error('Failed to cleanup old logs:', cleanupError);
      }
    }
  }

  public async getErrorSummary(): Promise<{
    totalErrors: number;
    criticalErrors: number;
    recentErrors: ErrorLogEntry[];
    errorsByComponent: Record<string, number>;
  }> {
    try {
      const storedErrors = await this.getStoredErrors();
      const last24Hours = Date.now() - (24 * 60 * 60 * 1000);
      const recentErrors = storedErrors.filter(error => 
        new Date(error.timestamp).getTime() > last24Hours
      );

      const criticalErrors = storedErrors.filter(error => 
        error.severity === 'critical'
      ).length;

      const errorsByComponent: Record<string, number> = {};
      storedErrors.forEach(error => {
        const component = error.context.component || 'Unknown';
        errorsByComponent[component] = (errorsByComponent[component] || 0) + 1;
      });

      return {
        totalErrors: storedErrors.length,
        criticalErrors,
        recentErrors: recentErrors.slice(0, 10), // Last 10 recent errors
        errorsByComponent,
      };
    } catch (error) {
      if (__DEV__) {
        console.error('Failed to get error summary:', error);
      }
      return {
        totalErrors: 0,
        criticalErrors: 0,
        recentErrors: [],
        errorsByComponent: {},
      };
    }
  }

  public async clearErrorLogs(): Promise<void> {
    try {
      await AsyncStorage.removeItem(ErrorLoggerService.STORAGE_KEY);
      if (__DEV__) {
        console.log('Error logs cleared');
      }
    } catch (error) {
      if (__DEV__) {
        console.error('Failed to clear error logs:', error);
      }
    }
  }
}

// Export singleton instance
export const ErrorLogger = new ErrorLoggerService();

// Export types for use in other components
export type { ErrorLogEntry, ErrorContext, DeviceInfo, AppInfo };