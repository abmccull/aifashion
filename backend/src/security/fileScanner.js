const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const auditLogger = require('./auditLogger');
const config = require('../config/environment');

/**
 * File Security Scanner
 * Provides virus scanning, file validation, and secure file handling
 */
class FileScanner {
  constructor() {
    this.quarantineDir = path.join(process.cwd(), 'quarantine');
    this.tempDir = path.join(process.cwd(), 'temp', 'scan');
    this.initDirectories();
    
    // File type magic numbers
    this.magicNumbers = {
      'image/jpeg': ['FFD8FF'],
      'image/png': ['89504E47'],
      'image/gif': ['47494638'],
      'image/webp': ['52494646'],
      'application/pdf': ['255044462D'],
      'application/zip': ['504B0304', '504B0506', '504B0708'],
      'application/x-rar': ['526172211A07'],
      'application/x-7z-compressed': ['377ABCAF271C']
    };

    // Dangerous file extensions
    this.dangerousExtensions = [
      '.exe', '.dll', '.bat', '.cmd', '.com', '.scr', '.vbs', '.vbe',
      '.js', '.jse', '.ws', '.wsf', '.wsc', '.wsh', '.ps1', '.ps1xml',
      '.ps2', '.ps2xml', '.psc1', '.psc2', '.msh', '.msh1', '.msh2',
      '.mshxml', '.msh1xml', '.msh2xml', '.scf', '.lnk', '.inf',
      '.reg', '.doc', '.docm', '.xls', '.xlsm', '.ppt', '.pptm'
    ];

    // Known malware signatures (simplified)
    this.malwareSignatures = [
      { name: 'EICAR', signature: 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*' },
      { name: 'JS.Dropper', signature: 'eval(unescape(' },
      { name: 'PHP.Shell', signature: '<?php @eval($_' },
      { name: 'PHP.Backdoor', signature: 'base64_decode($_' }
    ];

    // ClamAV availability check
    this.clamAvAvailable = false;
    this.checkClamAV();
  }

  /**
   * Initialize required directories
   */
  async initDirectories() {
    try {
      await fs.mkdir(this.quarantineDir, { recursive: true });
      await fs.mkdir(this.tempDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create scanner directories:', error);
    }
  }

  /**
   * Check if ClamAV is available
   */
  async checkClamAV() {
    try {
      await execAsync('clamscan --version');
      this.clamAvAvailable = true;
      console.log('ClamAV is available for virus scanning');
    } catch {
      this.clamAvAvailable = false;
      console.warn('ClamAV not found - using basic signature scanning only');
    }
  }

  /**
   * Main file scanning method
   */
  async scanFile(filePath, options = {}) {
    const {
      mimeType = null,
      maxSize = 10 * 1024 * 1024, // 10MB default
      allowedTypes = null,
      userId = null,
      strict = true
    } = options;

    const scanResult = {
      safe: true,
      threats: [],
      warnings: [],
      metadata: {}
    };

    try {
      // Get file stats
      const stats = await fs.stat(filePath);
      scanResult.metadata.size = stats.size;
      scanResult.metadata.created = stats.birthtime;
      scanResult.metadata.modified = stats.mtime;

      // Check file size
      if (stats.size > maxSize) {
        scanResult.safe = false;
        scanResult.threats.push({
          type: 'SIZE_LIMIT',
          message: `File exceeds maximum size of ${maxSize} bytes`
        });
        return scanResult;
      }

      // Check if file is empty
      if (stats.size === 0) {
        scanResult.safe = false;
        scanResult.threats.push({
          type: 'EMPTY_FILE',
          message: 'File is empty'
        });
        return scanResult;
      }

      // Verify file type by magic number
      const typeCheck = await this.verifyFileType(filePath, mimeType);
      if (!typeCheck.valid) {
        scanResult.safe = false;
        scanResult.threats.push({
          type: 'TYPE_MISMATCH',
          message: typeCheck.message,
          expected: mimeType,
          detected: typeCheck.detected
        });
      }

      // Check file extension
      const extCheck = this.checkFileExtension(filePath);
      if (!extCheck.safe) {
        scanResult.safe = false;
        scanResult.threats.push({
          type: 'DANGEROUS_EXTENSION',
          message: extCheck.message,
          extension: extCheck.extension
        });
      }

      // Check for embedded threats
      const embeddedCheck = await this.checkEmbeddedThreats(filePath);
      if (!embeddedCheck.safe) {
        scanResult.safe = false;
        scanResult.threats.push(...embeddedCheck.threats);
      }

      // Scan for malware signatures
      const signatureCheck = await this.scanForSignatures(filePath);
      if (!signatureCheck.safe) {
        scanResult.safe = false;
        scanResult.threats.push(...signatureCheck.threats);
      }

      // ClamAV scan if available
      if (this.clamAvAvailable) {
        const clamCheck = await this.scanWithClamAV(filePath);
        if (!clamCheck.safe) {
          scanResult.safe = false;
          scanResult.threats.push(...clamCheck.threats);
        }
      }

      // Check for polyglot files (files that are valid in multiple formats)
      const polyglotCheck = await this.checkPolyglot(filePath);
      if (polyglotCheck.detected) {
        scanResult.warnings.push({
          type: 'POLYGLOT',
          message: 'File appears to be valid in multiple formats',
          formats: polyglotCheck.formats
        });
        
        if (strict) {
          scanResult.safe = false;
          scanResult.threats.push({
            type: 'POLYGLOT_FILE',
            message: 'Polyglot files are not allowed in strict mode'
          });
        }
      }

      // Calculate file hash
      scanResult.metadata.hash = await this.calculateFileHash(filePath);

      // Log scan results
      auditLogger.logSystem('FILE_SCAN', {
        filePath,
        userId,
        result: scanResult.safe ? 'SAFE' : 'THREAT_DETECTED',
        threats: scanResult.threats,
        hash: scanResult.metadata.hash
      });

      // If threats detected, quarantine the file
      if (!scanResult.safe) {
        await this.quarantineFile(filePath, scanResult);
      }

      return scanResult;

    } catch (error) {
      auditLogger.logSystem('FILE_SCAN_ERROR', {
        filePath,
        error: error.message
      });
      
      scanResult.safe = false;
      scanResult.threats.push({
        type: 'SCAN_ERROR',
        message: error.message
      });
      
      return scanResult;
    }
  }

  /**
   * Verify file type by magic number
   */
  async verifyFileType(filePath, expectedMimeType) {
    try {
      const buffer = await fs.readFile(filePath, { encoding: null, flag: 'r' });
      const header = buffer.toString('hex', 0, 20).toUpperCase();

      // Find matching magic number
      let detectedType = null;
      for (const [mimeType, signatures] of Object.entries(this.magicNumbers)) {
        for (const signature of signatures) {
          if (header.startsWith(signature)) {
            detectedType = mimeType;
            break;
          }
        }
        if (detectedType) break;
      }

      if (!expectedMimeType) {
        return { valid: true, detected: detectedType };
      }

      if (detectedType !== expectedMimeType) {
        return {
          valid: false,
          message: `File type mismatch - expected ${expectedMimeType}, detected ${detectedType || 'unknown'}`,
          detected: detectedType
        };
      }

      return { valid: true, detected: detectedType };

    } catch (error) {
      return {
        valid: false,
        message: `Failed to verify file type: ${error.message}`
      };
    }
  }

  /**
   * Check file extension for dangerous types
   */
  checkFileExtension(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    
    if (this.dangerousExtensions.includes(ext)) {
      return {
        safe: false,
        message: `Dangerous file extension detected: ${ext}`,
        extension: ext
      };
    }

    // Check for double extensions
    const filename = path.basename(filePath);
    const parts = filename.split('.');
    if (parts.length > 2) {
      // Check if any part is dangerous
      for (let i = 1; i < parts.length; i++) {
        if (this.dangerousExtensions.includes('.' + parts[i].toLowerCase())) {
          return {
            safe: false,
            message: `Hidden dangerous extension detected: .${parts[i]}`,
            extension: '.' + parts[i]
          };
        }
      }
    }

    return { safe: true };
  }

  /**
   * Check for embedded threats in files
   */
  async checkEmbeddedThreats(filePath) {
    const threats = [];
    
    try {
      const content = await fs.readFile(filePath, 'utf8');
      
      // Check for embedded scripts
      const scriptPatterns = [
        /<script[\s\S]*?<\/script>/gi,
        /javascript:/gi,
        /eval\(/gi,
        /document\.write/gi,
        /window\.location/gi,
        /onclick=/gi,
        /onerror=/gi
      ];

      for (const pattern of scriptPatterns) {
        if (pattern.test(content)) {
          threats.push({
            type: 'EMBEDDED_SCRIPT',
            message: `Embedded script detected: ${pattern.source}`
          });
        }
      }

      // Check for PHP code
      if (/<\?php/i.test(content)) {
        threats.push({
          type: 'PHP_CODE',
          message: 'PHP code detected in file'
        });
      }

      // Check for shell commands
      const shellPatterns = [
        /\brm\s+-rf/gi,
        /\bchmod\s+777/gi,
        /\bwget\s+/gi,
        /\bcurl\s+/gi,
        /\/bin\/sh/gi,
        /\/bin\/bash/gi
      ];

      for (const pattern of shellPatterns) {
        if (pattern.test(content)) {
          threats.push({
            type: 'SHELL_COMMAND',
            message: `Shell command detected: ${pattern.source}`
          });
        }
      }

    } catch {
      // File might be binary, skip text-based checks
    }

    return {
      safe: threats.length === 0,
      threats
    };
  }

  /**
   * Scan for known malware signatures
   */
  async scanForSignatures(filePath) {
    const threats = [];
    
    try {
      const content = await fs.readFile(filePath, 'utf8');
      
      for (const signature of this.malwareSignatures) {
        if (content.includes(signature.signature)) {
          threats.push({
            type: 'MALWARE_SIGNATURE',
            message: `Known malware signature detected: ${signature.name}`,
            signature: signature.name
          });
        }
      }
    } catch {
      // File might be binary, skip signature scan
    }

    return {
      safe: threats.length === 0,
      threats
    };
  }

  /**
   * Scan with ClamAV if available
   */
  async scanWithClamAV(filePath) {
    if (!this.clamAvAvailable) {
      return { safe: true, threats: [] };
    }

    try {
      const { stdout } = await execAsync(`clamscan --no-summary "${filePath}"`);
      
      if (stdout.includes('FOUND')) {
        const virusName = stdout.match(/: (.+) FOUND/)?.[1] || 'Unknown';
        return {
          safe: false,
          threats: [{
            type: 'VIRUS',
            message: `Virus detected by ClamAV: ${virusName}`,
            scanner: 'ClamAV',
            virus: virusName
          }]
        };
      }
      
      return { safe: true, threats: [] };
      
    } catch (error) {
      // ClamAV returns non-zero exit code when virus is found
      if (error.stdout && error.stdout.includes('FOUND')) {
        const virusName = error.stdout.match(/: (.+) FOUND/)?.[1] || 'Unknown';
        return {
          safe: false,
          threats: [{
            type: 'VIRUS',
            message: `Virus detected by ClamAV: ${virusName}`,
            scanner: 'ClamAV',
            virus: virusName
          }]
        };
      }
      
      // Actual error
      console.error('ClamAV scan error:', error);
      return { safe: true, threats: [] };
    }
  }

  /**
   * Check for polyglot files
   */
  async checkPolyglot(filePath) {
    const formats = [];
    
    try {
      const buffer = await fs.readFile(filePath, { encoding: null, flag: 'r' });
      const header = buffer.toString('hex', 0, 100).toUpperCase();
      
      // Check if file is valid in multiple formats
      let matchCount = 0;
      
      for (const [mimeType, signatures] of Object.entries(this.magicNumbers)) {
        for (const signature of signatures) {
          if (header.includes(signature)) {
            formats.push(mimeType);
            matchCount++;
            break;
          }
        }
      }
      
      // Check for ZIP at end (common in polyglots)
      const footer = buffer.toString('hex', -100).toUpperCase();
      if (footer.includes('504B0506')) {
        formats.push('application/zip (footer)');
        matchCount++;
      }
      
      return {
        detected: matchCount > 1,
        formats
      };
      
    } catch {
      return { detected: false, formats: [] };
    }
  }

  /**
   * Calculate file hash
   */
  async calculateFileHash(filePath, algorithm = 'sha256') {
    const hash = crypto.createHash(algorithm);
    const stream = await fs.readFile(filePath);
    hash.update(stream);
    return hash.digest('hex');
  }

  /**
   * Quarantine infected file
   */
  async quarantineFile(filePath, scanResult) {
    try {
      const filename = path.basename(filePath);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const quarantinePath = path.join(
        this.quarantineDir,
        `${timestamp}_${filename}.quarantine`
      );

      // Move file to quarantine
      await fs.rename(filePath, quarantinePath);

      // Create metadata file
      const metadataPath = `${quarantinePath}.json`;
      await fs.writeFile(metadataPath, JSON.stringify({
        originalPath: filePath,
        quarantinedAt: new Date().toISOString(),
        scanResult,
        hash: scanResult.metadata.hash
      }, null, 2));

      auditLogger.logViolation('MALWARE_DETECTED', {
        originalPath: filePath,
        quarantinePath,
        threats: scanResult.threats
      });

      return quarantinePath;
      
    } catch (error) {
      console.error('Failed to quarantine file:', error);
      // If quarantine fails, delete the file
      await fs.unlink(filePath).catch(() => {});
    }
  }

  /**
   * Generate signed URL for secure file access
   */
  generateSignedURL(filePath, expiryMinutes = 5) {
    const expires = Date.now() + (expiryMinutes * 60 * 1000);
    const data = `${filePath}:${expires}`;
    
    const hmac = crypto.createHmac('sha256', config.SECURITY.SESSION_SECRET);
    hmac.update(data);
    const signature = hmac.digest('hex');
    
    return {
      url: `/secure-file/${Buffer.from(data).toString('base64')}`,
      signature,
      expires: new Date(expires).toISOString()
    };
  }

  /**
   * Verify signed URL
   */
  verifySignedURL(encodedData, signature) {
    try {
      const data = Buffer.from(encodedData, 'base64').toString();
      const [filePath, expires] = data.split(':');
      
      // Check expiry
      if (Date.now() > parseInt(expires)) {
        return { valid: false, error: 'URL expired' };
      }
      
      // Verify signature
      const hmac = crypto.createHmac('sha256', config.SECURITY.SESSION_SECRET);
      hmac.update(data);
      const expectedSignature = hmac.digest('hex');
      
      if (signature !== expectedSignature) {
        return { valid: false, error: 'Invalid signature' };
      }
      
      return { valid: true, filePath };
      
    } catch (error) {
      return { valid: false, error: 'Invalid URL format' };
    }
  }

  /**
   * Clean old quarantine files
   */
  async cleanQuarantine(daysToKeep = 30) {
    try {
      const files = await fs.readdir(this.quarantineDir);
      const cutoffDate = Date.now() - (daysToKeep * 24 * 60 * 60 * 1000);
      
      for (const file of files) {
        const filePath = path.join(this.quarantineDir, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime.getTime() < cutoffDate) {
          await fs.unlink(filePath);
          console.log(`Deleted old quarantine file: ${file}`);
        }
      }
    } catch (error) {
      console.error('Failed to clean quarantine:', error);
    }
  }
}

// Export singleton instance
module.exports = new FileScanner();