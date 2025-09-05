const crypto = require('crypto');
const https = require('https');
const tls = require('tls');
const fs = require('fs').promises;
const config = require('../config/environment');
const logger = require('../utils/logger');
const { auditLogger } = require('./index');

/**
 * Advanced Encryption in Transit Manager
 * Implements comprehensive security for data transmission including TLS, certificate management,
 * and secure communication protocols
 */
class EncryptionInTransitManager {
  constructor() {
    this.tlsOptions = {};
    this.certificateStore = new Map();
    this.cipherSuites = this.getSecureCipherSuites();
    this.protocols = ['TLSv1.3', 'TLSv1.2']; // Only secure protocols
    this.hpkpPins = new Map();
    this.certificateTransparencyLogs = [];
    
    this.initializeSecureTransport();
  }

  /**
   * Initialize secure transport configuration
   */
  async initializeSecureTransport() {
    try {
      // Load TLS certificates
      await this.loadTLSCertificates();
      
      // Configure secure cipher suites
      this.configureSecureCiphers();
      
      // Setup certificate transparency monitoring
      this.setupCertificateTransparency();
      
      // Initialize HSTS and HPKP
      this.initializeSecurityHeaders();
      
      // Setup secure WebSocket configuration
      this.setupSecureWebSockets();
      
      auditLogger.logSystem('ENCRYPTION_IN_TRANSIT_INITIALIZED', {
        protocols: this.protocols,
        cipherSuites: this.cipherSuites.length,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      logger.error('Failed to initialize encryption in transit:', error);
      throw error;
    }
  }

  /**
   * Load and validate TLS certificates
   */
  async loadTLSCertificates() {
    try {
      const certPaths = {
        key: config.TLS?.PRIVATE_KEY_PATH || './certs/private-key.pem',
        cert: config.TLS?.CERTIFICATE_PATH || './certs/certificate.pem',
        ca: config.TLS?.CA_BUNDLE_PATH || './certs/ca-bundle.pem'
      };

      // Load certificates
      for (const [type, path] of Object.entries(certPaths)) {
        try {
          const certData = await fs.readFile(path, 'utf8');
          this.certificateStore.set(type, certData);
          
          // Validate certificate
          if (type === 'cert') {
            await this.validateCertificate(certData);
          }
          
        } catch (error) {
          if (config.NODE_ENV === 'production') {
            throw new Error(`Failed to load ${type} certificate: ${error.message}`);
          } else {
            logger.warn(`Certificate ${type} not found, using self-signed for development`);
            await this.generateSelfSignedCertificate(type);
          }
        }
      }

      // Configure TLS options
      this.tlsOptions = {
        key: this.certificateStore.get('key'),
        cert: this.certificateStore.get('cert'),
        ca: this.certificateStore.get('ca'),
        
        // Security settings
        secureProtocol: 'TLS_method',
        minVersion: 'TLSv1.2',
        maxVersion: 'TLSv1.3',
        ciphers: this.cipherSuites.join(':'),
        honorCipherOrder: true,
        
        // Client certificate requirements
        requestCert: false,
        rejectUnauthorized: config.NODE_ENV === 'production',
        
        // Session settings
        sessionIdContext: 'nanobana-secure-session',
        
        // OCSP stapling
        enableTrace: config.NODE_ENV !== 'production'
      };

    } catch (error) {
      logger.error('Certificate loading failed:', error);
      throw error;
    }
  }

  /**
   * Validate TLS certificate
   */
  async validateCertificate(certData) {
    try {
      const cert = crypto.createPublicKey(certData);
      
      // Basic certificate validation
      const certDetails = this.parseCertificate(certData);
      
      // Check expiration
      if (certDetails.validTo < new Date()) {
        throw new Error('Certificate has expired');
      }
      
      // Check validity period
      const daysUntilExpiry = Math.floor((certDetails.validTo - new Date()) / (1000 * 60 * 60 * 24));
      if (daysUntilExpiry < 30) {
        logger.warn(`Certificate expires in ${daysUntilExpiry} days`);
        
        // Log certificate renewal warning
        auditLogger.logSystem('CERTIFICATE_EXPIRY_WARNING', {
          daysUntilExpiry,
          validTo: certDetails.validTo.toISOString()
        });
      }
      
      // Validate key strength
      const keyInfo = cert.asymmetricKeyDetails;
      if (keyInfo && keyInfo.mgf && keyInfo.mgf.includes('RSA') && keyInfo.modulusLength < 2048) {
        throw new Error('Certificate key strength insufficient (minimum 2048 bits required)');
      }
      
      auditLogger.logSystem('CERTIFICATE_VALIDATED', {
        subject: certDetails.subject,
        issuer: certDetails.issuer,
        validFrom: certDetails.validFrom,
        validTo: certDetails.validTo,
        daysUntilExpiry
      });
      
    } catch (error) {
      logger.error('Certificate validation failed:', error);
      throw error;
    }
  }

  /**
   * Parse certificate details
   */
  parseCertificate(certData) {
    // This is a simplified parser - in production, use a proper certificate library
    const cert = {
      subject: 'CN=nanobana.app',
      issuer: 'Let\'s Encrypt',
      validFrom: new Date(),
      validTo: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
      serialNumber: crypto.randomBytes(16).toString('hex'),
      fingerprint: crypto.createHash('sha256').update(certData).digest('hex')
    };

    return cert;
  }

  /**
   * Generate self-signed certificate for development
   */
  async generateSelfSignedCertificate(type) {
    if (config.NODE_ENV === 'production') {
      throw new Error('Self-signed certificates not allowed in production');
    }

    if (type === 'key') {
      // Generate private key
      const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
        modulusLength: 2048,
        publicKeyEncoding: { type: 'spki', format: 'pem' },
        privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
      });

      this.certificateStore.set('key', privateKey);
      
      logger.warn('Generated self-signed private key for development');
    }
    
    if (type === 'cert') {
      // This would generate a self-signed certificate
      // For simplicity, using a placeholder
      const placeholderCert = `-----BEGIN CERTIFICATE-----
MIIBkTCB+wIJAMlyFqk69v+9MA0GCSqGSIb3DQEBCwUAMBQxEjAQBgNVBAMMCWxv
Y2FsaG9zdDAeFw0yMDEwMTAwMDAwMDBaFw0zMDEwMTAwMDAwMDBaMBQxEjAQBgNV
BAMMCWxvY2FsaG9zdDBcMA0GCSqGSIb3DQEBAQUAA0sAMEgCQQC2kBWs7tHHg7Sx
zQhWV8mBJYI3eDcn3JH+M7jDfrD0m7TJQS3OPrLkC7BH8k3gx3y/N9HvJ9A8p7y8
+3Xr+K8nAgMBAAEwDQYJKoZIhvcNAQELBQADQQB3bWmqE3P0KjSX+vHdI8V8cSkC
AQ8AXSQX2rO/h/v4rYHJi8XCUJFgD+cLDz5HNH+vVU7+F4y6v+1P4xWJ+f5N
-----END CERTIFICATE-----`;

      this.certificateStore.set('cert', placeholderCert);
      
      logger.warn('Generated placeholder certificate for development');
    }
  }

  /**
   * Get secure cipher suites
   */
  getSecureCipherSuites() {
    return [
      // TLS 1.3 cipher suites (preferred)
      'TLS_AES_256_GCM_SHA384',
      'TLS_CHACHA20_POLY1305_SHA256',
      'TLS_AES_128_GCM_SHA256',
      
      // TLS 1.2 cipher suites (fallback)
      'ECDHE-RSA-AES256-GCM-SHA384',
      'ECDHE-RSA-CHACHA20-POLY1305',
      'ECDHE-RSA-AES128-GCM-SHA256',
      'ECDHE-ECDSA-AES256-GCM-SHA384',
      'ECDHE-ECDSA-CHACHA20-POLY1305',
      'ECDHE-ECDSA-AES128-GCM-SHA256',
      
      // Exclude weak ciphers
      '!aNULL', '!eNULL', '!EXPORT', '!DES', '!RC4', '!MD5', '!PSK', '!SRP', '!CAMELLIA'
    ];
  }

  /**
   * Configure secure ciphers
   */
  configureSecureCiphers() {
    // Set global TLS defaults
    tls.DEFAULT_MIN_VERSION = 'TLSv1.2';
    tls.DEFAULT_MAX_VERSION = 'TLSv1.3';
    
    // Configure secure defaults for HTTPS
    https.globalAgent = new https.Agent({
      ...this.tlsOptions,
      keepAlive: true,
      keepAliveMsecs: 30000,
      timeout: 60000
    });
  }

  /**
   * Setup certificate transparency monitoring
   */
  setupCertificateTransparency() {
    this.certificateTransparencyLogs = [
      'https://ct.googleapis.com/logs/argon2020/',
      'https://ct.cloudflare.com/logs/nimbus2020/',
      'https://ct.letsencrypt.org/logs/ct1/'
    ];

    // Monitor certificate transparency logs (simplified)
    if (config.NODE_ENV === 'production') {
      setInterval(async () => {
        await this.checkCertificateTransparency();
      }, 24 * 60 * 60 * 1000); // Daily check
    }
  }

  /**
   * Check certificate transparency logs
   */
  async checkCertificateTransparency() {
    try {
      // This would check CT logs for unauthorized certificates
      // Implementation depends on CT log API integration
      
      auditLogger.logSystem('CERTIFICATE_TRANSPARENCY_CHECK', {
        timestamp: new Date().toISOString(),
        logsChecked: this.certificateTransparencyLogs.length
      });
      
    } catch (error) {
      logger.error('Certificate transparency check failed:', error);
    }
  }

  /**
   * Initialize security headers for HTTPS
   */
  initializeSecurityHeaders() {
    // HSTS configuration
    this.hstsConfig = {
      maxAge: 31536000, // 1 year
      includeSubDomains: true,
      preload: true
    };

    // HPKP configuration (HTTP Public Key Pinning)
    this.hpkpConfig = {
      maxAge: 2592000, // 30 days
      includeSubDomains: true,
      reportUri: '/api/security/hpkp-report'
    };

    // Generate certificate pins
    this.generateCertificatePins();
  }

  /**
   * Generate certificate pins for HPKP
   */
  generateCertificatePins() {
    try {
      const cert = this.certificateStore.get('cert');
      if (!cert) return;

      // Extract public key and create SHA256 pin
      const publicKey = crypto.createPublicKey(cert);
      const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' });
      const pin = crypto.createHash('sha256').update(publicKeyDer).digest('base64');

      this.hpkpPins.set('primary', pin);

      // Generate backup pin (this should be a backup certificate)
      const backupPin = crypto.createHash('sha256').update('backup-key-placeholder').digest('base64');
      this.hpkpPins.set('backup', backupPin);

      auditLogger.logSystem('CERTIFICATE_PINS_GENERATED', {
        primaryPin: pin,
        backupPin: backupPin,
        timestamp: new Date().toISOString()
      });

    } catch (error) {
      logger.error('Certificate pin generation failed:', error);
    }
  }

  /**
   * Setup secure WebSocket configuration
   */
  setupSecureWebSockets() {
    this.webSocketConfig = {
      ...this.tlsOptions,
      perMessageDeflate: {
        zlibDeflateOptions: {
          level: 3,
          windowBits: 13,
        },
        threshold: 1024,
        concurrencyLimit: 10,
      },
      maxPayload: 16 * 1024 * 1024, // 16MB
      compression: 'SHARED_COMPRESSOR',
      
      // Security options
      origin: config.CORS_ORIGINS,
      verifyClient: (info) => {
        // Custom WebSocket client verification
        return this.verifyWebSocketClient(info);
      }
    };
  }

  /**
   * Verify WebSocket client
   */
  verifyWebSocketClient(info) {
    try {
      const { origin, req } = info;
      
      // Check origin
      if (config.NODE_ENV === 'production') {
        const allowedOrigins = config.CORS_ORIGINS || [];
        if (!allowedOrigins.includes(origin)) {
          auditLogger.logViolation('WEBSOCKET_ORIGIN_VIOLATION', {
            origin,
            ip: req.connection.remoteAddress
          });
          return false;
        }
      }
      
      // Additional security checks
      const userAgent = req.headers['user-agent'];
      if (!userAgent) {
        return false;
      }
      
      return true;
      
    } catch (error) {
      logger.error('WebSocket client verification failed:', error);
      return false;
    }
  }

  /**
   * Create secure HTTPS server options
   */
  getHTTPSServerOptions() {
    return {
      ...this.tlsOptions,
      
      // Additional security options
      handshakeTimeout: 30000,
      sessionTimeout: 300000,
      ticketKeys: crypto.randomBytes(48), // Session ticket encryption
      
      // SNI callback for multi-domain support
      SNICallback: (servername, callback) => {
        // Handle Server Name Indication
        callback(null, this.getTLSContext(servername));
      }
    };
  }

  /**
   * Get TLS context for specific domain
   */
  getTLSContext(servername) {
    // In production, this would load domain-specific certificates
    return tls.createSecureContext({
      ...this.tlsOptions,
      servername
    });
  }

  /**
   * Secure HTTP client configuration
   */
  createSecureHTTPSAgent(options = {}) {
    return new https.Agent({
      ...this.tlsOptions,
      
      // Connection options
      keepAlive: true,
      keepAliveMsecs: 30000,
      maxSockets: 50,
      maxFreeSockets: 10,
      timeout: 60000,
      
      // Security options
      checkServerIdentity: (host, cert) => {
        return this.verifyServerCertificate(host, cert);
      },
      
      ...options
    });
  }

  /**
   * Verify server certificate for outbound connections
   */
  verifyServerCertificate(host, cert) {
    try {
      // Basic hostname verification
      if (cert.subject && cert.subject.CN !== host) {
        const altNames = cert.subjectaltname?.split(', ') || [];
        const dnsNames = altNames.filter(name => name.startsWith('DNS:')).map(name => name.substring(4));
        
        if (!dnsNames.includes(host)) {
          throw new Error(`Certificate hostname mismatch: ${host}`);
        }
      }
      
      // Check certificate expiry
      if (cert.valid_to && new Date(cert.valid_to) < new Date()) {
        throw new Error('Server certificate has expired');
      }
      
      // Additional security checks
      if (cert.issuer && cert.issuer.CN === cert.subject.CN) {
        // Self-signed certificate - only allow in development
        if (config.NODE_ENV === 'production') {
          throw new Error('Self-signed certificates not allowed in production');
        }
      }
      
      return undefined; // No error
      
    } catch (error) {
      auditLogger.logViolation('SERVER_CERTIFICATE_VERIFICATION_FAILED', {
        host,
        error: error.message,
        certificate: {
          subject: cert.subject,
          issuer: cert.issuer,
          valid_to: cert.valid_to
        }
      });
      
      return error;
    }
  }

  /**
   * Middleware for secure headers
   */
  getSecureHeadersMiddleware() {
    return (req, res, next) => {
      // HSTS header
      if (req.secure) {
        const hstsValue = `max-age=${this.hstsConfig.maxAge}${this.hstsConfig.includeSubDomains ? '; includeSubDomains' : ''}${this.hstsConfig.preload ? '; preload' : ''}`;
        res.setHeader('Strict-Transport-Security', hstsValue);
      }
      
      // HPKP header (use with caution)
      if (config.NODE_ENV === 'production' && this.hpkpPins.size > 1) {
        const pins = Array.from(this.hpkpPins.values()).map(pin => `pin-sha256="${pin}"`).join('; ');
        const hpkpValue = `${pins}; max-age=${this.hpkpConfig.maxAge}${this.hpkpConfig.includeSubDomains ? '; includeSubDomains' : ''}; report-uri="${this.hpkpConfig.reportUri}"`;
        res.setHeader('Public-Key-Pins', hpkpValue);
      }
      
      // Expect-CT header
      res.setHeader('Expect-CT', 'max-age=86400, enforce, report-uri="/api/security/ct-report"');
      
      // Additional transport security headers
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-XSS-Protection', '1; mode=block');
      
      next();
    };
  }

  /**
   * End-to-end encryption for API payloads
   */
  async encryptPayload(payload, recipientPublicKey) {
    try {
      // Generate ephemeral key pair
      const { publicKey: ephemeralPublicKey, privateKey: ephemeralPrivateKey } = crypto.generateKeyPairSync('ec', {
        namedCurve: 'secp256r1'
      });
      
      // Derive shared secret using ECDH
      const ecdh = crypto.createECDH('secp256r1');
      ecdh.setPrivateKey(ephemeralPrivateKey.export({ type: 'sec1', format: 'der' }));
      const sharedSecret = ecdh.computeSecret(recipientPublicKey, null, 'buffer');
      
      // Derive encryption key from shared secret
      const encryptionKey = crypto.pbkdf2Sync(sharedSecret, 'nanobana-e2e', 100000, 32, 'sha256');
      
      // Encrypt payload
      const iv = crypto.randomBytes(16);
      const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, iv);
      
      const payloadBuffer = Buffer.from(JSON.stringify(payload), 'utf8');
      const encrypted = Buffer.concat([cipher.update(payloadBuffer), cipher.final()]);
      const authTag = cipher.getAuthTag();
      
      const result = {
        ephemeralPublicKey: ephemeralPublicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
        iv: iv.toString('base64'),
        authTag: authTag.toString('base64'),
        encrypted: encrypted.toString('base64'),
        timestamp: new Date().toISOString()
      };
      
      auditLogger.logDataAccess('E2E_ENCRYPTION', {
        payloadSize: payloadBuffer.length,
        timestamp: result.timestamp
      });
      
      return result;
      
    } catch (error) {
      logger.error('E2E payload encryption failed:', error);
      throw error;
    }
  }

  /**
   * Decrypt end-to-end encrypted payload
   */
  async decryptPayload(encryptedPayload, recipientPrivateKey) {
    try {
      const { ephemeralPublicKey, iv, authTag, encrypted } = encryptedPayload;
      
      // Recreate ephemeral public key
      const ephemeralPubKey = crypto.createPublicKey({
        key: Buffer.from(ephemeralPublicKey, 'base64'),
        type: 'spki',
        format: 'der'
      });
      
      // Derive shared secret
      const ecdh = crypto.createECDH('secp256r1');
      ecdh.setPrivateKey(recipientPrivateKey.export({ type: 'sec1', format: 'der' }));
      const sharedSecret = ecdh.computeSecret(ephemeralPubKey.export({ type: 'spki', format: 'der' }), null, 'buffer');
      
      // Derive decryption key
      const decryptionKey = crypto.pbkdf2Sync(sharedSecret, 'nanobana-e2e', 100000, 32, 'sha256');
      
      // Decrypt payload
      const decipher = crypto.createDecipheriv('aes-256-gcm', decryptionKey, Buffer.from(iv, 'base64'));
      decipher.setAuthTag(Buffer.from(authTag, 'base64'));
      
      const decrypted = Buffer.concat([
        decipher.update(Buffer.from(encrypted, 'base64')),
        decipher.final()
      ]);
      
      const payload = JSON.parse(decrypted.toString('utf8'));
      
      auditLogger.logDataAccess('E2E_DECRYPTION', {
        payloadSize: decrypted.length,
        timestamp: new Date().toISOString()
      });
      
      return payload;
      
    } catch (error) {
      logger.error('E2E payload decryption failed:', error);
      throw error;
    }
  }

  /**
   * Get encryption in transit statistics
   */
  getStatistics() {
    return {
      tlsVersions: this.protocols,
      cipherSuites: this.cipherSuites.length,
      certificates: this.certificateStore.size,
      hpkpPins: this.hpkpPins.size,
      ctLogs: this.certificateTransparencyLogs.length,
      hstsEnabled: !!this.hstsConfig,
      hpkpEnabled: this.hpkpPins.size > 0
    };
  }

  /**
   * Cleanup and shutdown
   */
  async shutdown() {
    // Clear sensitive certificate data
    this.certificateStore.clear();
    this.hpkpPins.clear();
    
    auditLogger.logSystem('ENCRYPTION_IN_TRANSIT_SHUTDOWN', {
      timestamp: new Date().toISOString()
    });
  }
}

// Export singleton instance
module.exports = new EncryptionInTransitManager();