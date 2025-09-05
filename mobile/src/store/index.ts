import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import { MMKV } from 'react-native-mmkv';

// MMKV instance for persistent storage
const storage = new MMKV({
  id: 'app-storage',
  encryptionKey: 'nano-banana-key'
});

// Custom MMKV storage adapter for Zustand
const mmkvStorage = {
  getItem: (name: string): string | null => {
    const value = storage.getString(name);
    return value ?? null;
  },
  setItem: (name: string, value: string): void => {
    storage.set(name, value);
  },
  removeItem: (name: string): void => {
    storage.delete(name);
  }
};

// User types
export interface User {
  id: string;
  email: string;
  profile?: {
    firstName?: string;
    lastName?: string;
    avatar?: string;
    preferences?: UserPreferences;
  };
  subscription?: {
    tier: 'free' | 'premium' | 'pro';
    expiresAt?: string;
  };
}

export interface UserPreferences {
  notifications: boolean;
  biometricAuth: boolean;
  offlineMode: boolean;
  imageQuality: 'low' | 'medium' | 'high';
  autoSave: boolean;
  darkMode: boolean;
}

// App state types
export interface AppState {
  // User & Auth
  user: User | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  
  // UI State
  isOffline: boolean;
  activeScreen: string;
  isDarkMode: boolean;
  
  // Performance & Cache
  imageCache: Record<string, string>;
  cacheSize: number;
  
  // Error Handling
  errors: Array<{
    id: string;
    message: string;
    timestamp: number;
    severity: 'low' | 'medium' | 'high';
  }>;
  
  // App Settings
  settings: UserPreferences;
  
  // Try-On State
  currentOutfit: any | null;
  tryOnResults: any[];
  processingTryOn: boolean;
  
  // Wardrobe
  wardrobeItems: any[];
  wardrobeLoading: boolean;
}

export interface AppActions {
  // Auth Actions
  setUser: (user: User | null) => void;
  setAuthLoading: (loading: boolean) => void;
  signOut: () => void;
  
  // UI Actions
  setOfflineMode: (offline: boolean) => void;
  setActiveScreen: (screen: string) => void;
  toggleDarkMode: () => void;
  
  // Settings Actions
  updateSettings: (settings: Partial<UserPreferences>) => void;
  
  // Cache Management
  addToImageCache: (key: string, url: string) => void;
  clearImageCache: () => void;
  getCacheSize: () => number;
  
  // Error Management
  addError: (error: { message: string; severity: 'low' | 'medium' | 'high' }) => void;
  clearErrors: () => void;
  removeError: (id: string) => void;
  
  // Try-On Actions
  setCurrentOutfit: (outfit: any) => void;
  addTryOnResult: (result: any) => void;
  setProcessingTryOn: (processing: boolean) => void;
  clearTryOnResults: () => void;
  
  // Wardrobe Actions
  setWardrobeItems: (items: any[]) => void;
  addWardrobeItem: (item: any) => void;
  removeWardrobeItem: (id: string) => void;
  setWardrobeLoading: (loading: boolean) => void;
  
  // Performance Actions
  resetAppState: () => void;
}

const initialState: AppState = {
  user: null,
  isAuthenticated: false,
  authLoading: true,
  isOffline: false,
  activeScreen: 'Home',
  isDarkMode: false,
  imageCache: {},
  cacheSize: 0,
  errors: [],
  settings: {
    notifications: true,
    biometricAuth: false,
    offlineMode: true,
    imageQuality: 'high',
    autoSave: true,
    darkMode: false
  },
  currentOutfit: null,
  tryOnResults: [],
  processingTryOn: false,
  wardrobeItems: [],
  wardrobeLoading: false
};

export const useAppStore = create<AppState & AppActions>()(
  devtools(
    persist(
      (set, get) => ({
        ...initialState,
        
        // Auth Actions
        setUser: (user: User | null) => {
          set({ 
            user, 
            isAuthenticated: !!user,
            authLoading: false 
          }, false, 'setUser');
        },
        
        setAuthLoading: (authLoading: boolean) => {
          set({ authLoading }, false, 'setAuthLoading');
        },
        
        signOut: () => {
          set({
            user: null,
            isAuthenticated: false,
            currentOutfit: null,
            tryOnResults: [],
            wardrobeItems: []
          }, false, 'signOut');
        },
        
        // UI Actions
        setOfflineMode: (isOffline: boolean) => {
          set({ isOffline }, false, 'setOfflineMode');
        },
        
        setActiveScreen: (activeScreen: string) => {
          set({ activeScreen }, false, 'setActiveScreen');
        },
        
        toggleDarkMode: () => {
          const { isDarkMode, settings } = get();
          const newDarkMode = !isDarkMode;
          set({ 
            isDarkMode: newDarkMode,
            settings: { ...settings, darkMode: newDarkMode }
          }, false, 'toggleDarkMode');
        },
        
        // Settings Actions
        updateSettings: (newSettings: Partial<UserPreferences>) => {
          const { settings } = get();
          const updatedSettings = { ...settings, ...newSettings };
          set({ 
            settings: updatedSettings,
            isDarkMode: updatedSettings.darkMode
          }, false, 'updateSettings');
        },
        
        // Cache Management
        addToImageCache: (key: string, url: string) => {
          const { imageCache } = get();
          const MAX_CACHE_SIZE = 100; // Limit cache size
          
          let newCache = { ...imageCache, [key]: url };
          
          // Remove oldest entries if cache is too large
          if (Object.keys(newCache).length > MAX_CACHE_SIZE) {
            const entries = Object.entries(newCache);
            newCache = Object.fromEntries(entries.slice(-MAX_CACHE_SIZE));
          }
          
          set({ 
            imageCache: newCache,
            cacheSize: Object.keys(newCache).length
          }, false, 'addToImageCache');
        },
        
        clearImageCache: () => {
          set({ imageCache: {}, cacheSize: 0 }, false, 'clearImageCache');
        },
        
        getCacheSize: () => {
          return get().cacheSize;
        },
        
        // Error Management
        addError: (error: { message: string; severity: 'low' | 'medium' | 'high' }) => {
          const { errors } = get();
          const newError = {
            id: Date.now().toString(),
            timestamp: Date.now(),
            ...error
          };
          
          // Keep only last 50 errors
          const newErrors = [newError, ...errors].slice(0, 50);
          set({ errors: newErrors }, false, 'addError');
        },
        
        clearErrors: () => {
          set({ errors: [] }, false, 'clearErrors');
        },
        
        removeError: (id: string) => {
          const { errors } = get();
          set({ 
            errors: errors.filter(error => error.id !== id) 
          }, false, 'removeError');
        },
        
        // Try-On Actions
        setCurrentOutfit: (currentOutfit: any) => {
          set({ currentOutfit }, false, 'setCurrentOutfit');
        },
        
        addTryOnResult: (result: any) => {
          const { tryOnResults } = get();
          const newResults = [result, ...tryOnResults].slice(0, 20); // Keep last 20 results
          set({ tryOnResults: newResults }, false, 'addTryOnResult');
        },
        
        setProcessingTryOn: (processingTryOn: boolean) => {
          set({ processingTryOn }, false, 'setProcessingTryOn');
        },
        
        clearTryOnResults: () => {
          set({ tryOnResults: [] }, false, 'clearTryOnResults');
        },
        
        // Wardrobe Actions
        setWardrobeItems: (wardrobeItems: any[]) => {
          set({ wardrobeItems }, false, 'setWardrobeItems');
        },
        
        addWardrobeItem: (item: any) => {
          const { wardrobeItems } = get();
          set({ 
            wardrobeItems: [item, ...wardrobeItems] 
          }, false, 'addWardrobeItem');
        },
        
        removeWardrobeItem: (id: string) => {
          const { wardrobeItems } = get();
          set({ 
            wardrobeItems: wardrobeItems.filter(item => item.id !== id) 
          }, false, 'removeWardrobeItem');
        },
        
        setWardrobeLoading: (wardrobeLoading: boolean) => {
          set({ wardrobeLoading }, false, 'setWardrobeLoading');
        },
        
        // Performance Actions
        resetAppState: () => {
          set(initialState, false, 'resetAppState');
        }
      }),
      {
        name: 'app-storage',
        storage: mmkvStorage,
        partialize: (state) => ({
          // Only persist essential state
          user: state.user,
          isAuthenticated: state.isAuthenticated,
          settings: state.settings,
          isDarkMode: state.isDarkMode,
          wardrobeItems: state.wardrobeItems.slice(0, 50), // Limit persisted wardrobe items
          tryOnResults: state.tryOnResults.slice(0, 10) // Limit persisted try-on results
        })
      }
    ),
    {
      name: 'app-store',
      enabled: __DEV__ // Only enable devtools in development
    }
  )
);

// Selectors for optimized component re-renders
export const useUser = () => useAppStore(state => state.user);
export const useAuth = () => useAppStore(state => ({
  user: state.user,
  isAuthenticated: state.isAuthenticated,
  authLoading: state.authLoading
}));
export const useUI = () => useAppStore(state => ({
  isOffline: state.isOffline,
  activeScreen: state.activeScreen,
  isDarkMode: state.isDarkMode
}));
export const useSettings = () => useAppStore(state => state.settings);
export const useErrors = () => useAppStore(state => state.errors);
export const useTryOn = () => useAppStore(state => ({
  currentOutfit: state.currentOutfit,
  tryOnResults: state.tryOnResults,
  processingTryOn: state.processingTryOn
}));
export const useWardrobe = () => useAppStore(state => ({
  items: state.wardrobeItems,
  loading: state.wardrobeLoading
}));

// Action selectors
export const useAppActions = () => useAppStore(state => ({
  setUser: state.setUser,
  setAuthLoading: state.setAuthLoading,
  signOut: state.signOut,
  setOfflineMode: state.setOfflineMode,
  setActiveScreen: state.setActiveScreen,
  toggleDarkMode: state.toggleDarkMode,
  updateSettings: state.updateSettings,
  addError: state.addError,
  clearErrors: state.clearErrors,
  removeError: state.removeError,
  setCurrentOutfit: state.setCurrentOutfit,
  addTryOnResult: state.addTryOnResult,
  setProcessingTryOn: state.setProcessingTryOn,
  setWardrobeItems: state.setWardrobeItems,
  addWardrobeItem: state.addWardrobeItem,
  removeWardrobeItem: state.removeWardrobeItem,
  setWardrobeLoading: state.setWardrobeLoading
}));