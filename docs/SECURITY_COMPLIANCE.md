# Security Procedures and Compliance Guide

This document outlines comprehensive security procedures, compliance requirements, and best practices for the Nano-Banana AI Fashion Try-On application.

## Table of Contents

### Security Framework
1. [Security Overview](#security-overview)
2. [Threat Model](#threat-model)
3. [Security Architecture](#security-architecture)
4. [Access Control Framework](#access-control-framework)

### Data Protection
5. [Data Classification](#data-classification)
6. [Encryption Standards](#encryption-standards)
7. [Data Handling Procedures](#data-handling-procedures)
8. [Privacy Controls](#privacy-controls)

### Application Security
9. [Authentication & Authorization](#authentication--authorization)
10. [API Security](#api-security)
11. [Input Validation](#input-validation)
12. [Session Management](#session-management)

### Infrastructure Security
13. [Infrastructure Hardening](#infrastructure-hardening)
14. [Network Security](#network-security)
15. [Monitoring & Logging](#monitoring--logging)
16. [Backup & Recovery Security](#backup--recovery-security)

### Compliance
17. [GDPR Compliance](#gdpr-compliance)
18. [CCPA Compliance](#ccpa-compliance)
19. [SOC 2 Requirements](#soc-2-requirements)
20. [Industry Standards](#industry-standards)

### Incident Response
21. [Security Incident Response](#security-incident-response)
22. [Breach Notification Procedures](#breach-notification-procedures)
23. [Recovery Procedures](#recovery-procedures)

---

## Security Overview

### Security Mission Statement

The Nano-Banana AI Fashion Try-On application is committed to protecting user privacy and data through comprehensive security measures, transparent practices, and regulatory compliance. We implement defense-in-depth strategies to ensure user data remains secure, private, and under user control.

### Security Principles

1. **Privacy by Design**: Security and privacy considerations integrated from the beginning
2. **Least Privilege**: Users and systems have only the minimum necessary access
3. **Defense in Depth**: Multiple layers of security controls
4. **Zero Trust**: Never trust, always verify approach
5. **Transparency**: Clear communication about data practices
6. **Continuous Improvement**: Regular security assessments and improvements

### Regulatory Compliance

Our application complies with:
- **GDPR** (General Data Protection Regulation)
- **CCPA** (California Consumer Privacy Act)
- **PIPEDA** (Personal Information Protection and Electronic Documents Act)
- **SOC 2 Type II** (System and Organization Controls)
- **ISO 27001** (Information Security Management)
- **NIST Cybersecurity Framework**

---

## Threat Model

### Assets and Data Classification

#### Critical Assets
- **User Personal Data**: Photos, measurements, preferences, account information
- **Authentication Data**: Passwords, tokens, session data
- **Payment Information**: Subscription data, payment methods (tokenized)
- **Proprietary Technology**: AI models, algorithms, business logic
- **Infrastructure**: Servers, databases, API endpoints

#### Data Classification Levels

**Public**: Information that can be freely shared
- Marketing materials
- Public documentation
- App store listings

**Internal**: Information for internal use only
- Business processes
- Internal documentation
- System configurations (non-sensitive)

**Confidential**: Sensitive business information
- User analytics and metrics
- Business strategies
- Financial information
- System architecture details

**Restricted**: Highly sensitive information
- User personal data and photos
- Authentication credentials
- Encryption keys
- Security procedures

### Threat Analysis

#### High-Priority Threats

1. **Data Breach**: Unauthorized access to user photos and personal information
2. **Account Takeover**: Malicious access to user accounts
3. **API Abuse**: Unauthorized use of our AI processing capabilities
4. **Privacy Violations**: Misuse or unauthorized sharing of user data
5. **Service Disruption**: DDoS attacks or system compromise affecting availability

#### Attack Vectors

**External Threats:**
- Social engineering and phishing attacks
- Brute force attacks on authentication
- SQL injection and other code injection attacks
- DDoS and availability attacks
- Man-in-the-middle attacks

**Internal Threats:**
- Malicious or compromised employee accounts
- Accidental data exposure
- Privilege escalation
- Insider data theft

**Supply Chain Threats:**
- Compromised third-party dependencies
- Vendor security incidents
- Malicious code in dependencies

---

## Security Architecture

### Defense-in-Depth Strategy

```
┌─────────────────────────────────────────────────────────────┐
│                        User Layer                           │
│  • MFA • Biometric Auth • Device Encryption • Privacy     │
├─────────────────────────────────────────────────────────────┤
│                    Application Layer                        │
│  • Input Validation • Session Management • CSRF Protection │
├─────────────────────────────────────────────────────────────┤
│                      API Gateway                            │
│  • Rate Limiting • Authentication • Authorization • WAF   │
├─────────────────────────────────────────────────────────────┤
│                    Application Services                     │
│  • Business Logic • Data Processing • Audit Logging       │
├─────────────────────────────────────────────────────────────┤
│                       Data Layer                            │
│  • Encryption at Rest • RLS • Data Masking • Backups      │
├─────────────────────────────────────────────────────────────┤
│                   Infrastructure Layer                      │
│  • VPC • Firewalls • IDS/IPS • Container Security         │
└─────────────────────────────────────────────────────────────┘
```

### Security Components

#### Authentication Service
```javascript
// Multi-factor authentication implementation
class AuthenticationService {
  async authenticateUser(credentials) {
    // Primary authentication
    const user = await this.validateCredentials(credentials);
    if (!user) throw new AuthenticationError('Invalid credentials');
    
    // Check for MFA requirement
    if (user.mfaEnabled) {
      const mfaToken = await this.generateMFAChallenge(user);
      return { requiresMFA: true, mfaToken };
    }
    
    // Generate secure session
    const session = await this.createSecureSession(user);
    await this.logSuccessfulLogin(user, credentials.source);
    
    return { session, user: this.sanitizeUser(user) };
  }
  
  async validateMFA(mfaToken, mfaCode) {
    const challenge = await this.getMFAChallenge(mfaToken);
    const isValid = await this.verifyTOTP(challenge.secret, mfaCode);
    
    if (!isValid) {
      await this.logFailedMFA(mfaToken);
      throw new AuthenticationError('Invalid MFA code');
    }
    
    return this.createSecureSession(challenge.user);
  }
}
```

#### Authorization Framework
```javascript
// Role-based access control with fine-grained permissions
const permissions = {
  'user:basic': ['read:own_data', 'write:own_data', 'create:tryon'],
  'user:premium': ['read:own_data', 'write:own_data', 'create:tryon', 'create:bulk_tryon'],
  'admin': ['read:all_data', 'write:system_config', 'manage:users'],
  'support': ['read:user_data', 'write:support_notes']
};

const checkPermission = (userRole, requiredPermission) => {
  const userPermissions = permissions[userRole] || [];
  return userPermissions.includes(requiredPermission);
};

// Middleware for API endpoint protection
const requirePermission = (permission) => {
  return async (req, res, next) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    
    if (!checkPermission(user.role, permission)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    
    next();
  };
};
```

---

## Data Classification

### User Data Categories

#### Personal Identifiable Information (PII)
- **Email addresses**: Primary account identifier
- **Names**: First and last names
- **Photos**: User-uploaded images containing personal likeness
- **Measurements**: Height, body measurements
- **Location data**: IP addresses, general location (if enabled)

#### Sensitive Personal Data
- **Biometric data**: Facial features derived from photos
- **Health information**: Body measurements, sizing preferences
- **Preference data**: Style choices, shopping behavior

#### Financial Data
- **Payment information**: Tokenized payment methods only
- **Subscription data**: Plan status, billing history
- **Purchase history**: App store transaction records

### Data Handling Matrix

| Data Type | Storage | Encryption | Retention | Access |
|-----------|---------|------------|-----------|--------|
| User Photos | Supabase Storage | AES-256 | Until account deletion | User only |
| Profile Data | PostgreSQL | TDE + Column-level | 7 years after deletion | User + Support |
| Session Data | Redis | Encrypted in transit | 24 hours | System only |
| Payment Tokens | Encrypted DB | AES-256 | Until subscription ends | System only |
| Analytics | Aggregated | Anonymized | 2 years | Product team |

---

## Encryption Standards

### Encryption at Rest

#### Database Encryption
```sql
-- Enable Transparent Data Encryption (TDE) for all tables
-- Supabase provides this automatically for all projects

-- Additional column-level encryption for sensitive data
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Function to encrypt sensitive data
CREATE OR REPLACE FUNCTION encrypt_sensitive_data(data text)
RETURNS text AS $$
BEGIN
  RETURN encode(encrypt(data::bytea, get_setting('app.encryption_key'), 'aes'), 'base64');
END;
$$ LANGUAGE plpgsql;

-- Example: Encrypt user measurements
ALTER TABLE users 
ADD COLUMN measurements_encrypted text;

UPDATE users 
SET measurements_encrypted = encrypt_sensitive_data(measurements::text)
WHERE measurements IS NOT NULL;
```

#### File Storage Encryption
```javascript
// Encrypt files before uploading to storage
const crypto = require('crypto');

class SecureFileStorage {
  constructor(encryptionKey) {
    this.encryptionKey = encryptionKey;
    this.algorithm = 'aes-256-gcm';
  }
  
  encryptFile(buffer) {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher(this.algorithm, this.encryptionKey);
    cipher.setAutoPadding(true);
    
    const encrypted = Buffer.concat([
      iv,
      cipher.update(buffer),
      cipher.final(),
      cipher.getAuthTag()
    ]);
    
    return encrypted;
  }
  
  async uploadEncryptedFile(buffer, filename) {
    const encryptedBuffer = this.encryptFile(buffer);
    
    const { data, error } = await supabase.storage
      .from('encrypted-files')
      .upload(filename, encryptedBuffer, {
        contentType: 'application/octet-stream',
        metadata: {
          encrypted: 'true',
          algorithm: this.algorithm
        }
      });
    
    if (error) throw error;
    return data;
  }
}
```

### Encryption in Transit

#### API Communication
```javascript
// Enforce HTTPS and strong TLS configuration
const express = require('express');
const helmet = require('helmet');

const app = express();

// Security headers
app.use(helmet({
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "https://api.nanobananafashion.com"]
    }
  }
}));

// Force HTTPS in production
if (process.env.NODE_ENV === 'production') {
  app.use((req, res, next) => {
    if (req.header('x-forwarded-proto') !== 'https') {
      res.redirect(`https://${req.header('host')}${req.url}`);
    } else {
      next();
    }
  });
}
```

#### Mobile App Communication
```typescript
// Configure secure API client
import axios from 'axios';
import { Platform } from 'react-native';

const apiClient = axios.create({
  baseURL: 'https://api.nanobananafashion.com/v1',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    'User-Agent': `NanoBanana-Mobile/${Platform.OS}/${Platform.Version}`
  }
});

// Certificate pinning for additional security
if (Platform.OS === 'ios') {
  apiClient.defaults.httpsAgent = new https.Agent({
    ca: [
      // Include our certificate chain
      fs.readFileSync('certificates/api-cert.pem')
    ]
  });
}

// Request interceptor for authentication
apiClient.interceptors.request.use((config) => {
  const token = getSecureToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});
```

---

## Authentication & Authorization

### Multi-Factor Authentication

#### TOTP Implementation
```javascript
const speakeasy = require('speakeasy');
const qrcode = require('qrcode');

class MFAService {
  async setupMFA(userId) {
    const secret = speakeasy.generateSecret({
      name: `Nano-Banana Fashion (${userId})`,
      issuer: 'Nano-Banana Fashion',
      length: 32
    });
    
    // Store secret securely
    await this.storeMFASecret(userId, secret.base32);
    
    // Generate QR code
    const qrCodeUrl = await qrcode.toDataURL(secret.otpauth_url);
    
    return {
      secret: secret.base32,
      qrCode: qrCodeUrl,
      manualEntryKey: secret.base32
    };
  }
  
  async verifyMFA(userId, token) {
    const secret = await this.getMFASecret(userId);
    
    const verified = speakeasy.totp.verify({
      secret: secret,
      encoding: 'base32',
      token: token,
      window: 2 // Allow 2 time steps variance
    });
    
    if (verified) {
      await this.logMFASuccess(userId);
    } else {
      await this.logMFAFailure(userId);
    }
    
    return verified;
  }
  
  async generateBackupCodes(userId) {
    const codes = [];
    for (let i = 0; i < 8; i++) {
      codes.push(crypto.randomBytes(4).toString('hex').toUpperCase());
    }
    
    await this.storeBackupCodes(userId, codes);
    return codes;
  }
}
```

#### Biometric Authentication
```typescript
// Mobile biometric authentication
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

class BiometricAuth {
  async isBiometricAvailable(): Promise<boolean> {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return hasHardware && isEnrolled;
  }
  
  async enableBiometricAuth(userId: string): Promise<boolean> {
    if (!(await this.isBiometricAvailable())) {
      throw new Error('Biometric authentication not available');
    }
    
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Enable biometric login',
      fallbackLabel: 'Use password instead'
    });
    
    if (result.success) {
      // Generate and store biometric token
      const biometricToken = await this.generateBiometricToken(userId);
      await SecureStore.setItemAsync(`biometric_${userId}`, biometricToken);
      return true;
    }
    
    return false;
  }
  
  async authenticateWithBiometric(userId: string): Promise<string | null> {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Authenticate with biometrics',
      fallbackLabel: 'Use password instead'
    });
    
    if (result.success) {
      const biometricToken = await SecureStore.getItemAsync(`biometric_${userId}`);
      return biometricToken;
    }
    
    return null;
  }
}
```

### Session Management

#### Secure Session Implementation
```javascript
const session = require('express-session');
const RedisStore = require('connect-redis')(session);
const redis = require('redis');

const redisClient = redis.createClient({
  url: process.env.REDIS_URL,
  password: process.env.REDIS_PASSWORD
});

app.use(session({
  store: new RedisStore({ client: redisClient }),
  secret: process.env.SESSION_SECRET,
  name: 'nb.sid', // Don't use default session name
  resave: false,
  saveUninitialized: false,
  rolling: true, // Reset expiration on activity
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    sameSite: 'strict'
  }
}));

// Session security middleware
const sessionSecurity = (req, res, next) => {
  // Regenerate session ID on privilege escalation
  if (req.session.justAuthenticated) {
    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.justAuthenticated = false;
      next();
    });
  } else {
    next();
  }
};
```

---

## API Security

### Rate Limiting

#### Comprehensive Rate Limiting Strategy
```javascript
const rateLimit = require('express-rate-limit');
const slowDown = require('express-slow-down');
const RedisStore = require('rate-limit-redis');

// Global rate limiting
const globalLimiter = rateLimit({
  store: new RedisStore({
    client: redisClient,
    prefix: 'rl:global:'
  }),
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: 'Too many requests from this IP',
  standardHeaders: true,
  legacyHeaders: false
});

// Authentication rate limiting (stricter)
const authLimiter = rateLimit({
  store: new RedisStore({
    client: redisClient,
    prefix: 'rl:auth:'
  }),
  windowMs: 15 * 60 * 1000,
  max: 5, // 5 login attempts per 15 minutes
  skipSuccessfulRequests: true,
  message: 'Too many authentication attempts'
});

// AI processing rate limiting (per user)
const aiLimiter = rateLimit({
  store: new RedisStore({
    client: redisClient,
    prefix: 'rl:ai:'
  }),
  windowMs: 60 * 60 * 1000, // 1 hour
  max: (req) => {
    // Dynamic limits based on user tier
    return req.user?.subscriptionStatus === 'active' ? 100 : 10;
  },
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'AI processing limit exceeded'
});

// Slow down repeated requests
const speedLimiter = slowDown({
  windowMs: 15 * 60 * 1000,
  delayAfter: 50,
  delayMs: 500,
  maxDelayMs: 20000
});

// Apply limiters
app.use(globalLimiter);
app.use(speedLimiter);
app.use('/auth', authLimiter);
app.use('/try-on', aiLimiter);
```

### Input Validation and Sanitization

#### Comprehensive Input Validation
```javascript
const Joi = require('joi');
const validator = require('validator');
const xss = require('xss');

// Schema definitions
const schemas = {
  userRegistration: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string()
      .min(8)
      .max(128)
      .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .required(),
    firstName: Joi.string().trim().min(1).max(50).required(),
    lastName: Joi.string().trim().min(1).max(50).required(),
    height: Joi.number().min(100).max(250).optional()
  }),
  
  tryOnRequest: Joi.object({
    userPhotoId: Joi.string().uuid().required(),
    wardrobeItemId: Joi.string().uuid().required(),
    style: Joi.string().valid('natural', 'dramatic', 'soft', 'bold').default('natural'),
    lighting: Joi.string().valid('auto', 'bright', 'soft', 'dramatic').default('auto')
  })
};

// Validation middleware
const validateInput = (schemaName) => {
  return (req, res, next) => {
    const schema = schemas[schemaName];
    if (!schema) {
      return res.status(500).json({ error: 'Invalid validation schema' });
    }
    
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true
    });
    
    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));
      
      return res.status(422).json({
        error: 'Validation failed',
        details: errors
      });
    }
    
    // Sanitize strings to prevent XSS
    req.body = sanitizeObject(value);
    next();
  };
};

// XSS sanitization
const sanitizeObject = (obj) => {
  if (typeof obj === 'string') {
    return xss(obj, {
      whiteList: {}, // No HTML allowed
      stripIgnoreTag: true,
      stripIgnoreTagBody: ['script']
    });
  }
  
  if (Array.isArray(obj)) {
    return obj.map(sanitizeObject);
  }
  
  if (obj && typeof obj === 'object') {
    const sanitized = {};
    for (const [key, value] of Object.entries(obj)) {
      sanitized[key] = sanitizeObject(value);
    }
    return sanitized;
  }
  
  return obj;
};
```

### API Security Headers

#### Security Headers Configuration
```javascript
const helmet = require('helmet');

app.use(helmet({
  // Content Security Policy
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https://*.supabase.co", "https://*.cloudflare.com"],
      connectSrc: ["'self'", "https://api.nanobananafashion.com", "wss://realtime.supabase.co"],
      mediaSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      upgradeInsecureRequests: []
    }
  },
  
  // HTTP Strict Transport Security
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true
  },
  
  // Prevent clickjacking
  frameguard: { action: 'deny' },
  
  // Prevent MIME type sniffing
  noSniff: true,
  
  // Disable X-Powered-By header
  hidePoweredBy: true,
  
  // Referrer policy
  referrerPolicy: { policy: "same-origin" }
}));

// Custom security headers
app.use((req, res, next) => {
  res.setHeader('X-API-Version', 'v1');
  res.setHeader('X-Rate-Limit-Policy', 'standard');
  next();
});
```

---

## Privacy Controls

### GDPR Compliance Implementation

#### Data Subject Rights Management
```javascript
class GDPRComplianceService {
  async processDataRequest(userId, requestType) {
    const user = await this.getUser(userId);
    if (!user) throw new Error('User not found');
    
    switch (requestType) {
      case 'access':
        return await this.exportUserData(userId);
      case 'rectification':
        return await this.updateUserData(userId);
      case 'erasure':
        return await this.deleteUserData(userId);
      case 'portability':
        return await this.exportPortableData(userId);
      case 'objection':
        return await this.processObjection(userId);
      default:
        throw new Error('Invalid request type');
    }
  }
  
  async exportUserData(userId) {
    // Collect all user data
    const userData = {
      profile: await this.getUserProfile(userId),
      photos: await this.getUserPhotos(userId),
      wardrobe: await this.getWardrobeItems(userId),
      renders: await this.getTryOnResults(userId),
      analytics: await this.getUserAnalytics(userId, true) // anonymized
    };
    
    // Generate export package
    const exportPackage = {
      userId,
      exportDate: new Date().toISOString(),
      dataCategories: Object.keys(userData),
      data: userData,
      legalBasis: 'Article 15 - Right of Access',
      retentionPolicy: 'Data retained until account deletion or 7 years maximum'
    };
    
    return exportPackage;
  }
  
  async deleteUserData(userId) {
    const transaction = await db.beginTransaction();
    
    try {
      // Delete in correct order to respect foreign key constraints
      await transaction.query('DELETE FROM renders WHERE user_id = ?', [userId]);
      await transaction.query('DELETE FROM wardrobe_items WHERE user_id = ?', [userId]);
      await transaction.query('DELETE FROM user_photos WHERE user_id = ?', [userId]);
      await transaction.query('DELETE FROM user_sessions WHERE user_id = ?', [userId]);
      await transaction.query('DELETE FROM users WHERE id = ?', [userId]);
      
      // Delete files from storage
      await this.deleteUserFiles(userId);
      
      // Log deletion for compliance
      await this.logDataDeletion(userId, 'GDPR erasure request');
      
      await transaction.commit();
      return { deleted: true, deletionDate: new Date().toISOString() };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
  
  async anonymizeUserData(userId) {
    // For cases where deletion isn't possible due to legal obligations
    const anonymizedId = `anon_${crypto.randomUUID()}`;
    
    await db.query(`
      UPDATE users 
      SET 
        email = ?,
        first_name = 'Anonymous',
        last_name = 'User',
        phone = NULL,
        anonymized = true,
        anonymized_at = NOW()
      WHERE id = ?
    `, [anonymizedId, userId]);
    
    return { anonymized: true, anonymizedId };
  }
}
```

#### Consent Management
```javascript
class ConsentManager {
  async recordConsent(userId, consentTypes, ipAddress, userAgent) {
    const consentRecord = {
      userId,
      consentTypes,
      timestamp: new Date().toISOString(),
      ipAddress: this.hashIP(ipAddress),
      userAgent: this.hashUserAgent(userAgent),
      version: process.env.PRIVACY_POLICY_VERSION
    };
    
    await db.query(`
      INSERT INTO consent_records (
        user_id, consent_types, granted_at, 
        ip_hash, user_agent_hash, policy_version
      ) VALUES (?, ?, ?, ?, ?, ?)
    `, [
      consentRecord.userId,
      JSON.stringify(consentRecord.consentTypes),
      consentRecord.timestamp,
      consentRecord.ipAddress,
      consentRecord.userAgent,
      consentRecord.version
    ]);
    
    return consentRecord;
  }
  
  async withdrawConsent(userId, consentTypes) {
    // Record consent withdrawal
    await this.recordConsent(userId, 
      consentTypes.map(type => ({ type, granted: false }))
    );
    
    // Apply data processing restrictions
    for (const consentType of consentTypes) {
      await this.applyDataRestrictions(userId, consentType);
    }
  }
  
  async applyDataRestrictions(userId, consentType) {
    switch (consentType) {
      case 'analytics':
        await db.query('UPDATE users SET analytics_enabled = false WHERE id = ?', [userId]);
        break;
      case 'marketing':
        await db.query('UPDATE users SET marketing_enabled = false WHERE id = ?', [userId]);
        break;
      case 'sharing':
        await db.query('UPDATE users SET data_sharing_enabled = false WHERE id = ?', [userId]);
        break;
    }
  }
}
```

---

## Monitoring & Logging

### Security Event Logging

#### Comprehensive Audit Logging
```javascript
const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');

// Security-specific logger
const securityLogger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'nano-banana-security' },
  transports: [
    new DailyRotateFile({
      filename: 'logs/security-audit-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '20m',
      maxFiles: '90d' // Retain for 90 days minimum
    }),
    new DailyRotateFile({
      filename: 'logs/security-critical-%DATE%.log',
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      zippedArchive: true,
      maxSize: '20m',
      maxFiles: '7y' // Critical events kept for 7 years
    })
  ]
});

class SecurityEventLogger {
  logAuthentication(event, userId, details = {}) {
    securityLogger.info('authentication_event', {
      event, // 'login_success', 'login_failed', 'mfa_enabled', etc.
      userId,
      timestamp: new Date().toISOString(),
      ip: details.ip,
      userAgent: details.userAgent,
      sessionId: details.sessionId,
      ...details
    });
  }
  
  logDataAccess(userId, resource, action, details = {}) {
    securityLogger.info('data_access_event', {
      event: 'data_access',
      userId,
      resource, // 'user_photos', 'wardrobe_items', etc.
      action, // 'read', 'write', 'delete'
      timestamp: new Date().toISOString(),
      ...details
    });
  }
  
  logSecurityIncident(severity, description, details = {}) {
    securityLogger.error('security_incident', {
      event: 'security_incident',
      severity, // 'low', 'medium', 'high', 'critical'
      description,
      timestamp: new Date().toISOString(),
      investigationId: crypto.randomUUID(),
      ...details
    });
  }
  
  logPrivacyEvent(userId, event, details = {}) {
    securityLogger.info('privacy_event', {
      event, // 'consent_granted', 'data_exported', 'data_deleted', etc.
      userId,
      timestamp: new Date().toISOString(),
      legalBasis: details.legalBasis,
      ...details
    });
  }
}

const securityEvents = new SecurityEventLogger();

// Middleware to log API access
const logAPIAccess = (req, res, next) => {
  const originalSend = res.send;
  
  res.send = function(data) {
    // Log API access after response
    securityEvents.logDataAccess(
      req.user?.id,
      req.path,
      req.method,
      {
        statusCode: res.statusCode,
        responseTime: Date.now() - req.startTime,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      }
    );
    
    return originalSend.call(this, data);
  };
  
  req.startTime = Date.now();
  next();
};
```

### Intrusion Detection

#### Anomaly Detection System
```javascript
class IntrusionDetectionSystem {
  constructor() {
    this.suspiciousActivity = new Map();
    this.alertThresholds = {
      failedLogins: 5,
      rapidRequests: 100,
      largeUploads: 10,
      multipleIPs: 3
    };
  }
  
  analyzeLoginAttempt(ip, userId, success) {
    const key = `login:${ip}:${userId}`;
    const attempts = this.suspiciousActivity.get(key) || { count: 0, firstAttempt: Date.now() };
    
    if (!success) {
      attempts.count++;
      this.suspiciousActivity.set(key, attempts);
      
      if (attempts.count >= this.alertThresholds.failedLogins) {
        this.triggerAlert('BRUTE_FORCE_ATTACK', {
          ip,
          userId,
          attempts: attempts.count,
          timespan: Date.now() - attempts.firstAttempt
        });
      }
    } else {
      // Reset on successful login
      this.suspiciousActivity.delete(key);
    }
  }
  
  analyzeRequestPattern(ip, endpoint) {
    const key = `requests:${ip}:${endpoint}`;
    const requests = this.suspiciousActivity.get(key) || { count: 0, window: Date.now() };
    
    // Reset counter every minute
    if (Date.now() - requests.window > 60000) {
      requests.count = 0;
      requests.window = Date.now();
    }
    
    requests.count++;
    this.suspiciousActivity.set(key, requests);
    
    if (requests.count > this.alertThresholds.rapidRequests) {
      this.triggerAlert('RAPID_REQUESTS', {
        ip,
        endpoint,
        requestCount: requests.count,
        timeWindow: '1 minute'
      });
    }
  }
  
  async triggerAlert(alertType, details) {
    // Log security incident
    securityEvents.logSecurityIncident('high', alertType, details);
    
    // Send real-time alert
    await this.sendSecurityAlert(alertType, details);
    
    // Implement automated response
    await this.automatedResponse(alertType, details);
  }
  
  async automatedResponse(alertType, details) {
    switch (alertType) {
      case 'BRUTE_FORCE_ATTACK':
        // Temporarily block IP
        await this.blockIP(details.ip, '1 hour');
        break;
        
      case 'RAPID_REQUESTS':
        // Implement rate limiting
        await this.enhancedRateLimit(details.ip, details.endpoint);
        break;
    }
  }
}
```

---

## Security Incident Response

### Incident Response Plan

#### Incident Classification
- **P1 - Critical**: Data breach, system compromise, service outage
- **P2 - High**: Unauthorized access attempt, DDoS attack, vulnerability exploit
- **P3 - Medium**: Policy violation, suspicious activity, failed backup
- **P4 - Low**: Security awareness, minor configuration issue

#### Response Team Structure
```
Incident Commander (IC)
├── Technical Lead
├── Security Engineer
├── Communications Lead
├── Legal Counsel (if needed)
└── External Consultants (if needed)
```

#### Response Procedures
```javascript
class IncidentResponse {
  async initiateResponse(incidentType, severity, details) {
    const incident = await this.createIncident({
      id: crypto.randomUUID(),
      type: incidentType,
      severity,
      status: 'active',
      reportedAt: new Date().toISOString(),
      details
    });
    
    // Immediate containment
    await this.immediateContainment(incident);
    
    // Notify response team
    await this.notifyResponseTeam(incident);
    
    // Start investigation
    await this.startInvestigation(incident);
    
    return incident;
  }
  
  async immediateContainment(incident) {
    switch (incident.type) {
      case 'DATA_BREACH':
        // Isolate affected systems
        await this.isolateAffectedSystems(incident.details.systems);
        // Revoke potentially compromised tokens
        await this.revokeTokens(incident.details.affectedUsers);
        break;
        
      case 'UNAUTHORIZED_ACCESS':
        // Block attacker IP
        await this.blockIP(incident.details.sourceIP);
        // Force password reset for affected accounts
        await this.forcePasswordReset(incident.details.affectedUsers);
        break;
        
      case 'DDOS_ATTACK':
        // Enable DDoS protection
        await this.enableDDoSProtection();
        // Scale infrastructure if needed
        await this.scaleInfrastructure();
        break;
    }
  }
  
  async notifyResponseTeam(incident) {
    const notifications = [
      this.notifyIncidentCommander(incident),
      this.notifyTechnicalTeam(incident),
      this.notifyManagement(incident)
    ];
    
    if (incident.severity === 'P1') {
      notifications.push(this.notifyLegalTeam(incident));
      notifications.push(this.notifyPublicRelations(incident));
    }
    
    await Promise.all(notifications);
  }
}
```

### Breach Notification Procedures

#### GDPR Breach Notification
```javascript
class BreachNotificationManager {
  async assessBreach(incident) {
    const assessment = {
      isPersonalDataBreach: this.involvesPersonalData(incident),
      riskLevel: this.assessRisk(incident),
      affectedDataSubjects: this.countAffectedUsers(incident),
      dataCategories: this.identifyDataCategories(incident),
      breachSource: this.identifySource(incident),
      containmentMeasures: this.listContainmentMeasures(incident)
    };
    
    // Determine notification requirements
    const notifications = {
      supervisoryAuthority: assessment.riskLevel >= 'medium',
      dataSubjects: assessment.riskLevel === 'high',
      timeframe: assessment.supervisoryAuthority ? '72 hours' : 'without undue delay'
    };
    
    return { assessment, notifications };
  }
  
  async notifyDataProtectionAuthority(incident, assessment) {
    const notification = {
      notificationId: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      organizationDetails: {
        name: 'Nano-Banana Fashion Inc.',
        contactPerson: process.env.DPO_NAME,
        contactEmail: process.env.DPO_EMAIL,
        registrationNumber: process.env.COMPANY_REGISTRATION
      },
      breachDetails: {
        natureOfBreach: assessment.breachSource,
        dataCategories: assessment.dataCategories,
        approximateDataSubjects: assessment.affectedDataSubjects,
        likelyConsequences: this.assessConsequences(assessment),
        measuresAdopted: assessment.containmentMeasures
      }
    };
    
    // Submit notification to relevant authority
    await this.submitToRegulator(notification);
    return notification;
  }
  
  async notifyAffectedUsers(incident, assessment) {
    if (assessment.riskLevel !== 'high') return;
    
    const affectedUsers = await this.getAffectedUsers(incident);
    
    for (const user of affectedUsers) {
      await this.sendBreachNotification(user, {
        incidentId: incident.id,
        breachDate: incident.reportedAt,
        dataAffected: assessment.dataCategories,
        actionsTaken: assessment.containmentMeasures,
        recommendedActions: this.getUserRecommendations(assessment),
        contactInformation: {
          email: 'privacy@nanobananafashion.com',
          phone: '+1-555-PRIVACY'
        }
      });
    }
  }
}
```

---

This comprehensive security and compliance documentation provides the framework for maintaining the highest levels of security and regulatory compliance for the Nano-Banana AI Fashion Try-On application. The procedures should be regularly reviewed and updated as regulations and threats evolve.