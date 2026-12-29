import Constants from 'expo-constants';

// Environment configuration interface
export interface AppConfig {
  supabase: {
    url: string;
    anonKey: string;
  };
  api: {
    baseUrl: string;
    timeout: number;
  };
  app: {
    name: string;
    version: string;
    environment: string;
  };
  features: {
    debugMode: boolean;
    mockPayments: boolean;
    analytics: boolean;
  };
}

// Default configuration (fallback values)
const defaultConfig: AppConfig = {
  supabase: {
    url: '',
    anonKey: '',
  },
  api: {
    baseUrl: 'http://localhost:3000',
    timeout: 30000,
  },
  app: {
    name: 'StyleTryOn',
    version: '1.0.0',
    environment: 'development',
  },
  features: {
    debugMode: __DEV__,
    mockPayments: __DEV__,
    analytics: !__DEV__,
  },
};

// Get configuration from Expo Constants (set via app.config.js)
function getConfigFromConstants(): Partial<AppConfig> {
  const extra = Constants.expoConfig?.extra || {};
  
  return {
    supabase: {
      url: extra.SUPABASE_URL || '',
      anonKey: extra.SUPABASE_ANON_KEY || '',
    },
    api: {
      baseUrl: extra.API_BASE_URL || defaultConfig.api.baseUrl,
      timeout: extra.API_TIMEOUT || defaultConfig.api.timeout,
    },
    app: {
      name: extra.APP_NAME || defaultConfig.app.name,
      version: extra.APP_VERSION || defaultConfig.app.version,
      environment: extra.NODE_ENV || defaultConfig.app.environment,
    },
    features: {
      debugMode: extra.DEBUG_MODE !== undefined ? extra.DEBUG_MODE : defaultConfig.features.debugMode,
      mockPayments: extra.MOCK_PAYMENTS !== undefined ? extra.MOCK_PAYMENTS : defaultConfig.features.mockPayments,
      analytics: extra.ANALYTICS_ENABLED !== undefined ? extra.ANALYTICS_ENABLED : defaultConfig.features.analytics,
    },
  };
}

// Merge configurations with validation
function createConfig(): AppConfig {
  const configFromConstants = getConfigFromConstants();
  
  const config: AppConfig = {
    ...defaultConfig,
    ...configFromConstants,
    supabase: {
      ...defaultConfig.supabase,
      ...configFromConstants.supabase,
    },
    api: {
      ...defaultConfig.api,
      ...configFromConstants.api,
    },
    app: {
      ...defaultConfig.app,
      ...configFromConstants.app,
    },
    features: {
      ...defaultConfig.features,
      ...configFromConstants.features,
    },
  };

  // Validate required configuration. Tests and local typecheck can run without secrets.
  const isTestEnv = process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID !== undefined;
  if (!config.supabase.url) {
    if (isTestEnv) {
      config.supabase.url = 'https://test.supabase.co';
    } else {
      throw new Error('SUPABASE_URL is required but not provided in configuration');
    }
  }

  if (!config.supabase.anonKey) {
    if (isTestEnv) {
      config.supabase.anonKey = 'test-anon-key';
    } else {
      throw new Error('SUPABASE_ANON_KEY is required but not provided in configuration');
    }
  }

  // Validate URL format
  try {
    new URL(config.supabase.url);
  } catch {
    throw new Error('SUPABASE_URL must be a valid URL');
  }

  // Validate environment
  const validEnvironments = ['development', 'staging', 'production'];
  if (!validEnvironments.includes(config.app.environment)) {
    console.warn(`Invalid environment "${config.app.environment}". Defaulting to "development"`);
    config.app.environment = 'development';
  }

  return config;
}

// Export the configuration
export const config = createConfig();

// Helper functions for environment checking
export const isDevelopment = config.app.environment === 'development';
export const isStaging = config.app.environment === 'staging';
export const isProduction = config.app.environment === 'production';

// Log configuration in development (without sensitive data)
if (isDevelopment && config.features.debugMode) {
  console.log('App Configuration:', {
    api: config.api,
    app: config.app,
    features: config.features,
    supabase: {
      url: config.supabase.url,
      anonKey: config.supabase.anonKey ? '[REDACTED]' : 'NOT_SET',
    },
  });
}