const Joi = require('joi');

// Define environment schema
const envSchema = Joi.object({
  // Application
  NODE_ENV: Joi.string()
    .valid('development', 'staging', 'production', 'test')
    .required(),
  PORT: Joi.number().port().default(3000),
  API_VERSION: Joi.string().default('v1'),
  APP_NAME: Joi.string().required(),
  APP_URL: Joi.string().uri().required(),
  FRONTEND_URL: Joi.string().uri().required(),

  // Database
  SUPABASE_URL: Joi.string().uri().required(),
  SUPABASE_ANON_KEY: Joi.string().required(),
  SUPABASE_SERVICE_KEY: Joi.string().required(),

  // Redis
  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),
  REDIS_DB: Joi.number().min(0).default(0),
  REDIS_KEY_PREFIX: Joi.string().default('nanobana_'),
  REDIS_TLS: Joi.boolean().default(false),
  REDIS_CLUSTER: Joi.boolean().default(false),

  // Authentication
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('1h'),
  REFRESH_TOKEN_EXPIRES_IN: Joi.string().default('7d'),
  SESSION_SECRET: Joi.string().min(32).required(),

  // AI Services
  GEMINI_API_KEY: Joi.string().required(),
  OPENAI_API_KEY: Joi.string().optional(),
  AI_MODEL: Joi.string().default('gemini-pro-vision'),
  AI_TIMEOUT: Joi.number().min(1000).default(30000),
  AI_MAX_RETRIES: Joi.number().min(0).default(3),

  // Image Processing
  MAX_IMAGE_SIZE: Joi.number().min(1024).default(10485760),
  ALLOWED_IMAGE_TYPES: Joi.string().default('image/jpeg,image/png,image/webp'),
  IMAGE_QUALITY: Joi.number().min(1).max(100).default(85),
  THUMBNAIL_SIZE: Joi.string().pattern(/^\d+x\d+$/).default('200x200'),

  // Payment
  STRIPE_SECRET_KEY: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  STRIPE_WEBHOOK_SECRET: Joi.string().optional(),
  APPLE_SHARED_SECRET: Joi.string().optional(),
  GOOGLE_PLAY_SERVICE_ACCOUNT: Joi.string().optional(),

  // Storage
  STORAGE_TYPE: Joi.string().valid('local', 's3').default('local'),
  STORAGE_PATH: Joi.string().when('STORAGE_TYPE', {
    is: 'local',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  S3_BUCKET: Joi.string().when('STORAGE_TYPE', {
    is: 's3',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  S3_REGION: Joi.string().when('STORAGE_TYPE', {
    is: 's3',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  S3_ACCESS_KEY: Joi.string().when('STORAGE_TYPE', {
    is: 's3',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  S3_SECRET_KEY: Joi.string().when('STORAGE_TYPE', {
    is: 's3',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  CDN_URL: Joi.string().uri().optional(),

  // Queue Configuration
  QUEUE_CONCURRENCY: Joi.number().min(1).default(5),
  QUEUE_MAX_RETRIES: Joi.number().min(0).default(3),
  QUEUE_RETRY_DELAY: Joi.number().min(0).default(5000),
  QUEUE_REMOVE_ON_COMPLETE: Joi.number().min(0).default(100),
  QUEUE_REMOVE_ON_FAIL: Joi.number().min(0).default(500),

  // Rate Limiting
  RATE_LIMIT_WINDOW: Joi.number().min(1).default(15),
  RATE_LIMIT_MAX_REQUESTS: Joi.number().min(1).default(100),
  RATE_LIMIT_SKIP_SUCCESSFUL_REQUESTS: Joi.boolean().default(false),
  RATE_LIMIT_REDIS_CLIENT: Joi.boolean().default(false),

  // Monitoring
  SENTRY_DSN: Joi.string().uri().allow('').optional(),
  SENTRY_ENVIRONMENT: Joi.string().default('development'),
  SENTRY_TRACES_SAMPLE_RATE: Joi.number().min(0).max(1).default(0.1),
  SENTRY_PROFILES_SAMPLE_RATE: Joi.number().min(0).max(1).default(0.1),
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'debug')
    .default('info'),
  LOG_FORMAT: Joi.string().valid('json', 'simple').default('json'),
  LOG_DIR: Joi.string().default('./logs'),

  // Datadog
  DATADOG_API_KEY: Joi.string().optional(),
  DATADOG_APP_KEY: Joi.string().optional(),
  DD_ENV: Joi.string().optional(),
  DD_SERVICE: Joi.string().optional(),
  DD_VERSION: Joi.string().optional(),
  DD_TRACE_ENABLED: Joi.boolean().default(false),
  DD_RUNTIME_METRICS_ENABLED: Joi.boolean().default(false),
  DD_PROFILING_ENABLED: Joi.boolean().default(false),

  // New Relic
  NEW_RELIC_APP_NAME: Joi.string().optional(),
  NEW_RELIC_LICENSE_KEY: Joi.string().optional(),
  NEW_RELIC_LOG_LEVEL: Joi.string().optional(),

  // Feature Flags
  FEATURE_VIRTUAL_TRYON: Joi.boolean().default(true),
  FEATURE_SOCIAL_SHARING: Joi.boolean().default(true),
  FEATURE_PREMIUM_FEATURES: Joi.boolean().default(true),
  FEATURE_AB_TESTING: Joi.boolean().default(false),
  FEATURE_FLAG_SERVICE: Joi.string().valid('launchdarkly', 'split', 'none').default('none'),
  LAUNCHDARKLY_SDK_KEY: Joi.string().when('FEATURE_FLAG_SERVICE', {
    is: 'launchdarkly',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),

  // CORS
  CORS_ORIGINS: Joi.string().required(),
  CORS_CREDENTIALS: Joi.boolean().default(true),

  // Security
  BCRYPT_ROUNDS: Joi.number().min(10).max(20).default(12),
  ENCRYPTION_KEY: Joi.string().min(32).required(),
  HMAC_KEY: Joi.string().min(32).required(),
  HELMET_CSP: Joi.boolean().default(false),
  SECURE_COOKIES: Joi.boolean().default(false),

  // Email
  SMTP_HOST: Joi.string().hostname().optional(),
  SMTP_PORT: Joi.number().port().default(587),
  SMTP_USER: Joi.string().optional(),
  SMTP_PASS: Joi.string().optional(),
  EMAIL_FROM: Joi.string().email().optional(),

  // Push Notifications
  FCM_SERVER_KEY: Joi.string().optional(),
  APNS_KEY_ID: Joi.string().optional(),
  APNS_TEAM_ID: Joi.string().optional(),
  APNS_BUNDLE_ID: Joi.string().optional(),
  APNS_PRODUCTION: Joi.boolean().default(false),

  // Cache
  CACHE_TTL: Joi.number().min(0).default(3600),
  CACHE_CHECK_PERIOD: Joi.number().min(0).default(600),
  CACHE_MAX_KEYS: Joi.number().min(0).default(10000),

  // Performance
  CLUSTER_WORKERS: Joi.alternatives().try(
    Joi.string().valid('auto'),
    Joi.number().min(0)
  ).default('auto'),
  KEEP_ALIVE_TIMEOUT: Joi.number().min(0).default(65000),
  HEADERS_TIMEOUT: Joi.number().min(0).default(66000),
  MAX_CONNECTIONS: Joi.number().min(1).default(1000),

  // Backup
  BACKUP_ENABLED: Joi.boolean().default(false),
  BACKUP_SCHEDULE: Joi.string().optional(),
  BACKUP_RETENTION_DAYS: Joi.number().min(1).default(30),
  BACKUP_S3_BUCKET: Joi.string().when('BACKUP_ENABLED', {
    is: true,
    then: Joi.required(),
    otherwise: Joi.optional()
  }),

  // PagerDuty
  PAGERDUTY_INTEGRATION_KEY: Joi.string().optional(),
  PAGERDUTY_SERVICE_ID: Joi.string().optional(),

  // Development Tools
  DEBUG: Joi.boolean().default(false),
  MOCK_PAYMENTS: Joi.boolean().default(false),
  MOCK_AI_RESPONSES: Joi.boolean().default(false),
  DISABLE_RATE_LIMIT: Joi.boolean().default(false),

  // Maintenance Mode
  MAINTENANCE_MODE: Joi.boolean().default(false),
  MAINTENANCE_MESSAGE: Joi.string().optional()
})
  .unknown() // Allow unknown keys for flexibility
  .required();

// Validate environment variables
function validateEnv() {
  const { error, value } = envSchema.validate(process.env, {
    abortEarly: false,
    stripUnknown: true
  });

  if (error) {
    const errors = error.details.map(detail => {
      return `  - ${detail.path.join('.')}: ${detail.message}`;
    }).join('\n');
    
    throw new Error(`Environment validation failed:\n${errors}`);
  }

  return value;
}

// Export validated environment
module.exports = validateEnv;