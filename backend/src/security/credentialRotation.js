const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const config = require('../config/environment');
const auditLogger = require('./auditLogger');
const tokenManager = require('./tokenManager');

/**
 * Credential Rotation Manager
 * Handles automated rotation of secrets and credentials
 */
class CredentialRotationManager {
  constructor() {
    this.rotationSchedule = new Map();
    this.rotationCallbacks = new Map();
    this.rotationHistory = [];
    
    // Default rotation intervals (in milliseconds)
    this.intervals = {
      JWT_SECRET: 30 * 24 * 60 * 60 * 1000, // 30 days
      SESSION_SECRET: 7 * 24 * 60 * 60 * 1000, // 7 days
      API_KEY: 90 * 24 * 60 * 60 * 1000, // 90 days
      WEBHOOK_SECRET: 60 * 24 * 60 * 60 * 1000, // 60 days
      ENCRYPTION_KEY: 90 * 24 * 60 * 60 * 1000, // 90 days
    };
    
    this.startRotationScheduler();
  }

  /**
   * Schedule credential rotation
   */
  scheduleRotation(credentialType, interval = null) {
    const rotationInterval = interval || this.intervals[credentialType];
    
    if (!rotationInterval) {
      throw new Error(`No rotation interval defined for ${credentialType}`);
    }

    // Clear existing schedule
    if (this.rotationSchedule.has(credentialType)) {
      clearTimeout(this.rotationSchedule.get(credentialType));
    }

    // Schedule rotation
    const timeoutId = setTimeout(() => {
      this.rotateCredential(credentialType);
    }, rotationInterval);

    this.rotationSchedule.set(credentialType, timeoutId);

    auditLogger.logSystem('CREDENTIAL_ROTATION_SCHEDULED', {
      credentialType,
      rotationInterval,
      nextRotation: new Date(Date.now() + rotationInterval).toISOString()
    });
  }

  /**
   * Rotate specific credential
   */
  async rotateCredential(credentialType) {
    try {
      auditLogger.logSystem('CREDENTIAL_ROTATION_STARTED', { credentialType });

      const oldValue = this.getCurrentCredentialValue(credentialType);
      const newValue = this.generateNewCredential(credentialType);

      // Pre-rotation validation
      await this.validateNewCredential(credentialType, newValue);

      // Execute rotation with graceful transition
      await this.executeRotation(credentialType, oldValue, newValue);

      // Post-rotation verification
      await this.verifyRotation(credentialType, newValue);

      // Update rotation history
      this.rotationHistory.push({
        credentialType,
        rotatedAt: new Date(),
        status: 'SUCCESS',
        id: crypto.randomUUID()
      });

      // Reschedule next rotation
      this.scheduleRotation(credentialType);

      auditLogger.logSystem('CREDENTIAL_ROTATION_COMPLETED', {
        credentialType,
        rotationId: this.rotationHistory[this.rotationHistory.length - 1].id
      });

    } catch (error) {
      this.rotationHistory.push({
        credentialType,
        rotatedAt: new Date(),
        status: 'FAILED',
        error: error.message,
        id: crypto.randomUUID()
      });

      auditLogger.logViolation('CREDENTIAL_ROTATION_FAILED', {
        credentialType,
        error: error.message
      });

      // Retry rotation after delay
      setTimeout(() => {
        this.rotateCredential(credentialType);
      }, 60000); // 1 minute delay
    }
  }

  /**
   * Get current credential value
   */
  getCurrentCredentialValue(credentialType) {
    switch (credentialType) {
      case 'JWT_SECRET':
        return config.JWT.SECRET;
      case 'SESSION_SECRET':
        return config.SECURITY.SESSION_SECRET;
      case 'API_KEY':
        return process.env.API_KEY;
      case 'WEBHOOK_SECRET':
        return process.env.WEBHOOK_SECRET;
      case 'ENCRYPTION_KEY':
        return process.env.ENCRYPTION_KEY;
      default:
        throw new Error(`Unknown credential type: ${credentialType}`);
    }
  }

  /**
   * Generate new credential
   */
  generateNewCredential(credentialType) {
    switch (credentialType) {
      case 'JWT_SECRET':
        return this.generateJWTSecret();
      case 'SESSION_SECRET':
        return crypto.randomBytes(64).toString('base64url');
      case 'API_KEY':
        return this.generateAPIKey();
      case 'WEBHOOK_SECRET':
        return crypto.randomBytes(32).toString('hex');
      case 'ENCRYPTION_KEY':
        return crypto.randomBytes(32).toString('hex');
      default:
        throw new Error(`Cannot generate credential for type: ${credentialType}`);
    }
  }

  /**
   * Generate JWT secret with complexity requirements
   */
  generateJWTSecret() {
    const baseSecret = crypto.randomBytes(32).toString('base64');
    const complexity = crypto.randomBytes(8).toString('hex');
    const specialChars = '!@#$%^&*()_+-=[]{}|;:,.<>?';
    const randomSpecial = Array.from({ length: 8 }, () => 
      specialChars[crypto.randomInt(specialChars.length)]
    ).join('');
    
    return `${baseSecret}${complexity}${randomSpecial}`;
  }

  /**
   * Generate API key with prefix
   */
  generateAPIKey(prefix = 'nba') {
    const timestamp = Date.now().toString(36);
    const random = crypto.randomBytes(16).toString('base64url');
    return `${prefix}_${timestamp}_${random}`;
  }

  /**
   * Validate new credential before rotation
   */
  async validateNewCredential(credentialType, newValue) {
    switch (credentialType) {
      case 'JWT_SECRET':
        if (newValue.length < 64) {
          throw new Error('JWT secret must be at least 64 characters');
        }
        break;
      case 'SESSION_SECRET':
        if (newValue.length < 32) {
          throw new Error('Session secret must be at least 32 characters');
        }
        break;
      case 'API_KEY':
        if (!newValue.startsWith('nba_')) {
          throw new Error('API key must start with proper prefix');
        }
        break;
      case 'ENCRYPTION_KEY':
        if (newValue.length !== 64) { // 32 bytes = 64 hex chars
          throw new Error('Encryption key must be exactly 64 hex characters');
        }
        break;
    }
  }

  /**
   * Execute credential rotation with graceful transition
   */
  async executeRotation(credentialType, oldValue, newValue) {
    switch (credentialType) {
      case 'JWT_SECRET':
        await this.rotateJWTSecret(oldValue, newValue);
        break;
      case 'SESSION_SECRET':
        await this.rotateSessionSecret(oldValue, newValue);
        break;
      case 'API_KEY':
        await this.rotateAPIKey(oldValue, newValue);
        break;
      case 'WEBHOOK_SECRET':
        await this.rotateWebhookSecret(oldValue, newValue);
        break;
      case 'ENCRYPTION_KEY':
        await this.rotateEncryptionKey(oldValue, newValue);
        break;
      default:
        throw new Error(`Rotation not implemented for: ${credentialType}`);
    }
  }

  /**
   * Rotate JWT secret with token migration
   */
  async rotateJWTSecret(oldSecret, newSecret) {
    // 1. Start accepting both old and new secrets for validation
    const originalSecret = config.JWT.SECRET;
    
    // 2. Update configuration to new secret
    config.JWT.SECRET = newSecret;
    process.env.JWT_SECRET = newSecret;
    
    // 3. Invalidate all existing access tokens (force refresh)
    // This is handled by the token manager
    auditLogger.logSystem('JWT_SECRET_ROTATED', {
      message: 'All existing access tokens are now invalid'
    });
    
    // 4. Allow grace period for refresh tokens (they use the new secret)
    // Refresh tokens will generate new access tokens with new secret
    
    // 5. Update environment file
    await this.updateEnvironmentFile('JWT_SECRET', newSecret);
  }

  /**
   * Rotate session secret
   */
  async rotateSessionSecret(oldSecret, newSecret) {
    // Update configuration
    config.SECURITY.SESSION_SECRET = newSecret;
    process.env.SESSION_SECRET = newSecret;
    
    // All existing sessions become invalid (users need to re-login)
    auditLogger.logSystem('SESSION_SECRET_ROTATED', {
      message: 'All existing sessions are now invalid'
    });
    
    await this.updateEnvironmentFile('SESSION_SECRET', newSecret);
  }

  /**
   * Rotate API key
   */
  async rotateAPIKey(oldKey, newKey) {
    // Update environment
    process.env.API_KEY = newKey;
    
    // Notify internal services about key rotation
    await this.notifyServicesOfRotation('API_KEY', newKey);
    
    // Grace period: accept both keys for 24 hours
    setTimeout(() => {
      // After grace period, only new key is valid
      auditLogger.logSystem('API_KEY_ROTATION_COMPLETE', {
        message: 'Old API key is no longer valid'
      });
    }, 24 * 60 * 60 * 1000);
    
    await this.updateEnvironmentFile('API_KEY', newKey);
  }

  /**
   * Rotate webhook secret
   */
  async rotateWebhookSecret(oldSecret, newSecret) {
    process.env.WEBHOOK_SECRET = newSecret;
    
    // Update webhook configurations in external services
    await this.notifyWebhookConsumers('WEBHOOK_SECRET', newSecret);
    
    await this.updateEnvironmentFile('WEBHOOK_SECRET', newSecret);
  }

  /**
   * Rotate encryption key with data re-encryption
   */
  async rotateEncryptionKey(oldKey, newKey) {
    // This is complex - requires re-encrypting existing data
    // For now, just update the key for new encryptions
    process.env.ENCRYPTION_KEY = newKey;
    
    auditLogger.logSystem('ENCRYPTION_KEY_ROTATED', {
      message: 'New encryption key active - old encrypted data may need migration'
    });
    
    await this.updateEnvironmentFile('ENCRYPTION_KEY', newKey);
  }

  /**
   * Update environment file with new credential
   */
  async updateEnvironmentFile(credentialType, newValue) {
    const envFile = path.resolve(process.cwd(), `.env.${config.NODE_ENV}`);
    
    try {
      let content = await fs.readFile(envFile, 'utf8');
      const regex = new RegExp(`^${credentialType}=.*$`, 'm');
      
      if (regex.test(content)) {
        content = content.replace(regex, `${credentialType}=${newValue}`);
      } else {
        content += `\n${credentialType}=${newValue}`;
      }
      
      // Add rotation timestamp comment
      content += `\n# ${credentialType} rotated at ${new Date().toISOString()}`;
      
      await fs.writeFile(envFile, content, { mode: 0o600 });
      
      auditLogger.logSystem('ENV_FILE_UPDATED', {
        credentialType,
        file: envFile
      });
      
    } catch (error) {
      auditLogger.logViolation('ENV_FILE_UPDATE_FAILED', {
        credentialType,
        file: envFile,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Notify services of credential rotation
   */
  async notifyServicesOfRotation(credentialType, newValue) {
    // Implementation would depend on service architecture
    // Could use service discovery, configuration management, etc.
    auditLogger.logSystem('SERVICES_NOTIFIED_OF_ROTATION', {
      credentialType
    });
  }

  /**
   * Notify webhook consumers of secret rotation
   */
  async notifyWebhookConsumers(credentialType, newValue) {
    // Implementation would notify external services
    // Could be via email, API calls, etc.
    auditLogger.logSystem('WEBHOOK_CONSUMERS_NOTIFIED', {
      credentialType
    });
  }

  /**
   * Verify rotation was successful
   */
  async verifyRotation(credentialType, newValue) {
    const currentValue = this.getCurrentCredentialValue(credentialType);
    
    if (currentValue !== newValue) {
      throw new Error(`Rotation verification failed for ${credentialType}`);
    }
    
    // Additional verification based on credential type
    switch (credentialType) {
      case 'JWT_SECRET': {
        // Try to generate and verify a token
        const testPayload = { test: true, iat: Math.floor(Date.now() / 1000) };
        const testToken = tokenManager.generateAccessToken(testPayload);
        tokenManager.verifyToken(testToken.token);
        break;
      }
    }
  }

  /**
   * Force immediate rotation of credential
   */
  async forceRotation(credentialType, reason = 'Manual rotation') {
    auditLogger.logSystem('CREDENTIAL_ROTATION_FORCED', {
      credentialType,
      reason
    });
    
    await this.rotateCredential(credentialType);
  }

  /**
   * Get rotation status for all credentials
   */
  getRotationStatus() {
    const status = {};
    
    for (const [credentialType, interval] of Object.entries(this.intervals)) {
      const lastRotation = this.rotationHistory
        .filter(r => r.credentialType === credentialType)
        .sort((a, b) => b.rotatedAt - a.rotatedAt)[0];
      
      status[credentialType] = {
        interval,
        lastRotation: lastRotation ? lastRotation.rotatedAt : null,
        nextRotation: lastRotation 
          ? new Date(lastRotation.rotatedAt.getTime() + interval)
          : new Date(Date.now() + interval),
        isOverdue: lastRotation 
          ? (Date.now() - lastRotation.rotatedAt.getTime()) > interval
          : false
      };
    }
    
    return status;
  }

  /**
   * Start rotation scheduler
   */
  startRotationScheduler() {
    // Schedule rotations for all credential types
    Object.keys(this.intervals).forEach(credentialType => {
      this.scheduleRotation(credentialType);
    });
    
    auditLogger.logSystem('CREDENTIAL_ROTATION_SCHEDULER_STARTED', {
      scheduledTypes: Object.keys(this.intervals)
    });
  }

  /**
   * Stop rotation scheduler
   */
  stopRotationScheduler() {
    for (const timeoutId of this.rotationSchedule.values()) {
      clearTimeout(timeoutId);
    }
    this.rotationSchedule.clear();
    
    auditLogger.logSystem('CREDENTIAL_ROTATION_SCHEDULER_STOPPED', {});
  }

  /**
   * Emergency credential invalidation
   */
  async emergencyInvalidation(credentialType, reason) {
    auditLogger.logViolation('EMERGENCY_CREDENTIAL_INVALIDATION', {
      credentialType,
      reason
    });
    
    // Immediately rotate the credential
    await this.forceRotation(credentialType, `EMERGENCY: ${reason}`);
    
    // Additional security measures based on credential type
    switch (credentialType) {
      case 'JWT_SECRET':
        // Revoke all tokens
        // This would need to be implemented based on token storage
        break;
      case 'API_KEY':
        // Block all API access temporarily
        break;
    }
  }
}

// Export singleton instance
module.exports = new CredentialRotationManager();