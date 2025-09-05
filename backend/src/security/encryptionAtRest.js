const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { auditLogger } = require('./index');

/**
 * Comprehensive Encryption at Rest System
 * Provides enterprise-grade encryption for files, databases, and backups
 */
class EncryptionAtRestManager {
  constructor() {
    this.algorithm = 'aes-256-gcm';
    this.keyDerivationIterations = 600000; // High security
    this.saltLength = 64; // 512 bits
    this.ivLength = 16; // 128 bits
    this.tagLength = 16; // 128 bits
    this.keyRotationInterval = 90 * 24 * 60 * 60 * 1000; // 90 days
    
    this.masterKeys = new Map();
    this.dataEncryptionKeys = new Map();
    this.keyMetadata = new Map();
    
    this.initializeKeyManagement();
    this.startKeyRotationScheduler();
  }

  /**
   * Initialize key management system
   */
  async initializeKeyManagement() {
    try {
      // Initialize master key encryption key (KEK)
      await this.initializeMasterKEK();
      
      // Load existing data encryption keys
      await this.loadDataEncryptionKeys();
      
      // Initialize database encryption
      await this.initializeDatabaseEncryption();
      
      // Initialize file system encryption
      await this.initializeFileSystemEncryption();
      
      auditLogger.logSystem('ENCRYPTION_AT_REST_INITIALIZED', {
        timestamp: new Date().toISOString(),
        totalKeys: this.dataEncryptionKeys.size
      });
      
    } catch (error) {
      logger.error('Failed to initialize encryption at rest:', error);
      throw error;
    }
  }

  /**
   * Initialize master Key Encryption Key (KEK)
   */
  async initializeMasterKEK() {
    const kekSource = config.SECURITY?.MASTER_KEK || process.env.MASTER_KEK;
    if (!kekSource || kekSource.length < 64) {
      throw new Error('Master KEK must be at least 64 characters long');
    }

    // Derive master KEK using PBKDF2
    const salt = crypto.createHash('sha256').update('nanobana-master-kek-salt').digest();
    this.masterKEK = crypto.pbkdf2Sync(kekSource, salt, this.keyDerivationIterations, 32, 'sha256');
    
    // Store KEK metadata
    this.keyMetadata.set('master_kek', {
      created: new Date().toISOString(),
      algorithm: 'PBKDF2-SHA256',
      iterations: this.keyDerivationIterations,
      keySize: 256
    });
  }

  /**
   * Generate a new Data Encryption Key (DEK)
   */
  async generateDataEncryptionKey(keyId, purpose = 'general') {
    try {
      // Generate random DEK
      const dek = crypto.randomBytes(32); // 256-bit key
      
      // Encrypt DEK with master KEK
      const iv = crypto.randomBytes(this.ivLength);
      const cipher = crypto.createCipheriv(this.algorithm, this.masterKEK, iv);
      
      const encryptedDEK = Buffer.concat([
        cipher.update(dek),
        cipher.final()
      ]);
      
      const authTag = cipher.getAuthTag();
      
      // Store encrypted DEK
      const encryptedDEKData = {
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        encryptedKey: encryptedDEK.toString('base64'),
        created: new Date().toISOString(),
        purpose,
        algorithm: this.algorithm,
        keySize: 256
      };

      // Cache the decrypted key for performance
      this.dataEncryptionKeys.set(keyId, {
        key: dek,
        metadata: encryptedDEKData,
        lastUsed: Date.now()
      });

      // Persist encrypted DEK to secure storage
      await this.persistEncryptedKey(keyId, encryptedDEKData);

      auditLogger.logSystem('DATA_ENCRYPTION_KEY_GENERATED', {
        keyId,
        purpose,
        timestamp: new Date().toISOString()
      });

      return keyId;

    } catch (error) {
      logger.error('Failed to generate DEK:', error);
      throw error;
    }
  }

  /**
   * Retrieve Data Encryption Key
   */
  async getDataEncryptionKey(keyId) {
    try {
      // Check cache first
      if (this.dataEncryptionKeys.has(keyId)) {
        const cached = this.dataEncryptionKeys.get(keyId);
        cached.lastUsed = Date.now();
        return cached.key;
      }

      // Load from secure storage
      const encryptedDEKData = await this.loadEncryptedKey(keyId);
      if (!encryptedDEKData) {
        throw new Error(`DEK not found: ${keyId}`);
      }

      // Decrypt DEK
      const iv = Buffer.from(encryptedDEKData.iv, 'base64');
      const authTag = Buffer.from(encryptedDEKData.authTag, 'base64');
      const encryptedKey = Buffer.from(encryptedDEKData.encryptedKey, 'base64');

      const decipher = crypto.createDecipheriv(this.algorithm, this.masterKEK, iv);
      decipher.setAuthTag(authTag);

      const dek = Buffer.concat([
        decipher.update(encryptedKey),
        decipher.final()
      ]);

      // Cache for performance
      this.dataEncryptionKeys.set(keyId, {
        key: dek,
        metadata: encryptedDEKData,
        lastUsed: Date.now()
      });

      return dek;

    } catch (error) {
      logger.error('Failed to retrieve DEK:', error);
      throw error;
    }
  }

  /**
   * Database Field Encryption
   */
  async encryptDatabaseField(value, tableName, fieldName, recordId) {
    try {
      if (value === null || value === undefined) {
        return null;
      }

      const keyId = `db_${tableName}_${fieldName}`;
      let dek = await this.getDataEncryptionKey(keyId).catch(() => null);
      
      if (!dek) {
        await this.generateDataEncryptionKey(keyId, `database_${tableName}_${fieldName}`);
        dek = await this.getDataEncryptionKey(keyId);
      }

      // Convert value to buffer
      const plaintext = Buffer.from(typeof value === 'string' ? value : JSON.stringify(value), 'utf8');
      
      // Generate IV
      const iv = crypto.randomBytes(this.ivLength);
      
      // Create cipher
      const cipher = crypto.createCipheriv(this.algorithm, dek, iv);
      
      // Encrypt
      const encrypted = Buffer.concat([
        cipher.update(plaintext),
        cipher.final()
      ]);
      
      const authTag = cipher.getAuthTag();
      
      // Combine IV, auth tag, and encrypted data
      const combined = Buffer.concat([iv, authTag, encrypted]);
      
      // Log encryption event
      auditLogger.logDataAccess('ENCRYPTION', {
        table: tableName,
        field: fieldName,
        recordId,
        keyId,
        dataSize: plaintext.length
      });

      return combined.toString('base64');

    } catch (error) {
      logger.error('Database field encryption failed:', error);
      throw error;
    }
  }

  /**
   * Database Field Decryption
   */
  async decryptDatabaseField(encryptedValue, tableName, fieldName, recordId) {
    try {
      if (!encryptedValue) {
        return null;
      }

      const keyId = `db_${tableName}_${fieldName}`;
      const dek = await this.getDataEncryptionKey(keyId);

      // Decode from base64
      const combined = Buffer.from(encryptedValue, 'base64');
      
      // Extract components
      const iv = combined.slice(0, this.ivLength);
      const authTag = combined.slice(this.ivLength, this.ivLength + this.tagLength);
      const encrypted = combined.slice(this.ivLength + this.tagLength);
      
      // Create decipher
      const decipher = crypto.createDecipheriv(this.algorithm, dek, iv);
      decipher.setAuthTag(authTag);
      
      // Decrypt
      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
      ]);

      // Log decryption event
      auditLogger.logDataAccess('DECRYPTION', {
        table: tableName,
        field: fieldName,
        recordId,
        keyId
      });

      return decrypted.toString('utf8');

    } catch (error) {
      logger.error('Database field decryption failed:', error);
      throw error;
    }
  }

  /**
   * File Encryption at Rest
   */
  async encryptFile(filePath, outputPath = null) {
    try {
      const output = outputPath || `${filePath}.encrypted`;
      const keyId = `file_${path.basename(filePath)}_${Date.now()}`;
      
      // Generate or get file-specific key
      await this.generateDataEncryptionKey(keyId, `file_encryption_${path.basename(filePath)}`);
      const dek = await this.getDataEncryptionKey(keyId);

      // Read file
      const fileData = await fs.readFile(filePath);
      
      // Generate IV
      const iv = crypto.randomBytes(this.ivLength);
      
      // Create cipher
      const cipher = crypto.createCipheriv(this.algorithm, dek, iv);
      
      // Encrypt file data
      const encrypted = Buffer.concat([
        cipher.update(fileData),
        cipher.final()
      ]);
      
      const authTag = cipher.getAuthTag();
      
      // Create file header with metadata
      const header = {
        version: '1.0',
        algorithm: this.algorithm,
        keyId: keyId,
        timestamp: new Date().toISOString(),
        originalSize: fileData.length,
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64')
      };

      const headerBuffer = Buffer.from(JSON.stringify(header), 'utf8');
      const headerLength = Buffer.alloc(4);
      headerLength.writeUInt32BE(headerBuffer.length, 0);

      // Write encrypted file
      const encryptedFile = Buffer.concat([
        headerLength,
        headerBuffer,
        encrypted
      ]);

      await fs.writeFile(output, encryptedFile);

      // Store file encryption metadata
      const metadata = {
        originalPath: filePath,
        encryptedPath: output,
        keyId: keyId,
        algorithm: this.algorithm,
        encrypted: true,
        timestamp: new Date().toISOString()
      };

      await this.storeFileMetadata(filePath, metadata);

      auditLogger.logDataAccess('FILE_ENCRYPTION', {
        filePath,
        outputPath: output,
        keyId,
        fileSize: fileData.length
      });

      return {
        encryptedPath: output,
        keyId: keyId,
        metadata: metadata
      };

    } catch (error) {
      logger.error('File encryption failed:', error);
      throw error;
    }
  }

  /**
   * File Decryption
   */
  async decryptFile(encryptedFilePath, outputPath = null) {
    try {
      // Read encrypted file
      const encryptedData = await fs.readFile(encryptedFilePath);
      
      // Read header
      const headerLength = encryptedData.readUInt32BE(0);
      const headerBuffer = encryptedData.slice(4, 4 + headerLength);
      const header = JSON.parse(headerBuffer.toString('utf8'));
      
      // Get encryption key
      const dek = await this.getDataEncryptionKey(header.keyId);
      
      // Extract encrypted content
      const encrypted = encryptedData.slice(4 + headerLength);
      const iv = Buffer.from(header.iv, 'base64');
      const authTag = Buffer.from(header.authTag, 'base64');
      
      // Create decipher
      const decipher = crypto.createDecipheriv(header.algorithm, dek, iv);
      decipher.setAuthTag(authTag);
      
      // Decrypt
      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
      ]);

      // Write decrypted file
      const output = outputPath || encryptedFilePath.replace('.encrypted', '');
      await fs.writeFile(output, decrypted);

      auditLogger.logDataAccess('FILE_DECRYPTION', {
        encryptedFilePath,
        outputPath: output,
        keyId: header.keyId,
        fileSize: decrypted.length
      });

      return {
        decryptedPath: output,
        metadata: header
      };

    } catch (error) {
      logger.error('File decryption failed:', error);
      throw error;
    }
  }

  /**
   * Backup Encryption
   */
  async encryptBackup(backupData, backupId) {
    try {
      const keyId = `backup_${backupId}`;
      await this.generateDataEncryptionKey(keyId, 'backup_encryption');
      const dek = await this.getDataEncryptionKey(keyId);

      // Compress backup data first
      const zlib = require('zlib');
      const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(backupData)));

      // Generate IV
      const iv = crypto.randomBytes(this.ivLength);
      
      // Encrypt compressed data
      const cipher = crypto.createCipheriv(this.algorithm, dek, iv);
      const encrypted = Buffer.concat([
        cipher.update(compressed),
        cipher.final()
      ]);
      
      const authTag = cipher.getAuthTag();

      // Create backup metadata
      const metadata = {
        backupId: backupId,
        timestamp: new Date().toISOString(),
        keyId: keyId,
        algorithm: this.algorithm,
        compressed: true,
        originalSize: JSON.stringify(backupData).length,
        compressedSize: compressed.length,
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64')
      };

      auditLogger.logSystem('BACKUP_ENCRYPTED', {
        backupId,
        keyId,
        originalSize: metadata.originalSize,
        compressedSize: metadata.compressedSize
      });

      return {
        encryptedData: encrypted.toString('base64'),
        metadata: metadata
      };

    } catch (error) {
      logger.error('Backup encryption failed:', error);
      throw error;
    }
  }

  /**
   * Backup Decryption
   */
  async decryptBackup(encryptedBackup, metadata) {
    try {
      const dek = await this.getDataEncryptionKey(metadata.keyId);
      
      // Decrypt
      const encrypted = Buffer.from(encryptedBackup, 'base64');
      const iv = Buffer.from(metadata.iv, 'base64');
      const authTag = Buffer.from(metadata.authTag, 'base64');

      const decipher = crypto.createDecipheriv(metadata.algorithm, dek, iv);
      decipher.setAuthTag(authTag);

      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
      ]);

      // Decompress if needed
      let backupData;
      if (metadata.compressed) {
        const zlib = require('zlib');
        const decompressed = zlib.gunzipSync(decrypted);
        backupData = JSON.parse(decompressed.toString());
      } else {
        backupData = JSON.parse(decrypted.toString());
      }

      auditLogger.logSystem('BACKUP_DECRYPTED', {
        backupId: metadata.backupId,
        keyId: metadata.keyId
      });

      return backupData;

    } catch (error) {
      logger.error('Backup decryption failed:', error);
      throw error;
    }
  }

  /**
   * Key Rotation Process
   */
  async rotateKeys() {
    try {
      auditLogger.logSystem('KEY_ROTATION_STARTED', {
        timestamp: new Date().toISOString()
      });

      const keysToRotate = [];
      const now = Date.now();

      // Identify keys that need rotation
      for (const [keyId, keyData] of this.dataEncryptionKeys.entries()) {
        const keyAge = now - new Date(keyData.metadata.created).getTime();
        if (keyAge > this.keyRotationInterval) {
          keysToRotate.push(keyId);
        }
      }

      // Rotate each key
      for (const keyId of keysToRotate) {
        await this.rotateKey(keyId);
      }

      auditLogger.logSystem('KEY_ROTATION_COMPLETED', {
        timestamp: new Date().toISOString(),
        keysRotated: keysToRotate.length
      });

      return {
        rotatedKeys: keysToRotate.length,
        timestamp: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Key rotation failed:', error);
      throw error;
    }
  }

  /**
   * Rotate a single key
   */
  async rotateKey(keyId) {
    try {
      const oldKeyData = this.dataEncryptionKeys.get(keyId);
      if (!oldKeyData) {
        throw new Error(`Key not found: ${keyId}`);
      }

      // Generate new key with same purpose
      const newKeyId = `${keyId}_rotated_${Date.now()}`;
      await this.generateDataEncryptionKey(newKeyId, oldKeyData.metadata.purpose);

      // Mark old key for archival
      await this.archiveKey(keyId);

      // Update key reference
      this.dataEncryptionKeys.delete(keyId);

      auditLogger.logSystem('KEY_ROTATED', {
        oldKeyId: keyId,
        newKeyId: newKeyId,
        timestamp: new Date().toISOString()
      });

      return newKeyId;

    } catch (error) {
      logger.error('Single key rotation failed:', error);
      throw error;
    }
  }

  /**
   * Initialize database encryption integration
   */
  async initializeDatabaseEncryption() {
    // This would integrate with Supabase or other database for automatic encryption
    const sensitiveFields = [
      { table: 'users', fields: ['email', 'phone', 'address', 'payment_info'] },
      { table: 'profiles', fields: ['full_name', 'bio', 'personal_data'] },
      { table: 'payments', fields: ['card_number', 'billing_address'] },
      { table: 'medical_data', fields: ['diagnosis', 'medical_history'] }
    ];

    // Pre-generate keys for sensitive database fields
    for (const { table, fields } of sensitiveFields) {
      for (const field of fields) {
        const keyId = `db_${table}_${field}`;
        if (!this.dataEncryptionKeys.has(keyId)) {
          await this.generateDataEncryptionKey(keyId, `database_${table}_${field}`);
        }
      }
    }
  }

  /**
   * Initialize file system encryption
   */
  async initializeFileSystemEncryption() {
    // Create encrypted directories for sensitive file storage
    const encryptedDirs = [
      'uploads/encrypted',
      'backups/encrypted',
      'logs/encrypted',
      'temp/encrypted'
    ];

    for (const dir of encryptedDirs) {
      const fullPath = path.join(process.cwd(), dir);
      try {
        await fs.mkdir(fullPath, { recursive: true });
      } catch (error) {
        if (error.code !== 'EEXIST') {
          throw error;
        }
      }
    }
  }

  /**
   * Utility methods for key persistence
   */
  async persistEncryptedKey(keyId, encryptedKeyData) {
    // In production, this would store in a secure key management service
    // For now, store in a secure local file
    const keyStore = path.join(process.cwd(), 'keys', 'encrypted');
    await fs.mkdir(keyStore, { recursive: true });
    
    const keyFile = path.join(keyStore, `${keyId}.json`);
    await fs.writeFile(keyFile, JSON.stringify(encryptedKeyData, null, 2), { mode: 0o600 });
  }

  async loadEncryptedKey(keyId) {
    const keyFile = path.join(process.cwd(), 'keys', 'encrypted', `${keyId}.json`);
    try {
      const data = await fs.readFile(keyFile, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      return null;
    }
  }

  async loadDataEncryptionKeys() {
    const keyStore = path.join(process.cwd(), 'keys', 'encrypted');
    try {
      const files = await fs.readdir(keyStore);
      for (const file of files) {
        if (file.endsWith('.json')) {
          const keyId = path.basename(file, '.json');
          // Keys will be loaded on demand for better performance
          this.keyMetadata.set(keyId, { stored: true });
        }
      }
    } catch (error) {
      // Key store doesn't exist yet, that's okay
    }
  }

  async storeFileMetadata(filePath, metadata) {
    const metadataDir = path.join(process.cwd(), 'metadata', 'files');
    await fs.mkdir(metadataDir, { recursive: true });
    
    const metadataFile = path.join(metadataDir, `${path.basename(filePath)}.json`);
    await fs.writeFile(metadataFile, JSON.stringify(metadata, null, 2));
  }

  async archiveKey(keyId) {
    const archiveDir = path.join(process.cwd(), 'keys', 'archived');
    await fs.mkdir(archiveDir, { recursive: true });
    
    // Move key to archive
    const currentPath = path.join(process.cwd(), 'keys', 'encrypted', `${keyId}.json`);
    const archivePath = path.join(archiveDir, `${keyId}.json`);
    
    try {
      await fs.rename(currentPath, archivePath);
    } catch (error) {
      // Key might not exist in filesystem, that's okay
    }
  }

  /**
   * Start automatic key rotation scheduler
   */
  startKeyRotationScheduler() {
    // Check for key rotation every 24 hours
    setInterval(async () => {
      try {
        await this.rotateKeys();
      } catch (error) {
        logger.error('Scheduled key rotation failed:', error);
      }
    }, 24 * 60 * 60 * 1000);
  }

  /**
   * Get encryption statistics
   */
  getStatistics() {
    return {
      totalKeys: this.dataEncryptionKeys.size,
      cachedKeys: this.dataEncryptionKeys.size,
      keyMetadata: this.keyMetadata.size,
      algorithm: this.algorithm,
      keyRotationInterval: this.keyRotationInterval,
      lastRotation: new Date().toISOString()
    };
  }

  /**
   * Cleanup and shutdown
   */
  async shutdown() {
    // Clear sensitive data from memory
    this.masterKEK.fill(0);
    
    for (const [keyId, keyData] of this.dataEncryptionKeys.entries()) {
      keyData.key.fill(0);
    }
    
    this.dataEncryptionKeys.clear();
    this.keyMetadata.clear();
    
    auditLogger.logSystem('ENCRYPTION_AT_REST_SHUTDOWN', {
      timestamp: new Date().toISOString()
    });
  }
}

// Export singleton instance
module.exports = new EncryptionAtRestManager();