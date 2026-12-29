const Joi = require('joi');
require('dotenv').config();

// Environment validation schema
const envSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  HOST: Joi.string().default('localhost'),
  
  // CORS
  CORS_ORIGINS: Joi.string().default('http://localhost:3000,http://localhost:19006'),
  
  // Supabase
  SUPABASE_URL: Joi.string().uri().required(),
  SUPABASE_ANON_KEY: Joi.string().required(),
  SUPABASE_SERVICE_KEY: Joi.string().required(),
  
  // Redis
  REDIS_URL: Joi.string().default('redis://localhost:6379'),
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().optional(),
  REDIS_DB: Joi.number().default(0),
  
  // JWT - Enhanced security requirements
  JWT_SECRET: Joi.string()
    .min(process.env.NODE_ENV === 'test' ? 32 : 64)
    .when('NODE_ENV', {
      is: 'test',
      then: Joi.string().required(),
      otherwise: Joi.string()
        .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#]).*$/)
        .required()
        .messages({
          'string.pattern.base': 'JWT_SECRET must contain uppercase, lowercase, numbers, and special characters'
        })
    })
    .messages({
      'string.min': `JWT_SECRET must be at least ${process.env.NODE_ENV === 'test' ? 32 : 64} characters long`,
      'any.required': 'JWT_SECRET is required for security'
    }),
  JWT_EXPIRES_IN: Joi.string().default('15m'), // Reduced from 24h for better security
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
  JWT_ROTATION_INTERVAL: Joi.string().default('30d'), // New: force rotation every 30 days
  JWT_ALGORITHM: Joi.string().default('HS512'), // Use stronger algorithm
  
  // AI Integration
  GEMINI_API_KEY: Joi.string().optional(),
  GEMINI_API_URL: Joi.string().uri().default('https://generativelanguage.googleapis.com/v1beta'),
  AI_WORKER_CONCURRENCY: Joi.number().default(5),
  AI_REQUEST_TIMEOUT: Joi.number().default(30000),
  AI_RENDER_SERVICE_URL: Joi.string().uri().optional(),
  AI_RENDER_API_KEY: Joi.string().optional(),
  BACKGROUND_REMOVAL_API_URL: Joi.string().uri().optional(),
  REMOVEBG_API_KEY: Joi.string().optional(),
  
  // Payment Processing
  STRIPE_SECRET_KEY: Joi.string().required(),
  STRIPE_WEBHOOK_SECRET: Joi.string().required(),
  STRIPE_PUBLISHABLE_KEY: Joi.string().required(),
  
  // Store Validation
  APPLE_SHARED_SECRET: Joi.string().optional(),
  APPLE_WEBHOOK_SECRET: Joi.string().optional(),
  GOOGLE_SERVICE_ACCOUNT_KEY: Joi.string().optional(),
  GOOGLE_PLAY_SERVICE_ACCOUNT_KEY: Joi.string().optional(),
  GOOGLE_PLAY_PACKAGE_NAME: Joi.string().optional(),
  GOOGLE_PLAY_WEBHOOK_SECRET: Joi.string().optional(),
  
  // Image Processing
  MAX_FILE_SIZE: Joi.number().default(10485760), // 10MB
  ALLOWED_MIME_TYPES: Joi.string().default('image/jpeg,image/png,image/webp'),
  IMAGE_QUALITY: Joi.number().min(1).max(100).default(85),
  THUMBNAIL_SIZE: Joi.number().default(300),
  
  // Queue Configuration
  QUEUE_CONCURRENCY: Joi.number().default(10),
  QUEUE_MAX_ATTEMPTS: Joi.number().default(3),
  QUEUE_BACKOFF_DELAY: Joi.number().default(5000),
  QUEUE_RENDER_CONCURRENCY: Joi.number().default(2),
  QUEUE_LOOKS_CONCURRENCY: Joi.number().default(3),
  QUEUE_IMAGE_CONCURRENCY: Joi.number().default(5),
  QUEUE_EMAIL_CONCURRENCY: Joi.number().default(2),
  QUEUE_WEBHOOK_CONCURRENCY: Joi.number().default(3),
  
  // Monitoring
  SENTRY_DSN: Joi.string().uri().optional(),
  LOG_LEVEL: Joi.string()
    .valid('error', 'warn', 'info', 'debug')
    .default('info'),
  LOG_FILE_PATH: Joi.string().default('./logs/app.log'),
  
  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: Joi.number().default(900000), // 15 minutes
  RATE_LIMIT_MAX_REQUESTS: Joi.number().default(1000),
  
  // Security
  BCRYPT_ROUNDS: Joi.number().default(12),
  SESSION_SECRET: Joi.string().min(32).required(),
  TRUST_PROXY: Joi.alternatives().try(
    Joi.number(),
    Joi.string(),
    Joi.boolean()
  ).default(1),
  
  // File Upload
  UPLOAD_MAX_SIZE: Joi.number().default(10485760), // 10MB
  UPLOAD_TEMP_DIR: Joi.string().default('./temp/uploads'),
  
  // Database
  DB_POOL_MIN: Joi.number().default(2),
  DB_POOL_MAX: Joi.number().default(10),
  DB_TIMEOUT: Joi.number().default(30000),
  
  // Email Service
  SMTP_HOST: Joi.string().optional(),
  SMTP_PORT: Joi.number().default(587),
  SMTP_USER: Joi.string().optional(),
  SMTP_PASS: Joi.string().optional(),
  SMTP_FROM: Joi.string().email().optional(),
  
  // Webhook Configuration
  WEBHOOK_SECRET: Joi.string().optional(),
  WEBHOOK_TIMEOUT: Joi.number().default(30000),
  
  // Clustering
  CLUSTER_WORKERS: Joi.number().optional(),
  
  // Health Check
  HEALTH_CHECK_ENABLED: Joi.boolean().default(true),
  HEALTH_CHECK_INTERVAL: Joi.number().default(30000)
}).unknown(true);

// Empty assignments in a copied .env file should behave like unset optional keys.
const rawEnv = { ...process.env };
for (const [key, value] of Object.entries(rawEnv)) {
  if (value === '') {
    delete rawEnv[key];
  }
}

// Validate environment variables
const { error, value: envVars } = envSchema.validate(rawEnv);

if (error) {
  throw new Error(`Config validation error: ${error.message}`);
}

// Export validated configuration
module.exports = {
  NODE_ENV: envVars.NODE_ENV,
  PORT: envVars.PORT,
  HOST: envVars.HOST,
  
  // CORS
  CORS_ORIGINS: envVars.CORS_ORIGINS.split(',').map(origin => origin.trim()),
  
  // Supabase
  SUPABASE: {
    URL: envVars.SUPABASE_URL,
    ANON_KEY: envVars.SUPABASE_ANON_KEY,
    SERVICE_KEY: envVars.SUPABASE_SERVICE_KEY
  },
  
  // Redis
  REDIS: {
    URL: envVars.REDIS_URL,
    HOST: envVars.REDIS_HOST,
    PORT: envVars.REDIS_PORT,
    PASSWORD: envVars.REDIS_PASSWORD,
    DB: envVars.REDIS_DB
  },
  
  // JWT
  JWT: {
    SECRET: envVars.JWT_SECRET,
    EXPIRES_IN: envVars.JWT_EXPIRES_IN,
    REFRESH_EXPIRES_IN: envVars.JWT_REFRESH_EXPIRES_IN,
    ROTATION_INTERVAL: envVars.JWT_ROTATION_INTERVAL,
    ALGORITHM: envVars.JWT_ALGORITHM
  },
  
  // AI Integration
  GEMINI_API_KEY: envVars.GEMINI_API_KEY,
  GEMINI_API_URL: envVars.GEMINI_API_URL,
  AI_RENDER_SERVICE_URL: envVars.AI_RENDER_SERVICE_URL,
  AI_RENDER_API_KEY: envVars.AI_RENDER_API_KEY,
  BACKGROUND_REMOVAL_API_URL: envVars.BACKGROUND_REMOVAL_API_URL,
  REMOVEBG_API_KEY: envVars.REMOVEBG_API_KEY,
  AI: {
    WORKER_CONCURRENCY: envVars.AI_WORKER_CONCURRENCY,
    REQUEST_TIMEOUT: envVars.AI_REQUEST_TIMEOUT
  },
  
  // Payment Processing
  STRIPE: {
    SECRET_KEY: envVars.STRIPE_SECRET_KEY,
    WEBHOOK_SECRET: envVars.STRIPE_WEBHOOK_SECRET,
    PUBLISHABLE_KEY: envVars.STRIPE_PUBLISHABLE_KEY
  },
  
  // Store Validation
  APPLE_SHARED_SECRET: envVars.APPLE_SHARED_SECRET,
  APPLE_WEBHOOK_SECRET: envVars.APPLE_WEBHOOK_SECRET,
  GOOGLE_PLAY_SERVICE_ACCOUNT_KEY: envVars.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY,
  GOOGLE_PLAY_PACKAGE_NAME: envVars.GOOGLE_PLAY_PACKAGE_NAME,
  GOOGLE_PLAY_WEBHOOK_SECRET: envVars.GOOGLE_PLAY_WEBHOOK_SECRET,
  STORE: {
    APPLE_SHARED_SECRET: envVars.APPLE_SHARED_SECRET,
    GOOGLE_SERVICE_ACCOUNT_KEY: envVars.GOOGLE_SERVICE_ACCOUNT_KEY
  },
  
  // Image Processing
  IMAGE: {
    MAX_FILE_SIZE: envVars.MAX_FILE_SIZE,
    ALLOWED_MIME_TYPES: envVars.ALLOWED_MIME_TYPES.split(',').map(type => type.trim()),
    QUALITY: envVars.IMAGE_QUALITY,
    THUMBNAIL_SIZE: envVars.THUMBNAIL_SIZE
  },
  
  // Queue Configuration
  QUEUE: {
    CONCURRENCY: envVars.QUEUE_CONCURRENCY,
    MAX_ATTEMPTS: envVars.QUEUE_MAX_ATTEMPTS,
    BACKOFF_DELAY: envVars.QUEUE_BACKOFF_DELAY,
    RENDER_CONCURRENCY: envVars.QUEUE_RENDER_CONCURRENCY,
    LOOKS_CONCURRENCY: envVars.QUEUE_LOOKS_CONCURRENCY,
    IMAGE_CONCURRENCY: envVars.QUEUE_IMAGE_CONCURRENCY,
    EMAIL_CONCURRENCY: envVars.QUEUE_EMAIL_CONCURRENCY,
    WEBHOOK_CONCURRENCY: envVars.QUEUE_WEBHOOK_CONCURRENCY
  },
  
  // Monitoring
  MONITORING: {
    SENTRY_DSN: envVars.SENTRY_DSN,
    LOG_LEVEL: envVars.LOG_LEVEL,
    LOG_FILE_PATH: envVars.LOG_FILE_PATH
  },
  
  // Rate Limiting
  RATE_LIMIT: {
    WINDOW_MS: envVars.RATE_LIMIT_WINDOW_MS,
    MAX_REQUESTS: envVars.RATE_LIMIT_MAX_REQUESTS
  },
  
  // Security
  TRUST_PROXY: envVars.TRUST_PROXY,
  SECURITY: {
    BCRYPT_ROUNDS: envVars.BCRYPT_ROUNDS,
    SESSION_SECRET: envVars.SESSION_SECRET
  },
  
  // File Upload
  UPLOAD: {
    MAX_SIZE: envVars.UPLOAD_MAX_SIZE,
    TEMP_DIR: envVars.UPLOAD_TEMP_DIR
  },
  
  // Database
  DATABASE: {
    POOL_MIN: envVars.DB_POOL_MIN,
    POOL_MAX: envVars.DB_POOL_MAX,
    TIMEOUT: envVars.DB_TIMEOUT
  },
  
  // Email Service
  EMAIL: {
    SMTP_HOST: envVars.SMTP_HOST,
    SMTP_PORT: envVars.SMTP_PORT,
    SMTP_USER: envVars.SMTP_USER,
    SMTP_PASS: envVars.SMTP_PASS,
    SMTP_FROM: envVars.SMTP_FROM
  },
  
  // Webhook Configuration
  WEBHOOK: {
    SECRET: envVars.WEBHOOK_SECRET,
    TIMEOUT: envVars.WEBHOOK_TIMEOUT
  },
  
  // Clustering
  CLUSTER_WORKERS: envVars.CLUSTER_WORKERS,
  
  // Health Check
  HEALTH_CHECK: {
    ENABLED: envVars.HEALTH_CHECK_ENABLED,
    INTERVAL: envVars.HEALTH_CHECK_INTERVAL
  }
};