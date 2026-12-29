const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../config/environment');
const auditLogger = require('./auditLogger');

/**
 * JWT Token Management with Rotation
 * Handles token generation, validation, refresh, and rotation
 */
class TokenManager {
  constructor() {
    this.algorithm = config.JWT.ALGORITHM || 'HS512';
    this.secret = config.JWT.SECRET;
    this.expiresIn = config.JWT.EXPIRES_IN || '15m';
    this.refreshExpiresIn = config.JWT.REFRESH_EXPIRES_IN || '7d';
    this.rotationInterval = config.JWT.ROTATION_INTERVAL || '30d';
    
    // Token blacklist (in production, use Redis)
    this.blacklist = new Set();
    
    // Refresh token storage (in production, use database)
    this.refreshTokens = new Map();
    
    // Token families for rotation tracking
    this.tokenFamilies = new Map();
    
    // Start cleanup interval
    this.startCleanupInterval();
  }

  /**
   * Generate access token
   */
  generateAccessToken(payload, options = {}) {
    const tokenId = crypto.randomUUID();
    
    const tokenPayload = {
      ...payload,
      jti: tokenId,
      type: 'access',
      iat: Math.floor(Date.now() / 1000),
      iss: 'nano-banana-api',
      aud: 'nano-banana-client'
    };

    const tokenOptions = {
      algorithm: this.algorithm,
      expiresIn: options.expiresIn || this.expiresIn,
      ...options
    };

    const token = jwt.sign(tokenPayload, this.secret, tokenOptions);

    auditLogger.logAuth('TOKEN_GENERATED', {
      userId: payload.userId || payload.sub,
      tokenId,
      type: 'access',
      expiresIn: tokenOptions.expiresIn
    });

    return {
      token,
      tokenId,
      expiresAt: this.getExpirationTime(tokenOptions.expiresIn)
    };
  }

  /**
   * Generate refresh token
   */
  generateRefreshToken(payload, options = {}) {
    const tokenId = crypto.randomUUID();
    const familyId = options.familyId || crypto.randomUUID();
    
    const tokenPayload = {
      ...payload,
      jti: tokenId,
      fid: familyId, // Family ID for rotation tracking
      type: 'refresh',
      iat: Math.floor(Date.now() / 1000),
      iss: 'nano-banana-api',
      aud: 'nano-banana-client'
    };

    const tokenOptions = {
      algorithm: this.algorithm,
      expiresIn: options.expiresIn || this.refreshExpiresIn
    };

    const token = jwt.sign(tokenPayload, this.secret, tokenOptions);
    
    // Store refresh token metadata
    this.refreshTokens.set(tokenId, {
      userId: payload.userId || payload.sub,
      familyId,
      createdAt: Date.now(),
      expiresAt: this.getExpirationTime(tokenOptions.expiresIn),
      used: false,
      replacedBy: null
    });

    // Track token family
    if (!this.tokenFamilies.has(familyId)) {
      this.tokenFamilies.set(familyId, {
        userId: payload.userId || payload.sub,
        createdAt: Date.now(),
        tokens: []
      });
    }
    this.tokenFamilies.get(familyId).tokens.push(tokenId);

    auditLogger.logAuth('REFRESH_TOKEN_GENERATED', {
      userId: payload.userId || payload.sub,
      tokenId,
      familyId,
      type: 'refresh',
      expiresIn: tokenOptions.expiresIn
    });

    return {
      token,
      tokenId,
      familyId,
      expiresAt: this.getExpirationTime(tokenOptions.expiresIn)
    };
  }

  /**
   * Verify token
   */
  verifyToken(token, options = {}) {
    try {
      // Check if token is blacklisted
      const decoded = jwt.decode(token);
      if (decoded && this.blacklist.has(decoded.jti)) {
        throw new Error('Token has been revoked');
      }

      // Verify token
      const verified = jwt.verify(token, this.secret, {
        algorithms: [this.algorithm],
        issuer: 'nano-banana-api',
        audience: 'nano-banana-client',
        ...options
      });

      // Additional checks based on token type
      if (verified.type === 'refresh') {
        const metadata = this.refreshTokens.get(verified.jti);
        if (!metadata) {
          throw new Error('Refresh token not found');
        }
        if (metadata.used) {
          // Possible token reuse attack - invalidate entire family
          this.invalidateTokenFamily(verified.fid);
          auditLogger.logViolation('SESSION_HIJACK', {
            userId: verified.userId || verified.sub,
            tokenId: verified.jti,
            familyId: verified.fid
          });
          throw new Error('Refresh token has already been used - possible security breach');
        }
      }

      return verified;

    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        auditLogger.logAuth('TOKEN_EXPIRED', {
          token: token.substring(0, 20) + '...'
        });
      } else if (error.name === 'JsonWebTokenError') {
        auditLogger.logAuth('TOKEN_INVALID', {
          error: error.message
        });
      }
      throw error;
    }
  }

  /**
   * Refresh token pair (access + refresh)
   */
  async refreshTokenPair(refreshToken) {
    try {
      // Verify refresh token
      const decoded = this.verifyToken(refreshToken, { type: 'refresh' });
      
      // Get refresh token metadata
      const metadata = this.refreshTokens.get(decoded.jti);
      if (!metadata) {
        throw new Error('Refresh token not found');
      }

      // Mark old refresh token as used
      metadata.used = true;
      metadata.usedAt = Date.now();

      // Generate new token pair
      const payload = {
        userId: decoded.userId || decoded.sub,
        email: decoded.email,
        roles: decoded.roles
      };

      const newAccessToken = this.generateAccessToken(payload);
      const newRefreshToken = this.generateRefreshToken(payload, {
        familyId: decoded.fid // Keep same family ID
      });

      // Link old and new refresh tokens
      metadata.replacedBy = newRefreshToken.tokenId;

      auditLogger.logAuth('TOKEN_REFRESHED', {
        userId: decoded.userId || decoded.sub,
        oldTokenId: decoded.jti,
        newAccessTokenId: newAccessToken.tokenId,
        newRefreshTokenId: newRefreshToken.tokenId,
        familyId: decoded.fid
      });

      return {
        accessToken: newAccessToken.token,
        refreshToken: newRefreshToken.token,
        accessTokenExpires: newAccessToken.expiresAt,
        refreshTokenExpires: newRefreshToken.expiresAt
      };

    } catch (error) {
      auditLogger.logAuth('TOKEN_REFRESH_FAILED', {
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Rotate token (force new token generation)
   */
  async rotateToken(currentToken, options = {}) {
    try {
      const decoded = this.verifyToken(currentToken);
      
      // Blacklist current token
      this.blacklist.add(decoded.jti);

      // Generate new token
      const payload = {
        userId: decoded.userId || decoded.sub,
        email: decoded.email,
        roles: decoded.roles
      };

      const newToken = this.generateAccessToken(payload, options);

      auditLogger.logAuth('TOKEN_ROTATED', {
        userId: decoded.userId || decoded.sub,
        oldTokenId: decoded.jti,
        newTokenId: newToken.tokenId
      });

      return newToken;

    } catch (error) {
      auditLogger.logAuth('TOKEN_ROTATION_FAILED', {
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Revoke token
   */
  revokeToken(token) {
    try {
      const decoded = jwt.decode(token);
      if (decoded && decoded.jti) {
        this.blacklist.add(decoded.jti);
        
        // If it's a refresh token, mark as used
        if (decoded.type === 'refresh') {
          const metadata = this.refreshTokens.get(decoded.jti);
          if (metadata) {
            metadata.used = true;
            metadata.revokedAt = Date.now();
          }
        }

        auditLogger.logAuth('TOKEN_REVOKED', {
          userId: decoded.userId || decoded.sub,
          tokenId: decoded.jti,
          type: decoded.type
        });

        return true;
      }
      return false;
    } catch (error) {
      return false;
    }
  }

  /**
   * Revoke all tokens for a user
   */
  revokeAllUserTokens(userId) {
    let revokedCount = 0;

    // Revoke refresh tokens
    for (const [tokenId, metadata] of this.refreshTokens.entries()) {
      if (metadata.userId === userId) {
        metadata.used = true;
        metadata.revokedAt = Date.now();
        this.blacklist.add(tokenId);
        revokedCount++;
      }
    }

    // Revoke token families
    for (const [familyId, family] of this.tokenFamilies.entries()) {
      if (family.userId === userId) {
        for (const tokenId of family.tokens) {
          this.blacklist.add(tokenId);
        }
        this.tokenFamilies.delete(familyId);
      }
    }

    auditLogger.logAuth('ALL_TOKENS_REVOKED', {
      userId,
      revokedCount
    });

    return revokedCount;
  }

  /**
   * Invalidate token family (for security breach scenarios)
   */
  invalidateTokenFamily(familyId) {
    const family = this.tokenFamilies.get(familyId);
    if (!family) return;

    // Blacklist all tokens in the family
    for (const tokenId of family.tokens) {
      this.blacklist.add(tokenId);
      const metadata = this.refreshTokens.get(tokenId);
      if (metadata) {
        metadata.used = true;
        metadata.compromised = true;
      }
    }

    // Delete the family
    this.tokenFamilies.delete(familyId);

    auditLogger.logViolation('TOKEN_FAMILY_INVALIDATED', {
      familyId,
      userId: family.userId,
      tokenCount: family.tokens.length
    });
  }

  /**
   * Generate secure session token
   */
  generateSessionToken() {
    return crypto.randomBytes(32).toString('base64url');
  }

  /**
   * Generate CSRF token
   */
  generateCSRFToken() {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Verify CSRF token
   */
  verifyCSRFToken(token, sessionToken) {
    const expected = crypto
      .createHmac('sha256', this.secret)
      .update(sessionToken)
      .digest('hex');
    
    return crypto.timingSafeEqual(
      Buffer.from(token),
      Buffer.from(expected)
    );
  }

  /**
   * Get expiration time from duration string
   */
  getExpirationTime(duration) {
    const units = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000
    };

    const match = duration.match(/^(\d+)([smhd])$/);
    if (!match) {
      throw new Error('Invalid duration format');
    }

    const [, value, unit] = match;
    return new Date(Date.now() + parseInt(value) * units[unit]);
  }

  /**
   * Clean up expired tokens
   */
  cleanupExpiredTokens() {
    const now = Date.now();
    
    // Clean refresh tokens
    for (const [tokenId, metadata] of this.refreshTokens.entries()) {
      if (metadata.expiresAt < now || metadata.used) {
        this.refreshTokens.delete(tokenId);
        this.blacklist.delete(tokenId); // Remove from blacklist if expired
      }
    }

    // Clean token families
    for (const [familyId, family] of this.tokenFamilies.entries()) {
      // Remove families older than rotation interval
      const rotationMs = this.getExpirationTime(this.rotationInterval).getTime() - now;
      if (family.createdAt + rotationMs < now) {
        this.tokenFamilies.delete(familyId);
      }
    }

    // Clean blacklist (keep for 24 hours after addition)
    // In production, this would be handled by Redis TTL
  }

  /**
   * Start cleanup interval
   */
  startCleanupInterval() {
    // Run cleanup every hour
    const timer = setInterval(() => {
      this.cleanupExpiredTokens();
    }, 60 * 60 * 1000);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
  }

  /**
   * Get token statistics
   */
  getStatistics() {
    return {
      activeRefreshTokens: this.refreshTokens.size,
      blacklistedTokens: this.blacklist.size,
      tokenFamilies: this.tokenFamilies.size,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Export for secure cookie options
   */
  getCookieOptions() {
    return {
      httpOnly: true,
      secure: config.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: this.getExpirationTime(this.refreshExpiresIn).getTime() - Date.now(),
      path: '/',
      domain: config.NODE_ENV === 'production' ? '.nano-banana.com' : undefined
    };
  }
}

// Export singleton instance
module.exports = new TokenManager();