const crypto = require('crypto');
const config = require('../config/environment');
const auditLogger = require('./auditLogger');

/**
 * Field-Level Encryption for PII Data
 * Provides encryption/decryption for sensitive fields in the database
 */
class FieldEncryption {
  constructor() {
    this.algorithm = 'aes-256-gcm';
    this.saltLength = 32;
    this.tagLength = 16;
    this.ivLength = 16;
    this.iterations = 100000; // PBKDF2 iterations
    
    // Derive encryption key from master secret
    this.masterKey = this.deriveMasterKey();
    
    // Cache for derived keys (with TTL)
    this.keyCache = new Map();
    this.keyCacheTTL = 3600000; // 1 hour
    
    // Start cache cleanup interval
    this.startCacheCleanup();
  }

  /**
   * Derive master encryption key from environment secret
   */
  deriveMasterKey() {
    const secret = (config.SECURITY && config.SECURITY.SESSION_SECRET)
      || (config.JWT && config.JWT.SECRET)
      || process.env.SESSION_SECRET
      || process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error('Encryption secret must be at least 32 characters');
    }
    
    // Use PBKDF2 to derive a consistent key
    const salt = crypto.createHash('sha256').update('field-encryption-master').digest();
    return crypto.pbkdf2Sync(secret, salt, this.iterations, 32, 'sha256');
  }

  /**
   * Derive a field-specific encryption key
   */
  deriveFieldKey(fieldName, userId = null) {
    const cacheKey = `${fieldName}:${userId || 'global'}`;
    
    // Check cache
    const cached = this.keyCache.get(cacheKey);
    if (cached && cached.expiry > Date.now()) {
      return cached.key;
    }
    
    // Derive new key
    const salt = crypto.createHash('sha256')
      .update(`${fieldName}:${userId || 'global'}`)
      .digest();
    
    const key = crypto.pbkdf2Sync(this.masterKey, salt, 10000, 32, 'sha256');
    
    // Cache the key
    this.keyCache.set(cacheKey, {
      key,
      expiry: Date.now() + this.keyCacheTTL
    });
    
    return key;
  }

  /**
   * Encrypt a value
   */
  encrypt(value, fieldName, userId = null) {
    try {
      if (value === null || value === undefined) {
        return null;
      }

      // Convert value to string
      const plaintext = typeof value === 'string' ? value : JSON.stringify(value);
      
      // Generate IV and salt
      const iv = crypto.randomBytes(this.ivLength);
      const salt = crypto.randomBytes(this.saltLength);
      
      // Derive field-specific key
      const fieldKey = this.deriveFieldKey(fieldName, userId);
      
      // Create cipher
      const cipher = crypto.createCipheriv(this.algorithm, fieldKey, iv);
      
      // Encrypt
      const encrypted = Buffer.concat([
        cipher.update(plaintext, 'utf8'),
        cipher.final()
      ]);
      
      // Get auth tag
      const authTag = cipher.getAuthTag();
      
      // Combine salt, iv, authTag, and encrypted data
      const combined = Buffer.concat([
        salt,
        iv,
        authTag,
        encrypted
      ]);
      
      // Return base64 encoded
      const result = combined.toString('base64');
      
      // Audit log
      auditLogger.logDataAccess('ENCRYPTION', {
        fieldName,
        userId,
        dataLength: plaintext.length
      });
      
      return result;
    } catch (error) {
      auditLogger.logSystem('ENCRYPTION_ERROR', {
        fieldName,
        error: error.message
      });
      throw new Error('Encryption failed');
    }
  }

  /**
   * Decrypt a value
   */
  decrypt(encryptedValue, fieldName, userId = null) {
    try {
      if (!encryptedValue) {
        return null;
      }

      // Decode from base64
      const combined = Buffer.from(encryptedValue, 'base64');
      
      // Extract components
      const salt = combined.slice(0, this.saltLength);
      const iv = combined.slice(this.saltLength, this.saltLength + this.ivLength);
      const authTag = combined.slice(
        this.saltLength + this.ivLength,
        this.saltLength + this.ivLength + this.tagLength
      );
      const encrypted = combined.slice(this.saltLength + this.ivLength + this.tagLength);
      
      // Derive field-specific key
      const fieldKey = this.deriveFieldKey(fieldName, userId);
      
      // Create decipher
      const decipher = crypto.createDecipheriv(this.algorithm, fieldKey, iv);
      decipher.setAuthTag(authTag);
      
      // Decrypt
      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
      ]);
      
      // Audit log
      auditLogger.logDataAccess('DECRYPTION', {
        fieldName,
        userId
      });
      
      return decrypted.toString('utf8');
    } catch (error) {
      auditLogger.logSystem('DECRYPTION_ERROR', {
        fieldName,
        error: error.message
      });
      throw new Error('Decryption failed');
    }
  }

  /**
   * Encrypt multiple fields in an object
   */
  encryptFields(obj, fieldsToEncrypt, userId = null) {
    const encrypted = { ...obj };
    
    for (const field of fieldsToEncrypt) {
      if (obj[field] !== undefined) {
        encrypted[field] = this.encrypt(obj[field], field, userId);
        encrypted[`${field}_encrypted`] = true;
      }
    }
    
    return encrypted;
  }

  /**
   * Decrypt multiple fields in an object
   */
  decryptFields(obj, fieldsToDecrypt, userId = null) {
    const decrypted = { ...obj };
    
    for (const field of fieldsToDecrypt) {
      if (obj[field] && obj[`${field}_encrypted`]) {
        try {
          decrypted[field] = this.decrypt(obj[field], field, userId);
          delete decrypted[`${field}_encrypted`];
        } catch (error) {
          // Log but don't throw - return encrypted value
          auditLogger.logSystem('FIELD_DECRYPTION_FAILED', {
            field,
            userId
          });
        }
      }
    }
    
    return decrypted;
  }

  /**
   * Hash a value (one-way, for lookups)
   */
  hash(value, salt = null) {
    const actualSalt = salt || crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(value, actualSalt, 10000, 32, 'sha256').toString('hex');
    return `${actualSalt}:${hash}`;
  }

  /**
   * Verify a hashed value
   */
  verifyHash(value, hashedValue) {
    const [salt, originalHash] = hashedValue.split(':');
    const hash = crypto.pbkdf2Sync(value, salt, 10000, 32, 'sha256').toString('hex');
    return hash === originalHash;
  }

  /**
   * Encrypt PII fields based on field type
   */
  encryptPII(data, dataType = 'generic') {
    const piiFields = {
      user: ['email', 'phone', 'ssn', 'creditCard', 'bankAccount', 'passport', 'driversLicense'],
      address: ['street', 'streetAddress', 'homeAddress'],
      medical: ['diagnosis', 'medication', 'medicalHistory'],
      financial: ['salary', 'income', 'accountNumber', 'routingNumber'],
      generic: ['email', 'phone', 'address', 'ssn', 'creditCard']
    };

    const fieldsToEncrypt = piiFields[dataType] || piiFields.generic;
    return this.encryptFields(data, fieldsToEncrypt, data.userId || data.id);
  }

  /**
   * Decrypt PII fields based on field type
   */
  decryptPII(data, dataType = 'generic') {
    const piiFields = {
      user: ['email', 'phone', 'ssn', 'creditCard', 'bankAccount', 'passport', 'driversLicense'],
      address: ['street', 'streetAddress', 'homeAddress'],
      medical: ['diagnosis', 'medication', 'medicalHistory'],
      financial: ['salary', 'income', 'accountNumber', 'routingNumber'],
      generic: ['email', 'phone', 'address', 'ssn', 'creditCard']
    };

    const fieldsToDecrypt = piiFields[dataType] || piiFields.generic;
    return this.decryptFields(data, fieldsToDecrypt, data.userId || data.id);
  }

  /**
   * Generate encryption key for file/blob encryption
   */
  generateFileKey() {
    return crypto.randomBytes(32);
  }

  /**
   * Encrypt a file/buffer
   */
  encryptFile(buffer, key = null) {
    const fileKey = key || this.generateFileKey();
    const iv = crypto.randomBytes(this.ivLength);
    
    const cipher = crypto.createCipheriv(this.algorithm, fileKey, iv);
    const encrypted = Buffer.concat([
      cipher.update(buffer),
      cipher.final()
    ]);
    
    const authTag = cipher.getAuthTag();
    
    return {
      encrypted: Buffer.concat([iv, authTag, encrypted]),
      key: fileKey
    };
  }

  /**
   * Decrypt a file/buffer
   */
  decryptFile(encryptedBuffer, key) {
    const iv = encryptedBuffer.slice(0, this.ivLength);
    const authTag = encryptedBuffer.slice(this.ivLength, this.ivLength + this.tagLength);
    const encrypted = encryptedBuffer.slice(this.ivLength + this.tagLength);
    
    const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
    decipher.setAuthTag(authTag);
    
    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final()
    ]);
  }

  /**
   * Create a secure token
   */
  generateSecureToken(length = 32) {
    return crypto.randomBytes(length).toString('base64url');
  }

  /**
   * Create a time-limited token
   */
  createTimeLimitedToken(data, expiryMinutes = 60) {
    const expiry = Date.now() + (expiryMinutes * 60000);
    const payload = JSON.stringify({ data, expiry });
    
    const encrypted = this.encrypt(payload, 'time-limited-token');
    return encrypted;
  }

  /**
   * Verify a time-limited token
   */
  verifyTimeLimitedToken(token) {
    try {
      const decrypted = this.decrypt(token, 'time-limited-token');
      const { data, expiry } = JSON.parse(decrypted);
      
      if (Date.now() > expiry) {
        throw new Error('Token expired');
      }
      
      return data;
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  /**
   * Anonymize PII data (for analytics/logging)
   */
  anonymize(value, type = 'email') {
    const strategies = {
      email: (val) => {
        const [local, domain] = val.split('@');
        return `${local.substring(0, 2)}***@${domain}`;
      },
      phone: (val) => {
        return val.replace(/\d(?=\d{4})/g, '*');
      },
      name: (val) => {
        return val.split(' ').map(part => 
          part.charAt(0) + '*'.repeat(part.length - 1)
        ).join(' ');
      },
      ip: (val) => {
        const parts = val.split('.');
        return `${parts[0]}.${parts[1]}.*.*`;
      },
      creditCard: (val) => {
        return '*'.repeat(val.length - 4) + val.slice(-4);
      },
      default: (val) => {
        const str = String(val);
        if (str.length <= 4) return '*'.repeat(str.length);
        return str.substring(0, 2) + '*'.repeat(str.length - 4) + str.slice(-2);
      }
    };

    const strategy = strategies[type] || strategies.default;
    return strategy(value);
  }

  /**
   * Clean up expired cache entries
   */
  startCacheCleanup() {
    const timer = setInterval(() => {
      const now = Date.now();
      for (const [key, value] of this.keyCache.entries()) {
        if (value.expiry < now) {
          this.keyCache.delete(key);
        }
      }
    }, 300000); // Clean every 5 minutes
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  /**
   * Rotate encryption keys (for key rotation policy)
   */
  async rotateKeys(oldMasterKey) {
    // This would re-encrypt all data with new keys
    // Implementation depends on database schema
    auditLogger.logSystem('KEY_ROTATION_STARTED', {
      timestamp: new Date().toISOString()
    });
    
    // Clear key cache
    this.keyCache.clear();
    
    // Derive new master key
    this.masterKey = this.deriveMasterKey();
    
    auditLogger.logSystem('KEY_ROTATION_COMPLETED', {
      timestamp: new Date().toISOString()
    });
  }
}

// Export singleton instance
module.exports = new FieldEncryption();