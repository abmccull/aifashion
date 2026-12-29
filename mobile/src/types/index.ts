// Navigation types
export type RootStackParamList = {
  Home: undefined;
  Main: undefined;
  Camera: undefined;
  Preview: { imageUri: string; type: 'user' | 'outfit' };
  MyLooks: undefined;
  OutfitCapture: undefined;
  TryOnResult: { userImageUri: string; outfitImageUri: string };
  Wardrobe: undefined;
  Paywall: undefined;
  Settings: undefined;
};

// Tab navigation types
export type TabParamList = {
  HomeTab: undefined;
  WardrobeTab: undefined;
  MyLooksTab: undefined;
  SettingsTab: undefined;
};

// Screen names for type safety
export type ScreenName = keyof RootStackParamList;

// Fashion try-on types
export interface UserLook {
  id: string;
  imageUri: string;
  name?: string;
  isDefault: boolean;
  createdAt: Date;
}

export interface OutfitItem {
  id: string;
  imageUri: string;
  category: FashionCategory;
  color?: string;
  brand?: string;
  description?: string;
  createdAt: Date;
}

export interface TryOnResult {
  id: string;
  userLookId: string;
  outfitItemId: string;
  resultImageUri: string;
  confidence: number;
  createdAt: Date;
  saved: boolean;
  styleRecommendations: string[];
}

export enum FashionCategory {
  TOPS = 'tops',
  BOTTOMS = 'bottoms',
  DRESSES = 'dresses',
  OUTERWEAR = 'outerwear',
  ACCESSORIES = 'accessories',
  SHOES = 'shoes',
}

export interface WardrobeItem {
  id: string;
  tryOnResult: TryOnResult;
  name?: string;
  tags: string[];
  favorite: boolean;
  createdAt: Date;
}

// User subscription types
export interface Subscription {
  id: string;
  userId: string;
  planId: string;
  status: SubscriptionStatus;
  startDate: Date;
  endDate: Date;
  autoRenew: boolean;
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
  TRIAL = 'trial',
}

// User profile types
export interface UserProfile {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  createdAt: Date;
  subscription?: Subscription;
  tryOnCount: number;
  preferences: UserPreferences;
}

export interface UserPreferences {
  notifications: boolean;
  cameraFlash: boolean;
  autoSave: boolean;
  styleAlerts: boolean;
  theme: 'light' | 'dark' | 'system';
  favoriteCategories: FashionCategory[];
}

// API response types
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  message?: string;
}

// Camera types
export interface CameraSettings {
  flashMode: 'on' | 'off' | 'auto';
  quality: number;
  ratio: string;
}

// Error types
export interface AppError {
  code: string;
  message: string;
  details?: any;
}

// Loading states
export type LoadingState = 'idle' | 'loading' | 'success' | 'error';