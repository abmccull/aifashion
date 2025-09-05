#!/usr/bin/env node

/**
 * Secure Credential Generator
 * Generates cryptographically secure secrets for different environments
 * 
 * Usage:
 * node src/scripts/generateSecrets.js [environment]
 * 
 * Examples:
 * node src/scripts/generateSecrets.js development
 * node src/scripts/generateSecrets.js production
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

class SecretGenerator {
  constructor() {
    this.algorithms = ['HS256', 'HS384', 'HS512'];
  }

  /**
   * Generate cryptographically secure random string
   */
  generateSecureString(length = 64) {
    return crypto.randomBytes(Math.ceil(length / 2))
      .toString('hex')
      .slice(0, length);
  }

  /**
   * Generate JWT secret with mixed characters
   */
  generateJWTSecret() {
    // Generate base secret
    const baseSecret = crypto.randomBytes(32).toString('base64');
    
    // Add complexity with special characters
    const complexity = crypto.randomBytes(8).toString('hex');
    const specialChars = '!@#$%^&*()_+-=[]{}|;:,.<>?';
    const randomSpecial = Array.from({ length: 8 }, () => 
      specialChars[crypto.randomInt(specialChars.length)]
    ).join('');
    
    return `${baseSecret}${complexity}${randomSpecial}`;
  }

  /**
   * Generate session secret
   */
  generateSessionSecret() {
    return crypto.randomBytes(64).toString('base64url');
  }

  /**
   * Generate encryption key (256-bit)
   */
  generateEncryptionKey() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate HMAC key
   */
  generateHMACKey() {
    return crypto.randomBytes(32).toString('base64url');
  }

  /**
   * Generate webhook secret
   */
  generateWebhookSecret() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Generate Redis password
   */
  generateRedisPassword() {
    return this.generateSecureString(32);
  }

  /**
   * Generate database password
   */
  generateDatabasePassword() {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
    return Array.from({ length: 32 }, () => 
      chars[crypto.randomInt(chars.length)]
    ).join('');
  }

  /**
   * Generate API key
   */
  generateAPIKey(prefix = 'nba') {
    const timestamp = Date.now().toString(36);
    const random = crypto.randomBytes(16).toString('base64url');
    return `${prefix}_${timestamp}_${random}`;
  }

  /**
   * Generate all secrets for an environment
   */
  generateEnvironmentSecrets(environment = 'development') {
    const secrets = {
      // Core application secrets
      JWT_SECRET: this.generateJWTSecret(),
      SESSION_SECRET: this.generateSessionSecret(),
      ENCRYPTION_KEY: this.generateEncryptionKey(),
      HMAC_KEY: this.generateHMACKey(),
      
      // Database and cache
      REDIS_PASSWORD: this.generateRedisPassword(),
      DB_PASSWORD: this.generateDatabasePassword(),
      
      // API keys and webhooks
      WEBHOOK_SECRET: this.generateWebhookSecret(),
      API_KEY: this.generateAPIKey('nba'),
      INTERNAL_API_KEY: this.generateAPIKey('internal'),
      
      // Security tokens
      CSRF_SECRET: this.generateSecureString(32),
      RATE_LIMIT_SECRET: this.generateSecureString(24),
      
      // File encryption
      FILE_ENCRYPTION_KEY: this.generateEncryptionKey(),
      
      // Monitoring and logging
      LOG_ENCRYPTION_KEY: this.generateEncryptionKey(),
      
      // Environment metadata
      GENERATED_AT: new Date().toISOString(),
      ENVIRONMENT: environment,
      VERSION: '1.0.0'
    };

    return secrets;
  }

  /**
   * Validate secret strength
   */
  validateSecretStrength(secret) {
    const requirements = [
      { test: secret.length >= 32, message: 'Must be at least 32 characters long' },
      { test: /[a-z]/.test(secret), message: 'Must contain lowercase letters' },
      { test: /[A-Z]/.test(secret), message: 'Must contain uppercase letters' },
      { test: /[0-9]/.test(secret), message: 'Must contain numbers' },
      { test: /[^a-zA-Z0-9]/.test(secret), message: 'Must contain special characters' },
    ];

    const failures = requirements.filter(req => !req.test);
    
    return {
      isValid: failures.length === 0,
      strength: failures.length === 0 ? 'STRONG' : 'WEAK',
      failures: failures.map(f => f.message)
    };
  }

  /**
   * Generate environment file content
   */
  generateEnvFileContent(secrets, environment) {
    const header = `# =======================================
# Nano-Banana ${environment.toUpperCase()} Environment
# Generated: ${secrets.GENERATED_AT}
# =======================================
# 
# WARNING: This file contains sensitive information
# DO NOT commit this file to version control
# DO NOT share these secrets
# Rotate secrets regularly
# 
# =======================================

# Application Configuration
NODE_ENV=${environment}
PORT=3000
HOST=0.0.0.0

# Security - Core Secrets
JWT_SECRET=${secrets.JWT_SECRET}
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
JWT_ROTATION_INTERVAL=30d
JWT_ALGORITHM=HS512

SESSION_SECRET=${secrets.SESSION_SECRET}
ENCRYPTION_KEY=${secrets.ENCRYPTION_KEY}
HMAC_KEY=${secrets.HMAC_KEY}
CSRF_SECRET=${secrets.CSRF_SECRET}

# Database Configuration
# Replace with your actual database credentials
SUPABASE_URL=https://your-${environment}-project.supabase.co
SUPABASE_ANON_KEY=your-${environment}-anon-key
SUPABASE_SERVICE_KEY=your-${environment}-service-key

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=${secrets.REDIS_PASSWORD}
REDIS_DB=0

# API Security
API_KEY=${secrets.API_KEY}
INTERNAL_API_KEY=${secrets.INTERNAL_API_KEY}
WEBHOOK_SECRET=${secrets.WEBHOOK_SECRET}
RATE_LIMIT_SECRET=${secrets.RATE_LIMIT_SECRET}

# File Security
FILE_ENCRYPTION_KEY=${secrets.FILE_ENCRYPTION_KEY}
LOG_ENCRYPTION_KEY=${secrets.LOG_ENCRYPTION_KEY}

# Payment Configuration (Replace with actual keys)
STRIPE_SECRET_KEY=sk_${environment === 'production' ? 'live' : 'test'}_your-stripe-key
STRIPE_WEBHOOK_SECRET=whsec_your-stripe-webhook-secret

# AI Integration (Replace with actual keys)
GEMINI_API_KEY=your-gemini-api-key
OPENAI_API_KEY=your-openai-api-key

# Monitoring (Optional)
SENTRY_DSN=https://your-sentry-dsn@sentry.io/project-id

# CORS Configuration
CORS_ORIGINS=http://localhost:3000,http://localhost:19006${environment === 'production' ? ',https://your-domain.com' : ''}

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=1000

# Security Headers
BCRYPT_ROUNDS=12
TRUST_PROXY=1

# File Upload
UPLOAD_MAX_SIZE=10485760
UPLOAD_TEMP_DIR=./temp/uploads

# Logging
LOG_LEVEL=${environment === 'production' ? 'warn' : 'debug'}
LOG_FILE_PATH=./logs/app.log

# Queue Configuration
QUEUE_CONCURRENCY=10
QUEUE_MAX_ATTEMPTS=3
QUEUE_BACKOFF_DELAY=5000

# Health Check
HEALTH_CHECK_ENABLED=true
HEALTH_CHECK_INTERVAL=30000

# =======================================
# Security Notes
# =======================================
# 
# 1. Replace placeholder values with actual service credentials
# 2. Store sensitive credentials in secure secret management systems
# 3. Use different secrets for each environment
# 4. Rotate secrets regularly (recommended: every 30-90 days)
# 5. Monitor for credential exposure in logs and code repositories
# 6. Use principle of least privilege for API keys
# 7. Enable audit logging for all credential usage
# 
# =======================================
`;

    return header;
  }

  /**
   * Save secrets to file
   */
  saveSecretsToFile(secrets, environment, outputPath) {
    const content = this.generateEnvFileContent(secrets, environment);
    const filename = path.join(outputPath, `.env.${environment}.generated`);
    
    fs.writeFileSync(filename, content, { mode: 0o600 }); // Secure file permissions
    
    return filename;
  }

  /**
   * Generate and save secrets for environment
   */
  generateForEnvironment(environment = 'development', outputPath = '.') {
    console.log(`🔐 Generating secure credentials for ${environment} environment...`);
    
    const secrets = this.generateEnvironmentSecrets(environment);
    
    // Validate JWT secret strength
    const jwtValidation = this.validateSecretStrength(secrets.JWT_SECRET);
    if (!jwtValidation.isValid) {
      console.error('❌ Generated JWT secret does not meet security requirements:');
      jwtValidation.failures.forEach(failure => console.error(`  - ${failure}`));
      process.exit(1);
    }
    
    const filename = this.saveSecretsToFile(secrets, environment, outputPath);
    
    console.log(`✅ Secure credentials generated successfully!`);
    console.log(`📁 Saved to: ${filename}`);
    console.log(`\n🔑 Generated secrets:`);
    console.log(`  - JWT Secret: ${secrets.JWT_SECRET.length} characters (${jwtValidation.strength})`);
    console.log(`  - Session Secret: ${secrets.SESSION_SECRET.length} characters`);
    console.log(`  - Encryption Key: ${secrets.ENCRYPTION_KEY.length} characters`);
    console.log(`  - HMAC Key: ${secrets.HMAC_KEY.length} characters`);
    console.log(`  - Redis Password: ${secrets.REDIS_PASSWORD.length} characters`);
    console.log(`  - API Key: ${secrets.API_KEY}`);
    
    console.log(`\n⚠️  Security Reminders:`);
    console.log(`  1. Copy secrets to your actual .env.${environment} file`);
    console.log(`  2. Replace placeholder service credentials with actual values`);
    console.log(`  3. Delete this generated file after copying secrets`);
    console.log(`  4. Never commit .env files to version control`);
    console.log(`  5. Rotate secrets regularly (every 30-90 days)`);
    
    return { secrets, filename };
  }

  /**
   * Generate secrets for all environments
   */
  generateAllEnvironments(outputPath = '.') {
    const environments = ['development', 'staging', 'production'];
    const results = {};
    
    environments.forEach(env => {
      results[env] = this.generateForEnvironment(env, outputPath);
    });
    
    return results;
  }
}

// CLI interface
if (require.main === module) {
  const generator = new SecretGenerator();
  const environment = process.argv[2] || 'development';
  const outputPath = process.argv[3] || path.resolve(__dirname, '../../');
  
  if (environment === 'all') {
    generator.generateAllEnvironments(outputPath);
  } else {
    generator.generateForEnvironment(environment, outputPath);
  }
}

module.exports = SecretGenerator;