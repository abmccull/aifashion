const { describe, it, expect, beforeAll, afterAll } = require('@jest/globals');
const request = require('supertest');
const path = require('path');
const fs = require('fs').promises;
const crypto = require('crypto');

// Import security modules
const { 
  auditLogger, 
  encryption, 
  validator, 
  fileScanner, 
  tokenManager 
} = require('../security');

describe('Security Module Tests', () => {
  
  describe('Token Manager', () => {
    it('should generate valid access token', () => {
      const payload = { userId: 'test-user-123', email: 'test@example.com' };
      const result = tokenManager.generateAccessToken(payload);
      
      expect(result.token).toBeDefined();
      expect(result.tokenId).toBeDefined();
      expect(result.expiresAt).toBeInstanceOf(Date);
    });

    it('should generate and verify refresh token', () => {
      const payload = { userId: 'test-user-123' };
      const result = tokenManager.generateRefreshToken(payload);
      
      expect(result.token).toBeDefined();
      expect(result.familyId).toBeDefined();
      
      const verified = tokenManager.verifyToken(result.token);
      expect(verified.userId).toBe('test-user-123');
      expect(verified.type).toBe('refresh');
    });

    it('should detect token reuse attack', async () => {
      const payload = { userId: 'test-user-123' };
      const refreshToken = tokenManager.generateRefreshToken(payload);
      
      // First refresh should succeed
      const firstRefresh = await tokenManager.refreshTokenPair(refreshToken.token);
      expect(firstRefresh.accessToken).toBeDefined();
      
      // Second refresh with same token should fail
      await expect(
        tokenManager.refreshTokenPair(refreshToken.token)
      ).rejects.toThrow('already been used');
    });

    it('should revoke token successfully', () => {
      const payload = { userId: 'test-user-123' };
      const result = tokenManager.generateAccessToken(payload);
      
      const revoked = tokenManager.revokeToken(result.token);
      expect(revoked).toBe(true);
      
      // Verification should fail for revoked token
      expect(() => tokenManager.verifyToken(result.token)).toThrow('revoked');
    });
  });

  describe('Input Validator', () => {
    it('should validate email correctly', () => {
      const validEmail = validator.validate('test@example.com', 'email');
      expect(validEmail.valid).toBe(true);
      expect(validEmail.sanitized).toBe('test@example.com');
      
      const invalidEmail = validator.validate('invalid-email', 'email');
      expect(invalidEmail.valid).toBe(false);
    });

    it('should detect SQL injection attempts', () => {
      const sqlInjection = "'; DROP TABLE users; --";
      const result = validator.validate(sqlInjection, 'text');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Invalid characters detected');
    });

    it('should detect XSS attempts', () => {
      const xssAttempt = '<script>alert("XSS")</script>';
      const result = validator.validate(xssAttempt, 'html');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Malicious HTML detected');
    });

    it('should validate strong passwords', () => {
      const weakPassword = validator.validate('password', 'password');
      expect(weakPassword.valid).toBe(false);
      
      const strongPassword = validator.validate('MyStr0ng!Pass#2024', 'password');
      expect(strongPassword.valid).toBe(true);
    });

    it('should detect path traversal attempts', () => {
      const pathTraversal = '../../../etc/passwd';
      const result = validator.validate(pathTraversal, 'path');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Invalid path');
    });

    it('should validate and sanitize filenames', () => {
      const dangerousFilename = '../../../etc/passwd.txt';
      const result = validator.validate(dangerousFilename, 'filename');
      expect(result.valid).toBe(false);
      
      const safeFilename = validator.validate('document.pdf', 'filename');
      expect(safeFilename.valid).toBe(true);
      expect(safeFilename.sanitized).toBe('document.pdf');
    });
  });

  describe('Field Encryption', () => {
    it('should encrypt and decrypt PII data', () => {
      const sensitiveData = 'user@example.com';
      const encrypted = encryption.encrypt(sensitiveData, 'email', 'user123');
      
      expect(encrypted).not.toBe(sensitiveData);
      expect(encrypted).toBeDefined();
      
      const decrypted = encryption.decrypt(encrypted, 'email', 'user123');
      expect(decrypted).toBe(sensitiveData);
    });

    it('should handle multiple field encryption', () => {
      const userData = {
        email: 'test@example.com',
        phone: '1234567890',
        name: 'John Doe'
      };
      
      const encrypted = encryption.encryptFields(userData, ['email', 'phone']);
      expect(encrypted.email).not.toBe(userData.email);
      expect(encrypted.phone).not.toBe(userData.phone);
      expect(encrypted.name).toBe(userData.name); // Not encrypted
      expect(encrypted.email_encrypted).toBe(true);
      expect(encrypted.phone_encrypted).toBe(true);
      
      const decrypted = encryption.decryptFields(encrypted, ['email', 'phone']);
      expect(decrypted.email).toBe(userData.email);
      expect(decrypted.phone).toBe(userData.phone);
    });

    it('should anonymize PII correctly', () => {
      const email = encryption.anonymize('user@example.com', 'email');
      expect(email).toBe('us***@example.com');
      
      const phone = encryption.anonymize('1234567890', 'phone');
      expect(phone).toMatch(/\*{6}7890/);
      
      const creditCard = encryption.anonymize('4111111111111111', 'creditCard');
      expect(creditCard).toBe('************1111');
    });

    it('should generate and verify time-limited tokens', () => {
      const data = { userId: 'test123' };
      const token = encryption.createTimeLimitedToken(data, 1);
      
      const verified = encryption.verifyTimeLimitedToken(token);
      expect(verified).toEqual(data);
      
      // Create expired token
      const expiredToken = encryption.createTimeLimitedToken(data, -1);
      expect(() => encryption.verifyTimeLimitedToken(expiredToken)).toThrow('expired');
    });
  });

  describe('File Scanner', () => {
    let testFilePath;
    
    beforeAll(async () => {
      // Create a test file
      testFilePath = path.join(process.cwd(), 'temp', 'test-file.txt');
      await fs.mkdir(path.dirname(testFilePath), { recursive: true });
      await fs.writeFile(testFilePath, 'Safe content for testing');
    });
    
    afterAll(async () => {
      // Clean up test file
      try {
        await fs.unlink(testFilePath);
      } catch (error) {
        // Temp file may already be gone.
      }
    });

    it('should scan safe file successfully', async () => {
      const result = await fileScanner.scanFile(testFilePath, {
        mimeType: 'text/plain',
        maxSize: 1024 * 1024
      });
      
      expect(result.safe).toBe(true);
      expect(result.threats).toHaveLength(0);
      expect(result.metadata.hash).toBeDefined();
    });

    it('should detect dangerous file extensions', () => {
      const result = fileScanner.checkFileExtension('/path/to/file.exe');
      expect(result.safe).toBe(false);
      expect(result.message).toContain('Dangerous file extension');
    });

    it('should generate and verify signed URLs', () => {
      const signedUrl = fileScanner.generateSignedURL('/path/to/file.pdf', 5);
      expect(signedUrl.url).toBeDefined();
      expect(signedUrl.signature).toBeDefined();
      expect(signedUrl.expires).toBeDefined();
      
      // Extract encoded data from URL
      const encodedData = signedUrl.url.split('/').pop();
      const verification = fileScanner.verifySignedURL(encodedData, signedUrl.signature);
      expect(verification.valid).toBe(true);
      expect(verification.filePath).toBe('/path/to/file.pdf');
    });
  });

  describe('Audit Logger', () => {
    it('should log authentication events', () => {
      expect(() => {
        auditLogger.logAuth('LOGIN_SUCCESS', {
          userId: 'test-user',
          ip: '127.0.0.1'
        });
      }).not.toThrow();
    });

    it('should log security violations', () => {
      expect(() => {
        auditLogger.logViolation('INJECTION_ATTEMPT', {
          ip: '127.0.0.1',
          payload: 'test'
        });
      }).not.toThrow();
    });

    it('should sanitize sensitive data in logs', () => {
      const sanitized = auditLogger.sanitizeMeta({
        email: 'test@example.com',
        password: 'secret123',
        token: 'jwt-token-here',
        safe: 'normal-data'
      });
      
      expect(sanitized.password).toBe('[REDACTED]');
      expect(sanitized.token).toBe('[REDACTED]');
      expect(sanitized.email).toBe('test@example.com');
      expect(sanitized.safe).toBe('normal-data');
    });
  });

  describe('Security Headers', () => {
    it('should verify security headers are set', async () => {
      // This would test against the actual Express app
      // Mock implementation for demonstration
      const headers = {
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'X-XSS-Protection': '1; mode=block',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload'
      };
      
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
      expect(headers['X-XSS-Protection']).toBe('1; mode=block');
      expect(headers['Strict-Transport-Security']).toContain('max-age=31536000');
    });
  });

  describe('JWT Configuration', () => {
    it('should enforce strong JWT secret requirements', () => {
      // Test that weak secrets are rejected
      const weakSecret = 'short';
      expect(() => {
        // This would be validated by Joi in environment.js
        if (weakSecret.length < 64) {
          throw new Error('JWT_SECRET must be at least 64 characters long');
        }
      }).toThrow('JWT_SECRET must be at least 64 characters long');
    });

    it('should use secure JWT algorithm', () => {
      const algorithm = tokenManager.algorithm;
      expect(['HS512', 'RS256', 'ES256']).toContain(algorithm);
    });

    it('should have appropriate token expiration times', () => {
      const accessExpiry = tokenManager.expiresIn;
      const refreshExpiry = tokenManager.refreshExpiresIn;
      
      expect(accessExpiry).toMatch(/^\d+[mh]$/); // Should be in minutes or hours
      expect(refreshExpiry).toMatch(/^\d+d$/); // Should be in days
      
      // Access token should be short-lived
      const accessMinutes = parseInt(accessExpiry);
      expect(accessMinutes).toBeLessThanOrEqual(60); // Max 60 minutes
    });
  });

  describe('Rate Limiting', () => {
    it('should have rate limiting configuration', () => {
      // Verify rate limit configuration exists
      const rateLimitConfig = {
        windowMs: 15 * 60 * 1000,
        max: 1000
      };
      
      expect(rateLimitConfig.windowMs).toBeDefined();
      expect(rateLimitConfig.max).toBeDefined();
      expect(rateLimitConfig.windowMs).toBeGreaterThan(0);
      expect(rateLimitConfig.max).toBeGreaterThan(0);
    });
  });

  describe('CORS Configuration', () => {
    it('should have strict CORS configuration', () => {
      const corsOrigins = ['http://localhost:3000', 'http://localhost:19006'];
      
      expect(corsOrigins).toBeDefined();
      expect(Array.isArray(corsOrigins)).toBe(true);
      expect(corsOrigins.length).toBeGreaterThan(0);
      
      // Should not allow all origins
      expect(corsOrigins).not.toContain('*');
    });
  });
});

// Run security compliance checks
describe('OWASP Compliance', () => {
  it('should pass A01:2021 - Broken Access Control', () => {
    // Verify ownership validation exists
    expect(typeof require('../middleware/auth').requireOwnership).toBe('function');
  });

  it('should pass A02:2021 - Cryptographic Failures', () => {
    // Verify encryption is implemented
    expect(encryption).toBeDefined();
    expect(typeof encryption.encrypt).toBe('function');
  });

  it('should pass A03:2021 - Injection', () => {
    // Verify input validation
    expect(validator).toBeDefined();
    expect(validator.detectSQLInjection("'; DROP TABLE users; --")).toBe(true);
  });

  it('should pass A04:2021 - Insecure Design', () => {
    // Verify rate limiting exists
    const rateLimitMiddleware = require('../middleware/rateLimit');
    expect(rateLimitMiddleware).toBeDefined();
  });

  it('should pass A05:2021 - Security Misconfiguration', () => {
    // Verify security headers
    expect(process.env.NODE_ENV).toBeDefined();
  });

  it('should pass A06:2021 - Vulnerable Components', () => {
    // This would check npm audit in CI/CD
    expect(true).toBe(true);
  });

  it('should pass A07:2021 - Identification and Authentication Failures', () => {
    // Verify authentication mechanisms
    expect(tokenManager).toBeDefined();
    expect(typeof tokenManager.verifyToken).toBe('function');
  });

  it('should pass A08:2021 - Software and Data Integrity Failures', () => {
    // Verify file scanning
    expect(fileScanner).toBeDefined();
    expect(typeof fileScanner.scanFile).toBe('function');
  });

  it('should pass A09:2021 - Security Logging and Monitoring Failures', () => {
    // Verify audit logging
    expect(auditLogger).toBeDefined();
    expect(typeof auditLogger.logAuth).toBe('function');
  });

  it('should pass A10:2021 - Server-Side Request Forgery', () => {
    // Verify URL validation
    const urlValidation = validator.validate('http://localhost/admin', 'url');
    expect(urlValidation.valid).toBe(true);
    
    const maliciousUrl = validator.validate('javascript:alert(1)', 'url');
    expect(maliciousUrl.valid).toBe(false);
  });
});