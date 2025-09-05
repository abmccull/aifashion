// Performance configuration and constants

export const PERFORMANCE_CONFIG = {
  // Bundle optimization
  BUNDLE: {
    MAX_CHUNK_SIZE: 3 * 1024 * 1024, // 3MB max chunk size
    PRELOAD_CRITICAL_CHUNKS: true,
    LAZY_LOAD_THRESHOLD: 2, // Lazy load components used less than 2 times
    CACHE_SIZE_LIMIT: 100, // Max cached chunks
  },

  // Image optimization
  IMAGES: {
    DEFAULT_QUALITY: 'high' as const,
    PROGRESSIVE_LOADING: true,
    CACHE_SIZE_LIMIT: 500 * 1024 * 1024, // 500MB image cache
    MAX_CACHE_AGE: 7 * 24 * 60 * 60 * 1000, // 7 days
    COMPRESSION_RATIOS: {
      low: 0.3,
      medium: 0.7,
      high: 0.9,
      original: 1.0
    },
    RESIZE_THRESHOLDS: {
      thumbnail: { width: 150, height: 150 },
      small: { width: 300, height: 300 },
      medium: { width: 600, height: 600 },
      large: { width: 1200, height: 1200 }
    }
  },

  // Network and API
  NETWORK: {
    REQUEST_TIMEOUT: 15000, // 15 seconds
    RETRY_ATTEMPTS: 3,
    RETRY_DELAY: 1000, // Initial retry delay
    MAX_RETRY_DELAY: 30000, // Maximum retry delay
    CACHE_TTL: 5 * 60 * 1000, // 5 minutes default cache
    OFFLINE_RETRY_INTERVAL: 30000, // 30 seconds
    MAX_CONCURRENT_REQUESTS: 6,
  },

  // Memory management
  MEMORY: {
    WARNING_THRESHOLD: 0.8, // 80% of heap size
    CRITICAL_THRESHOLD: 0.9, // 90% of heap size
    GC_INTERVAL: 60000, // 1 minute
    CLEANUP_INTERVAL: 5 * 60 * 1000, // 5 minutes
    MAX_CACHE_ENTRIES: 1000,
  },

  // Performance monitoring
  MONITORING: {
    ENABLED: true,
    SAMPLE_RATE: __DEV__ ? 1.0 : 0.1, // 100% in dev, 10% in prod
    MAX_EVENTS: 500,
    FPS_TARGET: 60,
    FRAME_DROP_THRESHOLD: 3, // Consecutive dropped frames
    SLOW_RENDER_THRESHOLD: 16.67, // One frame at 60fps
    SLOW_NAVIGATION_THRESHOLD: 300, // 300ms
    MEMORY_LEAK_THRESHOLD: 1024 * 1024, // 1MB growth per measurement
  },

  // State management
  STATE: {
    PERSIST_THROTTLE: 1000, // 1 second throttle for persistence
    MAX_HISTORY_SIZE: 50,
    SELECTOR_MEMOIZATION: true,
    AUTO_CLEANUP_INTERVAL: 10 * 60 * 1000, // 10 minutes
  },

  // UI and UX
  UI: {
    ANIMATION_DURATION: {
      fast: 200,
      normal: 300,
      slow: 500
    },
    DEBOUNCE_DELAY: 300, // Input debounce
    THROTTLE_DELAY: 100, // Scroll throttle
    INTERSECTION_THRESHOLD: 0.1, // 10% visible for lazy loading
    VIRTUALIZATION_THRESHOLD: 50, // Use virtualization for lists > 50 items
  },

  // Offline functionality
  OFFLINE: {
    ENABLED: true,
    SYNC_INTERVAL: 30000, // 30 seconds
    MAX_RETRY_ATTEMPTS: 5,
    QUEUE_SIZE_LIMIT: 100,
    DATA_RETENTION_DAYS: 30,
    PRIORITY_SYNC_DELAY: 1000, // 1 second for high priority
  },

  // Security and authentication
  SECURITY: {
    BIOMETRIC_TIMEOUT: 30000, // 30 seconds
    SESSION_TIMEOUT: 24 * 60 * 60 * 1000, // 24 hours
    TOKEN_REFRESH_THRESHOLD: 5 * 60 * 1000, // 5 minutes before expiry
    MAX_LOGIN_ATTEMPTS: 5,
    LOCKOUT_DURATION: 15 * 60 * 1000, // 15 minutes
  }
};

// Performance thresholds for different device tiers
export const DEVICE_TIERS = {
  LOW_END: {
    // Older devices, limited RAM
    BUNDLE_SIZE_LIMIT: 2 * 1024 * 1024, // 2MB
    IMAGE_QUALITY: 'medium' as const,
    CACHE_SIZE: 100 * 1024 * 1024, // 100MB
    FPS_TARGET: 30,
    VIRTUALIZATION_THRESHOLD: 20
  },
  
  MID_TIER: {
    // Average modern devices
    BUNDLE_SIZE_LIMIT: 4 * 1024 * 1024, // 4MB
    IMAGE_QUALITY: 'high' as const,
    CACHE_SIZE: 300 * 1024 * 1024, // 300MB
    FPS_TARGET: 60,
    VIRTUALIZATION_THRESHOLD: 50
  },
  
  HIGH_END: {
    // Latest flagship devices
    BUNDLE_SIZE_LIMIT: 8 * 1024 * 1024, // 8MB
    IMAGE_QUALITY: 'original' as const,
    CACHE_SIZE: 500 * 1024 * 1024, // 500MB
    FPS_TARGET: 60,
    VIRTUALIZATION_THRESHOLD: 100
  }
};

// Dynamic configuration based on device capabilities
export const getDeviceOptimizedConfig = (deviceInfo: {
  totalMemory?: number;
  platform: 'ios' | 'android';
  osVersion?: string;
}) => {
  const { totalMemory = 2048, platform } = deviceInfo; // Default 2GB RAM

  // Determine device tier based on RAM
  let tier: keyof typeof DEVICE_TIERS;
  if (totalMemory < 3072) { // < 3GB
    tier = 'LOW_END';
  } else if (totalMemory < 6144) { // < 6GB
    tier = 'MID_TIER';
  } else {
    tier = 'HIGH_END';
  }

  const deviceConfig = DEVICE_TIERS[tier];

  return {
    ...PERFORMANCE_CONFIG,
    // Override with device-specific settings
    BUNDLE: {
      ...PERFORMANCE_CONFIG.BUNDLE,
      MAX_CHUNK_SIZE: deviceConfig.BUNDLE_SIZE_LIMIT
    },
    IMAGES: {
      ...PERFORMANCE_CONFIG.IMAGES,
      DEFAULT_QUALITY: deviceConfig.IMAGE_QUALITY,
      CACHE_SIZE_LIMIT: deviceConfig.CACHE_SIZE
    },
    MONITORING: {
      ...PERFORMANCE_CONFIG.MONITORING,
      FPS_TARGET: deviceConfig.FPS_TARGET
    },
    UI: {
      ...PERFORMANCE_CONFIG.UI,
      VIRTUALIZATION_THRESHOLD: deviceConfig.VIRTUALIZATION_THRESHOLD
    },
    // Platform-specific optimizations
    PLATFORM_SPECIFIC: {
      ios: {
        USE_METAL_ACCELERATION: true,
        BACKGROUND_TASK_LIMIT: 30000, // 30 seconds
        MEMORY_WARNING_CLEANUP: true
      },
      android: {
        USE_VULKAN_ACCELERATION: platform === 'android',
        BACKGROUND_SERVICE_LIMIT: 60000, // 60 seconds
        LOW_MEMORY_KILLER_AWARENESS: true
      }
    }[platform]
  };
};

// Feature flags for performance optimization
export const PERFORMANCE_FEATURES = {
  // Bundle optimization features
  CODE_SPLITTING: true,
  TREE_SHAKING: true,
  DYNAMIC_IMPORTS: true,
  PRELOAD_CRITICAL: true,

  // Image optimization features
  PROGRESSIVE_IMAGES: true,
  WEBP_SUPPORT: true,
  LAZY_LOADING: true,
  RESPONSIVE_IMAGES: true,

  // Caching features
  QUERY_CACHING: true,
  IMAGE_CACHING: true,
  API_RESPONSE_CACHING: true,
  OFFLINE_CACHING: true,

  // Performance monitoring
  PERFORMANCE_METRICS: true,
  FPS_MONITORING: __DEV__,
  MEMORY_MONITORING: __DEV__,
  NETWORK_MONITORING: true,

  // Advanced optimizations
  VIRTUALIZED_LISTS: true,
  MEMOIZATION: true,
  DEBOUNCED_INPUTS: true,
  THROTTLED_SCROLL: true,

  // Experimental features (disable in production if unstable)
  CONCURRENT_FEATURES: __DEV__,
  SUSPENSE_DATA_FETCHING: true,
  AUTOMATIC_BATCHING: true
};

// Performance budgets (fail build if exceeded)
export const PERFORMANCE_BUDGETS = {
  // Bundle size budgets
  TOTAL_BUNDLE_SIZE: 10 * 1024 * 1024, // 10MB total
  MAIN_BUNDLE_SIZE: 3 * 1024 * 1024, // 3MB main bundle
  VENDOR_BUNDLE_SIZE: 2 * 1024 * 1024, // 2MB vendor bundle
  ASSET_SIZE_LIMIT: 500 * 1024, // 500KB per asset

  // Performance budgets
  TIME_TO_INTERACTIVE: 3000, // 3 seconds
  FIRST_CONTENTFUL_PAINT: 1500, // 1.5 seconds
  LARGEST_CONTENTFUL_PAINT: 2500, // 2.5 seconds
  CUMULATIVE_LAYOUT_SHIFT: 0.1,

  // Memory budgets
  MEMORY_USAGE_LIMIT: 150 * 1024 * 1024, // 150MB
  CACHE_SIZE_LIMIT: 100 * 1024 * 1024, // 100MB
  IMAGE_CACHE_LIMIT: 50 * 1024 * 1024, // 50MB

  // Network budgets
  API_RESPONSE_TIME: 2000, // 2 seconds
  IMAGE_LOAD_TIME: 3000, // 3 seconds
  TOTAL_BLOCKING_TIME: 300 // 300ms
};

// Quality thresholds for performance monitoring
export const QUALITY_THRESHOLDS = {
  EXCELLENT: {
    fps: 58, // > 58 FPS
    memoryUsage: 0.6, // < 60% memory usage
    apiResponseTime: 500, // < 500ms API response
    screenTransition: 200, // < 200ms screen transition
    crashRate: 0.001 // < 0.1% crash rate
  },
  
  GOOD: {
    fps: 45, // > 45 FPS
    memoryUsage: 0.75, // < 75% memory usage
    apiResponseTime: 1000, // < 1s API response
    screenTransition: 400, // < 400ms screen transition
    crashRate: 0.005 // < 0.5% crash rate
  },
  
  POOR: {
    fps: 30, // > 30 FPS
    memoryUsage: 0.9, // < 90% memory usage
    apiResponseTime: 2000, // < 2s API response
    screenTransition: 1000, // < 1s screen transition
    crashRate: 0.01 // < 1% crash rate
  }
};

export default PERFORMANCE_CONFIG;