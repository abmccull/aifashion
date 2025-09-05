import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { NavigationProps } from '@/navigation/navigationUtils';
import { LoadingState, UserProfile } from '@/types';

/**
 * Custom hook for type-safe navigation
 */
export function useTypedNavigation() {
  return useNavigation<NavigationProps>();
}

/**
 * Hook for managing loading states
 */
export function useLoadingState(initialState: LoadingState = 'idle') {
  const [state, setState] = useState<LoadingState>(initialState);

  const setLoading = useCallback(() => setState('loading'), []);
  const setSuccess = useCallback(() => setState('success'), []);
  const setError = useCallback(() => setState('error'), []);
  const setIdle = useCallback(() => setState('idle'), []);

  return {
    state,
    isLoading: state === 'loading',
    isSuccess: state === 'success',
    isError: state === 'error',
    isIdle: state === 'idle',
    setLoading,
    setSuccess,
    setError,
    setIdle,
  };
}

/**
 * Hook for managing async operations
 */
export function useAsync<T, E = any>(
  asyncFunction: () => Promise<T>,
  immediate = true
) {
  const [status, setStatus] = useState<LoadingState>('idle');
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<E | null>(null);

  const execute = useCallback(async () => {
    setStatus('loading');
    setData(null);
    setError(null);

    try {
      const response = await asyncFunction();
      setData(response);
      setStatus('success');
      return response;
    } catch (error) {
      setError(error as E);
      setStatus('error');
      throw error;
    }
  }, [asyncFunction]);

  useEffect(() => {
    if (immediate) {
      execute();
    }
  }, [execute, immediate]);

  return {
    execute,
    status,
    data,
    error,
    isLoading: status === 'loading',
    isSuccess: status === 'success',
    isError: status === 'error',
  };
}

/**
 * Hook for local storage operations
 */
export function useAsyncStorage<T>(key: string, initialValue?: T) {
  const [value, setValue] = useState<T | null>(initialValue || null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadValue = async () => {
      try {
        setIsLoading(true);
        setError(null);
        
        const storedValue = await AsyncStorage.getItem(key);
        if (storedValue !== null) {
          setValue(JSON.parse(storedValue));
        } else if (initialValue !== undefined) {
          setValue(initialValue);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Storage error');
        console.error(`AsyncStorage error for key ${key}:`, err);
      } finally {
        setIsLoading(false);
      }
    };

    loadValue();
  }, [key, initialValue]);

  const setStoredValue = useCallback(async (newValue: T) => {
    try {
      setValue(newValue);
      await AsyncStorage.setItem(key, JSON.stringify(newValue));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Storage error');
      console.error(`AsyncStorage set error for key ${key}:`, err);
    }
  }, [key]);

  const removeValue = useCallback(async () => {
    try {
      setValue(null);
      await AsyncStorage.removeItem(key);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Storage error');
      console.error(`AsyncStorage remove error for key ${key}:`, err);
    }
  }, [key]);

  return {
    value,
    setValue: setStoredValue,
    removeValue,
    isLoading,
    error,
  };
}

/**
 * Hook for debouncing values
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

/**
 * Hook for previous value tracking
 */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>();
  
  useEffect(() => {
    ref.current = value;
  });
  
  return ref.current;
}

/**
 * Hook for mounting status
 */
export function useIsMounted(): () => boolean {
  const isMountedRef = useRef(true);
  const isMounted = useCallback(() => isMountedRef.current, []);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  return isMounted;
}

/**
 * Hook for user authentication state
 */
export function useAuth() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // TODO: Implement actual auth state management
    const checkAuth = async () => {
      try {
        setIsLoading(true);
        // Simulate auth check
        await new Promise(resolve => setTimeout(resolve, 1000));
        setUser(null); // No user by default
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Auth error');
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    // TODO: Implement login
    console.log('Login:', email);
  }, []);

  const logout = useCallback(async () => {
    // TODO: Implement logout
    setUser(null);
  }, []);

  return {
    user,
    isLoading,
    error,
    isAuthenticated: !!user,
    login,
    logout,
  };
}

/**
 * Hook for network connectivity status
 */
export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState(true);

  useEffect(() => {
    // TODO: Implement network status monitoring
    // This would use @react-native-community/netinfo in a real implementation
    console.log('Network status monitoring not implemented');
  }, []);

  return { isConnected };
}

// Export error handling hook
export { default as useErrorHandler } from './useErrorHandler';