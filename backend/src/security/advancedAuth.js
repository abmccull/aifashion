const crypto = require('crypto');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { auditLogger, encryption, tokenManager } = require('./index');
const { AuthenticationError, AuthorizationError } = require('../middleware/errorHandler');

/**
 * Advanced Authentication System
 * Supports MFA, biometrics, device fingerprinting, and adaptive authentication
 */
class AdvancedAuthenticationSystem {
  constructor() {
    this.supabase = createClient(
      config.SUPABASE.URL,
      config.SUPABASE.SERVICE_KEY
    );
    this.deviceTrustScores = new Map();
    this.failedAttempts = new Map();
    this.suspiciousDevices = new Set();
    this.biometricChallenges = new Map();
    this.initializeAuthProviders();
  }

  /**
   * Initialize authentication providers
   */
  initializeAuthProviders() {
    this.providers = {
      email: { enabled: true, required: true },
      phone: { enabled: true, required: false },
      totp: { enabled: true, required: false },
      sms: { enabled: true, required: false },
      email_otp: { enabled: true, required: false },
      webauthn: { enabled: true, required: false },
      biometric: { enabled: true, required: false },
      hardware_key: { enabled: true, required: false }
    };

    this.authFlows = {
      STANDARD: ['email', 'password'],
      MFA_TOTP: ['email', 'password', 'totp'],
      MFA_SMS: ['email', 'password', 'sms'],
      PASSWORDLESS: ['email', 'email_otp'],
      BIOMETRIC: ['biometric'],
      HARDWARE_KEY: ['email', 'hardware_key']
    };
  }

  /**
   * Enhanced user registration with security features
   */
  async register(userData) {
    try {
      const {
        email,
        password,
        phone,
        deviceInfo,
        biometricData,
        preferredMFA
      } = userData;

      // Validate input
      await this.validateRegistrationData(userData);

      // Check if user exists
      const existingUser = await this.getUserByEmail(email);
      if (existingUser) {
        throw new AuthenticationError('User already exists');
      }

      // Create device fingerprint
      const deviceFingerprint = this.createDeviceFingerprint(deviceInfo);

      // Hash password with salt
      const saltRounds = 14; // High security
      const passwordHash = await bcrypt.hash(password, saltRounds);

      // Generate user secrets
      const userSecrets = this.generateUserSecrets();

      // Create user record
      const { data: user, error } = await this.supabase
        .from('users')
        .insert({
          email,
          password_hash: passwordHash,
          phone,
          device_fingerprint: deviceFingerprint,
          preferred_mfa: preferredMFA || 'totp',
          security_level: 'standard',
          is_active: true,
          email_verified: false,
          phone_verified: false,
          mfa_enabled: false,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...userSecrets
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Registration failed: ${error.message}`);
      }

      // Setup MFA if requested
      let mfaSetup = null;
      if (preferredMFA && preferredMFA !== 'none') {
        mfaSetup = await this.setupMFA(user.id, preferredMFA);
      }

      // Setup biometric authentication if provided
      if (biometricData) {
        await this.setupBiometricAuth(user.id, biometricData);
      }

      // Send verification email
      await this.sendVerificationEmail(user.email, user.id);

      // Log registration
      auditLogger.logAuth('REGISTRATION_SUCCESS', {
        userId: user.id,
        email,
        deviceFingerprint,
        mfaEnabled: !!preferredMFA,
        biometricEnabled: !!biometricData
      });

      return {
        user: this.sanitizeUser(user),
        mfaSetup,
        requiresEmailVerification: true
      };

    } catch (error) {
      auditLogger.logAuth('REGISTRATION_FAILED', {
        email: userData.email,
        error: error.message,
        deviceInfo: userData.deviceInfo
      });
      throw error;
    }
  }

  /**
   * Enhanced login with adaptive authentication
   */
  async login(credentials) {
    try {
      const {
        email,
        password,
        mfaCode,
        deviceInfo,
        biometricSignature,
        rememberDevice = false
      } = credentials;

      // Validate input
      if (!email || (!password && !biometricSignature)) {
        throw new AuthenticationError('Email and password or biometric signature required');
      }

      // Get user
      const user = await this.getUserByEmail(email);
      if (!user) {
        await this.handleFailedAttempt(email, deviceInfo?.fingerprint);
        throw new AuthenticationError('Invalid credentials');
      }

      // Check if account is locked
      await this.checkAccountLocked(user.id);

      // Create device fingerprint
      const deviceFingerprint = this.createDeviceFingerprint(deviceInfo);

      // Determine authentication flow based on risk assessment
      const authFlow = await this.determineAuthFlow(user, deviceFingerprint, deviceInfo);
      
      // Execute authentication flow
      const authResult = await this.executeAuthFlow(user, credentials, authFlow, deviceFingerprint);

      if (!authResult.success) {
        await this.handleFailedAttempt(email, deviceFingerprint);
        throw new AuthenticationError(authResult.error || 'Authentication failed');
      }

      // Update device trust score
      await this.updateDeviceTrustScore(deviceFingerprint, 'successful_login');

      // Generate tokens
      const tokens = await this.generateTokens(user, deviceFingerprint, rememberDevice);

      // Update user's last login
      await this.updateLastLogin(user.id, deviceFingerprint);

      // Log successful login
      auditLogger.logAuth('LOGIN_SUCCESS', {
        userId: user.id,
        email,
        deviceFingerprint,
        authFlow,
        mfaUsed: authFlow.includes('totp') || authFlow.includes('sms'),
        biometricUsed: authFlow.includes('biometric')
      });

      return {
        user: this.sanitizeUser(user),
        tokens,
        requiresMFA: authResult.requiresMFA,
        trustedDevice: authResult.trustedDevice
      };

    } catch (error) {
      auditLogger.logAuth('LOGIN_FAILED', {
        email: credentials.email,
        error: error.message,
        deviceInfo: credentials.deviceInfo
      });
      throw error;
    }
  }

  /**
   * Setup Multi-Factor Authentication
   */
  async setupMFA(userId, type) {
    try {
      const user = await this.getUserById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      let mfaData = {};

      switch (type) {
        case 'totp':
          mfaData = await this.setupTOTP(userId);
          break;
        case 'sms':
          mfaData = await this.setupSMS(userId);
          break;
        case 'email_otp':
          mfaData = await this.setupEmailOTP(userId);
          break;
        case 'webauthn':
          mfaData = await this.setupWebAuthn(userId);
          break;
        default:
          throw new Error(`Unsupported MFA type: ${type}`);
      }

      // Update user MFA settings
      await this.supabase
        .from('users')
        .update({
          mfa_enabled: true,
          preferred_mfa: type,
          mfa_secret: encryption.encrypt(mfaData.secret || ''),
          updated_at: new Date().toISOString()
        })
        .eq('id', userId);

      auditLogger.logAuth('MFA_SETUP', {
        userId,
        type,
        timestamp: new Date().toISOString()
      });

      return mfaData;

    } catch (error) {
      logger.error('MFA setup error:', error);
      throw error;
    }
  }

  /**
   * Setup TOTP (Time-based One-Time Password)
   */
  async setupTOTP(userId) {
    const user = await this.getUserById(userId);
    
    const secret = speakeasy.generateSecret({
      name: `NanoBana (${user.email})`,
      issuer: 'NanoBana Fashion AI',
      length: 32
    });

    const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url);

    // Store encrypted secret
    await this.supabase
      .from('user_mfa_secrets')
      .upsert({
        user_id: userId,
        mfa_type: 'totp',
        secret: encryption.encrypt(secret.base32),
        backup_codes: encryption.encrypt(JSON.stringify(this.generateBackupCodes())),
        created_at: new Date().toISOString()
      });

    return {
      secret: secret.base32,
      qrCode: qrCodeUrl,
      backupCodes: this.generateBackupCodes()
    };
  }

  /**
   * Setup SMS-based MFA
   */
  async setupSMS(userId) {
    const user = await this.getUserById(userId);
    
    if (!user.phone) {
      throw new Error('Phone number required for SMS MFA');
    }

    // Verify phone number first
    const verificationCode = this.generateVerificationCode();
    await this.sendSMSVerification(user.phone, verificationCode);

    // Store verification code temporarily
    await this.supabase
      .from('verification_codes')
      .insert({
        user_id: userId,
        code: encryption.encrypt(verificationCode),
        type: 'sms_setup',
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() // 10 minutes
      });

    return {
      requiresVerification: true,
      phone: this.maskPhoneNumber(user.phone)
    };
  }

  /**
   * Setup Email OTP
   */
  async setupEmailOTP(userId) {
    const user = await this.getUserById(userId);

    return {
      enabled: true,
      email: this.maskEmail(user.email)
    };
  }

  /**
   * Setup WebAuthn (FIDO2)
   */
  async setupWebAuthn(userId) {
    const user = await this.getUserById(userId);
    
    // Generate challenge
    const challenge = crypto.randomBytes(32);
    const challengeBase64 = challenge.toString('base64url');

    // Store challenge
    await this.supabase
      .from('webauthn_challenges')
      .insert({
        user_id: userId,
        challenge: challengeBase64,
        expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString() // 5 minutes
      });

    return {
      challenge: challengeBase64,
      user: {
        id: userId,
        name: user.email,
        displayName: user.display_name || user.email
      },
      rp: {
        name: 'NanoBana Fashion AI',
        id: config.DOMAIN || 'localhost'
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' }, // ES256
        { alg: -257, type: 'public-key' } // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required'
      },
      timeout: 300000,
      attestation: 'direct'
    };
  }

  /**
   * Setup Biometric Authentication
   */
  async setupBiometricAuth(userId, biometricData) {
    try {
      const { 
        type, // 'fingerprint', 'face', 'voice'
        template, // Encrypted biometric template
        deviceId,
        publicKey 
      } = biometricData;

      // Validate biometric data
      if (!type || !template || !deviceId) {
        throw new Error('Invalid biometric data');
      }

      // Store encrypted biometric template
      const encryptedTemplate = encryption.encrypt(template);
      const encryptedPublicKey = publicKey ? encryption.encrypt(publicKey) : null;

      await this.supabase
        .from('user_biometrics')
        .insert({
          user_id: userId,
          biometric_type: type,
          template_hash: crypto.createHash('sha256').update(template).digest('hex'),
          encrypted_template: encryptedTemplate,
          device_id: deviceId,
          public_key: encryptedPublicKey,
          is_active: true,
          created_at: new Date().toISOString()
        });

      auditLogger.logAuth('BIOMETRIC_SETUP', {
        userId,
        type,
        deviceId
      });

      return {
        type,
        deviceId,
        enrolled: true
      };

    } catch (error) {
      logger.error('Biometric setup error:', error);
      throw error;
    }
  }

  /**
   * Verify biometric authentication
   */
  async verifyBiometric(userId, biometricChallenge) {
    try {
      const {
        type,
        signature,
        deviceId,
        challenge
      } = biometricChallenge;

      // Get stored biometric data
      const { data: biometric, error } = await this.supabase
        .from('user_biometrics')
        .select('*')
        .eq('user_id', userId)
        .eq('biometric_type', type)
        .eq('device_id', deviceId)
        .eq('is_active', true)
        .single();

      if (error || !biometric) {
        throw new AuthenticationError('Biometric not enrolled');
      }

      // Verify challenge was issued by us
      const storedChallenge = this.biometricChallenges.get(`${userId}_${deviceId}`);
      if (!storedChallenge || storedChallenge !== challenge) {
        throw new AuthenticationError('Invalid biometric challenge');
      }

      // Clean up challenge
      this.biometricChallenges.delete(`${userId}_${deviceId}`);

      // Verify signature (simplified - in production use proper crypto verification)
      const publicKey = encryption.decrypt(biometric.public_key);
      const isValid = this.verifyBiometricSignature(signature, challenge, publicKey);

      if (!isValid) {
        auditLogger.logAuth('BIOMETRIC_VERIFICATION_FAILED', {
          userId,
          type,
          deviceId
        });
        throw new AuthenticationError('Biometric verification failed');
      }

      auditLogger.logAuth('BIOMETRIC_VERIFICATION_SUCCESS', {
        userId,
        type,
        deviceId
      });

      return true;

    } catch (error) {
      logger.error('Biometric verification error:', error);
      throw error;
    }
  }

  /**
   * Determine authentication flow based on risk assessment
   */
  async determineAuthFlow(user, deviceFingerprint, deviceInfo) {
    const riskFactors = await this.assessLoginRisk(user, deviceFingerprint, deviceInfo);
    
    // High risk requires strongest authentication
    if (riskFactors.score > 80) {
      return this.authFlows.MFA_TOTP.concat(['email_otp']); // Multi-factor MFA
    }
    
    // Medium risk requires MFA
    if (riskFactors.score > 50 || !this.isDeviceTrusted(deviceFingerprint)) {
      return user.preferred_mfa === 'sms' ? this.authFlows.MFA_SMS : this.authFlows.MFA_TOTP;
    }
    
    // Trusted device can use biometric if available
    if (this.isDeviceTrusted(deviceFingerprint) && user.biometric_enabled) {
      return this.authFlows.BIOMETRIC;
    }
    
    return this.authFlows.STANDARD;
  }

  /**
   * Assess login risk based on various factors
   */
  async assessLoginRisk(user, deviceFingerprint, deviceInfo) {
    const riskFactors = {
      score: 0,
      factors: []
    };

    // New device
    if (!this.isDeviceTrusted(deviceFingerprint)) {
      riskFactors.score += 30;
      riskFactors.factors.push('new_device');
    }

    // Unusual location (simplified geolocation check)
    if (deviceInfo?.location && user.usual_locations) {
      const isUnusualLocation = !user.usual_locations.includes(deviceInfo.location);
      if (isUnusualLocation) {
        riskFactors.score += 25;
        riskFactors.factors.push('unusual_location');
      }
    }

    // Unusual time
    const now = new Date();
    const hour = now.getHours();
    if (hour < 6 || hour > 23) { // Outside normal hours
      riskFactors.score += 15;
      riskFactors.factors.push('unusual_time');
    }

    // Recent failed attempts
    const failedCount = this.failedAttempts.get(user.email) || 0;
    if (failedCount > 0) {
      riskFactors.score += failedCount * 10;
      riskFactors.factors.push('recent_failed_attempts');
    }

    // Suspicious device
    if (this.suspiciousDevices.has(deviceFingerprint)) {
      riskFactors.score += 50;
      riskFactors.factors.push('suspicious_device');
    }

    return riskFactors;
  }

  /**
   * Execute authentication flow
   */
  async executeAuthFlow(user, credentials, authFlow, deviceFingerprint) {
    const result = { success: false, requiresMFA: false, trustedDevice: false };

    try {
      // Step 1: Primary authentication (email/password or biometric)
      if (authFlow.includes('biometric') && credentials.biometricSignature) {
        const biometricValid = await this.verifyBiometric(user.id, credentials.biometricSignature);
        if (!biometricValid) {
          return { ...result, error: 'Biometric authentication failed' };
        }
      } else if (authFlow.includes('password')) {
        const passwordValid = await bcrypt.compare(credentials.password, user.password_hash);
        if (!passwordValid) {
          return { ...result, error: 'Invalid password' };
        }
      }

      // Step 2: Multi-factor authentication
      if (authFlow.includes('totp') || authFlow.includes('sms') || authFlow.includes('email_otp')) {
        if (!credentials.mfaCode) {
          return { 
            ...result, 
            requiresMFA: true, 
            mfaType: user.preferred_mfa,
            error: 'MFA code required' 
          };
        }

        const mfaValid = await this.verifyMFA(user.id, credentials.mfaCode, user.preferred_mfa);
        if (!mfaValid) {
          return { ...result, error: 'Invalid MFA code' };
        }
      }

      // Success
      result.success = true;
      result.trustedDevice = this.isDeviceTrusted(deviceFingerprint);

      return result;

    } catch (error) {
      return { ...result, error: error.message };
    }
  }

  /**
   * Verify MFA code
   */
  async verifyMFA(userId, code, type) {
    try {
      switch (type) {
        case 'totp':
          return await this.verifyTOTP(userId, code);
        case 'sms':
          return await this.verifySMS(userId, code);
        case 'email_otp':
          return await this.verifyEmailOTP(userId, code);
        default:
          throw new Error(`Unsupported MFA type: ${type}`);
      }
    } catch (error) {
      logger.error('MFA verification error:', error);
      return false;
    }
  }

  /**
   * Verify TOTP code
   */
  async verifyTOTP(userId, token) {
    const { data: mfaSecret, error } = await this.supabase
      .from('user_mfa_secrets')
      .select('secret')
      .eq('user_id', userId)
      .eq('mfa_type', 'totp')
      .single();

    if (error || !mfaSecret) {
      throw new Error('TOTP not configured');
    }

    const secret = encryption.decrypt(mfaSecret.secret);
    
    return speakeasy.totp.verify({
      secret,
      encoding: 'base32',
      token,
      window: 2 // Allow 2 time steps before/after current
    });
  }

  /**
   * Generate and send verification codes
   */
  generateVerificationCode(length = 6) {
    return crypto.randomInt(100000, 999999).toString();
  }

  /**
   * Generate backup codes
   */
  generateBackupCodes() {
    return Array.from({ length: 10 }, () => 
      crypto.randomBytes(4).toString('hex').toUpperCase()
    );
  }

  /**
   * Create device fingerprint
   */
  createDeviceFingerprint(deviceInfo) {
    if (!deviceInfo) return crypto.randomUUID();

    const fingerprint = {
      userAgent: deviceInfo.userAgent || '',
      screen: deviceInfo.screen || '',
      timezone: deviceInfo.timezone || '',
      language: deviceInfo.language || '',
      platform: deviceInfo.platform || '',
      plugins: deviceInfo.plugins || [],
      canvas: deviceInfo.canvas || '',
      webgl: deviceInfo.webgl || ''
    };

    return crypto.createHash('sha256')
      .update(JSON.stringify(fingerprint))
      .digest('hex');
  }

  /**
   * Check if device is trusted
   */
  isDeviceTrusted(deviceFingerprint) {
    const trustScore = this.deviceTrustScores.get(deviceFingerprint) || 0;
    return trustScore >= 50; // Threshold for trusted device
  }

  /**
   * Update device trust score
   */
  async updateDeviceTrustScore(deviceFingerprint, event) {
    const currentScore = this.deviceTrustScores.get(deviceFingerprint) || 0;
    
    const scoreAdjustments = {
      successful_login: +10,
      failed_login: -20,
      mfa_success: +5,
      suspicious_activity: -30,
      verified_email: +15,
      long_session: +5
    };

    const newScore = Math.max(0, Math.min(100, currentScore + (scoreAdjustments[event] || 0)));
    this.deviceTrustScores.set(deviceFingerprint, newScore);

    // Persist to database for long-term storage
    await this.supabase
      .from('device_trust_scores')
      .upsert({
        device_fingerprint: deviceFingerprint,
        trust_score: newScore,
        last_updated: new Date().toISOString()
      });
  }

  /**
   * Helper methods for data processing
   */
  sanitizeUser(user) {
    const { password_hash, mfa_secret, ...sanitized } = user;
    return sanitized;
  }

  maskEmail(email) {
    const [local, domain] = email.split('@');
    return `${local.charAt(0)}***@${domain}`;
  }

  maskPhoneNumber(phone) {
    return phone.replace(/(\d{3})\d{4}(\d{3})/, '$1****$2');
  }

  async getUserByEmail(email) {
    const { data: user, error } = await this.supabase
      .from('users')
      .select('*')
      .eq('email', email.toLowerCase())
      .single();

    return error ? null : user;
  }

  async getUserById(userId) {
    const { data: user, error } = await this.supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    return error ? null : user;
  }

  /**
   * Additional helper methods would be implemented here
   * Including: token generation, email verification, SMS sending, etc.
   */
}

// Export singleton instance
module.exports = new AdvancedAuthenticationSystem();