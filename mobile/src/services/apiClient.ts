import axios, { 
  AxiosInstance, 
  AxiosRequestConfig, 
  AxiosResponse, 
  AxiosError 
} from 'axios';
import NetInfo from '@react-native-community/netinfo';
import { MMKV } from 'react-native-mmkv';
import { useAppStore } from '../store';
import { supabase } from './supabase';

// MMKV instance for request caching
const requestCache = new MMKV({
  id: 'api-cache',
  encryptionKey: 'api-cache-key'
});

// Network status tracking
let isNetworkAvailable = true;
NetInfo.addEventListener(state => {
  isNetworkAvailable = state.isConnected ?? false;
});

// Error types for better error handling
export enum ApiErrorType {
  NETWORK_ERROR = 'NETWORK_ERROR',
  TIMEOUT_ERROR = 'TIMEOUT_ERROR',
  SERVER_ERROR = 'SERVER_ERROR',
  CLIENT_ERROR = 'CLIENT_ERROR',
  AUTH_ERROR = 'AUTH_ERROR',
  RATE_LIMIT_ERROR = 'RATE_LIMIT_ERROR',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  UNKNOWN_ERROR = 'UNKNOWN_ERROR'
}

export interface ApiError {
  type: ApiErrorType;
  message: string;
  status?: number;
  code?: string;
  details?: any;
  retryable: boolean;
  timestamp: number;
}

// Retry configuration
interface RetryConfig {
  maxRetries: number;
  initialDelay: number;
  maxDelay: number;
  backoffFactor: number;
  retryableErrors: ApiErrorType[];
}

const defaultRetryConfig: RetryConfig = {
  maxRetries: 3,
  initialDelay: 1000,
  maxDelay: 30000,
  backoffFactor: 2,
  retryableErrors: [
    ApiErrorType.NETWORK_ERROR,
    ApiErrorType.TIMEOUT_ERROR,
    ApiErrorType.SERVER_ERROR
  ]
};

// Request queue for offline scenarios
interface QueuedRequest {
  id: string;
  config: AxiosRequestConfig;
  timestamp: number;
  priority: 'low' | 'medium' | 'high';
  retryCount: number;
}

class ApiClient {
  private instance: AxiosInstance;
  private requestQueue: QueuedRequest[] = [];
  private isProcessingQueue = false;
  private baseURL: string;

  constructor(baseURL: string) {
    this.baseURL = baseURL;
    this.instance = this.createInstance();
    this.setupInterceptors();
    this.startQueueProcessor();
  }

  private createInstance(): AxiosInstance {
    return axios.create({
      baseURL: this.baseURL,
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    });
  }

  private setupInterceptors(): void {
    // Request interceptor
    this.instance.interceptors.request.use(
      async (config) => {
        // Add auth token
        const session = await supabase.auth.getSession();
        if (session.data.session?.access_token) {
          config.headers.Authorization = `Bearer ${session.data.session.access_token}`;
        }

        // Add request ID for tracking
        config.metadata = {
          requestId: this.generateRequestId(),
          startTime: Date.now()
        };

        // Log request in development
        if (__DEV__) {
          console.log('API Request:', {
            method: config.method?.toUpperCase(),
            url: config.url,
            requestId: config.metadata.requestId
          });
        }

        return config;
      },
      (error) => {
        return Promise.reject(this.handleError(error));
      }
    );

    // Response interceptor
    this.instance.interceptors.response.use(
      (response) => {
        const duration = Date.now() - response.config.metadata?.startTime;
        
        if (__DEV__) {
          console.log('API Response:', {
            method: response.config.method?.toUpperCase(),
            url: response.config.url,
            status: response.status,
            duration: `${duration}ms`,
            requestId: response.config.metadata?.requestId
          });
        }

        return response;
      },
      async (error) => {
        const apiError = this.handleError(error);
        
        // Handle auth errors
        if (apiError.type === ApiErrorType.AUTH_ERROR) {
          await this.handleAuthError();
        }

        return Promise.reject(apiError);
      }
    );
  }

  private handleError(error: any): ApiError {
    const baseError: Partial<ApiError> = {
      timestamp: Date.now(),
      details: error
    };

    if (error.response) {
      // Server responded with error status
      const status = error.response.status;
      
      if (status >= 400 && status < 500) {
        return {
          ...baseError,
          type: status === 401 ? ApiErrorType.AUTH_ERROR : 
                status === 429 ? ApiErrorType.RATE_LIMIT_ERROR :
                status >= 400 && status < 422 ? ApiErrorType.CLIENT_ERROR :
                ApiErrorType.VALIDATION_ERROR,
          message: error.response.data?.message || error.message,
          status,
          code: error.response.data?.code,
          retryable: status >= 500 || status === 429
        } as ApiError;
      } else if (status >= 500) {
        return {
          ...baseError,
          type: ApiErrorType.SERVER_ERROR,
          message: error.response.data?.message || 'Server error occurred',
          status,
          retryable: true
        } as ApiError;
      }
    } else if (error.request) {
      // Network error
      return {
        ...baseError,
        type: error.code === 'ECONNABORTED' ? 
              ApiErrorType.TIMEOUT_ERROR : 
              ApiErrorType.NETWORK_ERROR,
        message: error.code === 'ECONNABORTED' ? 
                'Request timeout' : 
                'Network connection failed',
        retryable: true
      } as ApiError;
    }

    return {
      ...baseError,
      type: ApiErrorType.UNKNOWN_ERROR,
      message: error.message || 'An unknown error occurred',
      retryable: false
    } as ApiError;
  }

  private async handleAuthError(): Promise<void> {
    try {
      // Attempt to refresh the session
      const { data, error } = await supabase.auth.refreshSession();
      
      if (error || !data.session) {
        // Sign out user if refresh fails
        useAppStore.getState().signOut();
        await supabase.auth.signOut();
      }
    } catch (error) {
      console.error('Auth refresh failed:', error);
      useAppStore.getState().signOut();
    }
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private calculateBackoffDelay(
    attempt: number, 
    config: RetryConfig = defaultRetryConfig
  ): number {
    const delay = config.initialDelay * Math.pow(config.backoffFactor, attempt - 1);
    return Math.min(delay, config.maxDelay);
  }

  private async retryRequest<T>(
    requestFn: () => Promise<T>,
    config: RetryConfig = defaultRetryConfig
  ): Promise<T> {
    let lastError: ApiError;
    
    for (let attempt = 1; attempt <= config.maxRetries + 1; attempt++) {
      try {
        return await requestFn();
      } catch (error) {
        lastError = error as ApiError;
        
        // Don't retry if error is not retryable or max retries reached
        if (!lastError.retryable || attempt > config.maxRetries) {
          break;
        }

        // Don't retry if error type is not in retryable list
        if (!config.retryableErrors.includes(lastError.type)) {
          break;
        }

        const delay = this.calculateBackoffDelay(attempt, config);
        console.warn(`Request failed, retrying in ${delay}ms (attempt ${attempt}/${config.maxRetries})`, {
          error: lastError.message,
          type: lastError.type
        });

        await this.delay(delay);
      }
    }

    // Add error to global store
    useAppStore.getState().addError({
      message: lastError!.message,
      severity: this.getErrorSeverity(lastError!)
    });

    throw lastError!;
  }

  private getErrorSeverity(error: ApiError): 'low' | 'medium' | 'high' {
    switch (error.type) {
      case ApiErrorType.AUTH_ERROR:
      case ApiErrorType.SERVER_ERROR:
        return 'high';
      case ApiErrorType.CLIENT_ERROR:
      case ApiErrorType.VALIDATION_ERROR:
        return 'medium';
      default:
        return 'low';
    }
  }

  // Queue management for offline scenarios
  private addToQueue(
    config: AxiosRequestConfig, 
    priority: 'low' | 'medium' | 'high' = 'medium'
  ): string {
    const queuedRequest: QueuedRequest = {
      id: this.generateRequestId(),
      config,
      timestamp: Date.now(),
      priority,
      retryCount: 0
    };

    this.requestQueue.push(queuedRequest);
    this.sortQueue();
    
    return queuedRequest.id;
  }

  private sortQueue(): void {
    const priorityOrder = { high: 3, medium: 2, low: 1 };
    this.requestQueue.sort((a, b) => {
      // Sort by priority first, then by timestamp
      const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
      return priorityDiff !== 0 ? priorityDiff : a.timestamp - b.timestamp;
    });
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || !isNetworkAvailable) return;
    
    this.isProcessingQueue = true;
    
    while (this.requestQueue.length > 0 && isNetworkAvailable) {
      const request = this.requestQueue.shift()!;
      
      try {
        await this.instance(request.config);
        console.log('Queued request completed:', request.id);
      } catch (error) {
        console.error('Queued request failed:', request.id, error);
        
        // Retry failed requests up to 3 times
        if (request.retryCount < 3) {
          request.retryCount++;
          this.requestQueue.unshift(request);
          await this.delay(1000 * request.retryCount);
        }
      }
      
      // Small delay between requests to prevent overwhelming
      await this.delay(100);
    }
    
    this.isProcessingQueue = false;
  }

  private startQueueProcessor(): void {
    // Process queue when network becomes available
    NetInfo.addEventListener(state => {
      if (state.isConnected && this.requestQueue.length > 0) {
        this.processQueue();
      }
    });
  }

  // Public API methods with enhanced error handling
  async get<T>(
    url: string, 
    config?: AxiosRequestConfig,
    retryConfig?: Partial<RetryConfig>
  ): Promise<AxiosResponse<T>> {
    return this.retryRequest(
      () => this.instance.get<T>(url, config),
      { ...defaultRetryConfig, ...retryConfig }
    );
  }

  async post<T>(
    url: string, 
    data?: any, 
    config?: AxiosRequestConfig,
    retryConfig?: Partial<RetryConfig>
  ): Promise<AxiosResponse<T>> {
    if (!isNetworkAvailable && config?.queueWhenOffline) {
      const requestId = this.addToQueue({ 
        method: 'POST', 
        url, 
        data, 
        ...config 
      }, config.priority || 'medium');
      
      return Promise.resolve({
        data: { requestId } as any,
        status: 202,
        statusText: 'Queued',
        headers: {},
        config: config as any
      });
    }

    return this.retryRequest(
      () => this.instance.post<T>(url, data, config),
      { ...defaultRetryConfig, ...retryConfig }
    );
  }

  async put<T>(
    url: string, 
    data?: any, 
    config?: AxiosRequestConfig,
    retryConfig?: Partial<RetryConfig>
  ): Promise<AxiosResponse<T>> {
    if (!isNetworkAvailable && config?.queueWhenOffline) {
      const requestId = this.addToQueue({ 
        method: 'PUT', 
        url, 
        data, 
        ...config 
      }, config.priority || 'medium');
      
      return Promise.resolve({
        data: { requestId } as any,
        status: 202,
        statusText: 'Queued',
        headers: {},
        config: config as any
      });
    }

    return this.retryRequest(
      () => this.instance.put<T>(url, data, config),
      { ...defaultRetryConfig, ...retryConfig }
    );
  }

  async delete<T>(
    url: string, 
    config?: AxiosRequestConfig,
    retryConfig?: Partial<RetryConfig>
  ): Promise<AxiosResponse<T>> {
    return this.retryRequest(
      () => this.instance.delete<T>(url, config),
      { ...defaultRetryConfig, ...retryConfig }
    );
  }

  // Cache management
  async getCached<T>(key: string): Promise<T | null> {
    try {
      const cached = requestCache.getString(key);
      if (cached) {
        const data = JSON.parse(cached);
        const isExpired = Date.now() - data.timestamp > (5 * 60 * 1000); // 5 minutes
        return isExpired ? null : data.value;
      }
    } catch (error) {
      console.warn('Cache read error:', error);
    }
    return null;
  }

  async setCached<T>(key: string, value: T): Promise<void> {
    try {
      const cacheEntry = {
        value,
        timestamp: Date.now()
      };
      requestCache.set(key, JSON.stringify(cacheEntry));
    } catch (error) {
      console.warn('Cache write error:', error);
    }
  }

  clearCache(): void {
    requestCache.clearAll();
  }

  // Queue management methods
  getQueueLength(): number {
    return this.requestQueue.length;
  }

  clearQueue(): void {
    this.requestQueue = [];
  }

  getQueueStatus() {
    return {
      length: this.requestQueue.length,
      isProcessing: this.isProcessingQueue,
      isOnline: isNetworkAvailable
    };
  }
}

// Create the main API client instance
export const apiClient = new ApiClient(process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000/api');

export default apiClient;