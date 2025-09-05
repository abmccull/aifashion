const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { URL } = require('url');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { auditLogger, encryption } = require('./index');

/**
 * Advanced API Security System
 * OAuth 2.0 with PKCE, API Gateway, Rate Limiting, and Threat Protection
 */
class AdvancedApiSecurityManager {
  constructor() {
    this.oauthClients = new Map();
    this.authorizationCodes = new Map();
    this.accessTokens = new Map();
    this.refreshTokens = new Map();
    this.pkceChallenge = new Map();
    this.apiKeys = new Map();
    this.rateLimiters = new Map();
    this.requestSignatures = new Map();
    
    this.tokenLifetimes = {
      authorizationCode: 10 * 60 * 1000, // 10 minutes
      accessToken: 60 * 60 * 1000, // 1 hour
      refreshToken: 30 * 24 * 60 * 60 * 1000, // 30 days
      idToken: 60 * 60 * 1000 // 1 hour
    };
    
    this.allowedScopes = new Set([
      'read:profile',
      'write:profile',
      'read:wardrobe',
      'write:wardrobe',
      'read:looks',
      'write:looks',
      'read:analytics',
      'admin:users',
      'admin:system'
    ]);
    
    this.initializeApiSecurity();
  }

  /**
   * Initialize advanced API security
   */
  async initializeApiSecurity() {
    try {
      // Initialize OAuth 2.0 server
      await this.initializeOAuthServer();
      
      // Setup PKCE support
      await this.setupPKCESupport();
      
      // Initialize API gateway
      await this.initializeApiGateway();
      
      // Setup request signing
      await this.setupRequestSigning();
      
      // Initialize rate limiting
      await this.initializeRateLimiting();
      
      // Setup API monitoring
      await this.setupApiMonitoring();
      
      auditLogger.logSystem('ADVANCED_API_SECURITY_INITIALIZED', {
        oauthEnabled: true,
        pkceEnabled: true,
        rateLimitingEnabled: true,
        timestamp: new Date().toISOString()
      });
      
    } catch (error) {
      logger.error('Failed to initialize advanced API security:', error);
      throw error;
    }
  }

  /**
   * Initialize OAuth 2.0 server
   */
  async initializeOAuthServer() {
    // Register default OAuth clients
    const defaultClients = [
      {
        client_id: 'nanobana-web-app',
        client_type: 'public', // For SPAs and mobile apps
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        redirect_uris: [
          'https://nanobana.app/callback',
          'https://app.nanobana.com/callback',
          'http://localhost:3000/callback' // Development only
        ],
        allowed_scopes: ['read:profile', 'write:profile', 'read:wardrobe', 'write:wardrobe', 'read:looks', 'write:looks'],
        requires_pkce: true
      },
      {
        client_id: 'nanobana-mobile-app',
        client_type: 'public',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        redirect_uris: [
          'nanobana://oauth/callback',
          'com.nanobana.app://oauth/callback'
        ],
        allowed_scopes: ['read:profile', 'write:profile', 'read:wardrobe', 'write:wardrobe', 'read:looks', 'write:looks'],
        requires_pkce: true
      },
      {
        client_id: 'nanobana-admin-panel',
        client_type: 'confidential',
        client_secret: this.generateClientSecret(),
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
        redirect_uris: [
          'https://admin.nanobana.app/callback'
        ],
        allowed_scopes: ['admin:users', 'admin:system', 'read:analytics'],
        requires_pkce: false
      },
      {
        client_id: 'nanobana-api-service',
        client_type: 'confidential',
        client_secret: this.generateClientSecret(),
        grant_types: ['client_credentials'],
        response_types: [],
        redirect_uris: [],
        allowed_scopes: ['read:analytics'],
        requires_pkce: false
      }
    ];

    defaultClients.forEach(client => {
      this.oauthClients.set(client.client_id, {
        ...client,
        created_at: new Date().toISOString(),
        status: 'active'
      });
    });
  }

  /**
   * Setup PKCE (Proof Key for Code Exchange) support
   */
  async setupPKCESupport() {
    this.pkceMethods = new Set(['S256']); // Support SHA256 only for security
    
    // PKCE code challenge generation
    this.generateCodeChallenge = (codeVerifier) => {
      return crypto.createHash('sha256')
        .update(codeVerifier)
        .digest('base64url');
    };
    
    // PKCE code verifier validation
    this.validateCodeVerifier = (codeVerifier, codeChallenge, method = 'S256') => {
      if (method !== 'S256') {
        return false;
      }
      
      const computedChallenge = this.generateCodeChallenge(codeVerifier);
      return computedChallenge === codeChallenge;
    };
  }

  /**
   * OAuth 2.0 authorization endpoint
   */
  async handleAuthorizationRequest(req, res) {
    try {
      const {
        client_id,
        redirect_uri,
        response_type,
        scope,
        state,
        code_challenge,
        code_challenge_method,
        nonce
      } = req.query;

      // Validate client
      const client = this.oauthClients.get(client_id);
      if (!client) {
        return this.sendAuthError(res, 'invalid_client', 'Invalid client ID');
      }

      // Validate redirect URI
      if (!client.redirect_uris.includes(redirect_uri)) {
        return this.sendAuthError(res, 'invalid_request', 'Invalid redirect URI');
      }

      // Validate response type
      if (!client.response_types.includes(response_type)) {
        return this.sendAuthError(res, redirect_uri, 'unsupported_response_type', 'Response type not supported', state);
      }

      // Validate PKCE for public clients
      if (client.requires_pkce) {
        if (!code_challenge || !code_challenge_method) {
          return this.sendAuthError(res, redirect_uri, 'invalid_request', 'PKCE required', state);
        }
        
        if (!this.pkceMethods.has(code_challenge_method)) {
          return this.sendAuthError(res, redirect_uri, 'invalid_request', 'Unsupported code challenge method', state);
        }
      }

      // Validate scopes
      const requestedScopes = scope ? scope.split(' ') : [];
      const validScopes = requestedScopes.filter(s => 
        this.allowedScopes.has(s) && client.allowed_scopes.includes(s)
      );

      if (requestedScopes.length > validScopes.length) {
        return this.sendAuthError(res, redirect_uri, 'invalid_scope', 'Invalid scope requested', state);
      }

      // Check if user is authenticated
      if (!req.user) {
        // Store authorization request and redirect to login
        const authReqId = crypto.randomUUID();
        req.session.authorizationRequest = {
          id: authReqId,
          client_id,
          redirect_uri,
          response_type,
          scope: validScopes.join(' '),
          state,
          code_challenge,
          code_challenge_method,
          nonce,
          timestamp: Date.now()
        };
        
        return res.redirect(`/login?auth_request=${authReqId}`);
      }

      // Generate authorization code
      const authCode = await this.generateAuthorizationCode(
        client_id,
        req.user.id,
        validScopes,
        redirect_uri,
        code_challenge,
        code_challenge_method,
        nonce
      );

      // Build authorization response
      const authUrl = new URL(redirect_uri);
      authUrl.searchParams.set('code', authCode);
      if (state) authUrl.searchParams.set('state', state);

      auditLogger.logAuth('OAUTH_AUTHORIZATION_GRANTED', {
        clientId: client_id,
        userId: req.user.id,
        scopes: validScopes,
        redirectUri: redirect_uri
      });

      res.redirect(authUrl.toString());

    } catch (error) {
      logger.error('OAuth authorization error:', error);
      return this.sendAuthError(res, null, 'server_error', 'Internal server error');
    }
  }

  /**
   * OAuth 2.0 token endpoint
   */
  async handleTokenRequest(req, res) {
    try {
      const {
        grant_type,
        client_id,
        client_secret,
        code,
        redirect_uri,
        code_verifier,
        refresh_token,
        scope
      } = req.body;

      // Validate client authentication
      const client = await this.authenticateClient(client_id, client_secret, req);
      if (!client) {
        return this.sendTokenError(res, 'invalid_client', 'Client authentication failed');
      }

      switch (grant_type) {
        case 'authorization_code':
          return await this.handleAuthorizationCodeGrant(req, res, client, {
            code, redirect_uri, code_verifier
          });
          
        case 'refresh_token':
          return await this.handleRefreshTokenGrant(req, res, client, {
            refresh_token, scope
          });
          
        case 'client_credentials':
          return await this.handleClientCredentialsGrant(req, res, client, {
            scope
          });
          
        default:
          return this.sendTokenError(res, 'unsupported_grant_type', 'Grant type not supported');
      }

    } catch (error) {
      logger.error('OAuth token error:', error);
      return this.sendTokenError(res, 'server_error', 'Internal server error');
    }
  }

  /**
   * Handle authorization code grant
   */
  async handleAuthorizationCodeGrant(req, res, client, params) {
    const { code, redirect_uri, code_verifier } = params;

    // Validate authorization code
    const authCode = this.authorizationCodes.get(code);
    if (!authCode) {
      return this.sendTokenError(res, 'invalid_grant', 'Invalid authorization code');
    }

    // Check code expiration
    if (Date.now() > authCode.expires_at) {
      this.authorizationCodes.delete(code);
      return this.sendTokenError(res, 'invalid_grant', 'Authorization code expired');
    }

    // Validate client and redirect URI
    if (authCode.client_id !== client.client_id || authCode.redirect_uri !== redirect_uri) {
      return this.sendTokenError(res, 'invalid_grant', 'Invalid client or redirect URI');
    }

    // Validate PKCE if required
    if (client.requires_pkce) {
      if (!code_verifier) {
        return this.sendTokenError(res, 'invalid_request', 'Code verifier required');
      }
      
      if (!this.validateCodeVerifier(code_verifier, authCode.code_challenge, authCode.code_challenge_method)) {
        return this.sendTokenError(res, 'invalid_grant', 'Invalid code verifier');
      }
    }

    // Generate tokens
    const tokens = await this.generateTokens(authCode.user_id, client, authCode.scopes, authCode.nonce);

    // Clean up authorization code
    this.authorizationCodes.delete(code);

    auditLogger.logAuth('OAUTH_TOKENS_ISSUED', {
      clientId: client.client_id,
      userId: authCode.user_id,
      scopes: authCode.scopes,
      grantType: 'authorization_code'
    });

    res.json(tokens);
  }

  /**
   * Handle refresh token grant
   */
  async handleRefreshTokenGrant(req, res, client, params) {
    const { refresh_token, scope } = params;

    // Validate refresh token
    const storedRefreshToken = this.refreshTokens.get(refresh_token);
    if (!storedRefreshToken) {
      return this.sendTokenError(res, 'invalid_grant', 'Invalid refresh token');
    }

    // Check token expiration
    if (Date.now() > storedRefreshToken.expires_at) {
      this.refreshTokens.delete(refresh_token);
      return this.sendTokenError(res, 'invalid_grant', 'Refresh token expired');
    }

    // Validate client
    if (storedRefreshToken.client_id !== client.client_id) {
      return this.sendTokenError(res, 'invalid_grant', 'Invalid client');
    }

    // Handle scope parameter
    let tokenScopes = storedRefreshToken.scopes;
    if (scope) {
      const requestedScopes = scope.split(' ');
      const validScopes = requestedScopes.filter(s => storedRefreshToken.scopes.includes(s));
      if (validScopes.length !== requestedScopes.length) {
        return this.sendTokenError(res, 'invalid_scope', 'Invalid scope');
      }
      tokenScopes = validScopes;
    }

    // Generate new tokens
    const tokens = await this.generateTokens(storedRefreshToken.user_id, client, tokenScopes);

    // Rotate refresh token
    this.refreshTokens.delete(refresh_token);

    auditLogger.logAuth('OAUTH_TOKENS_REFRESHED', {
      clientId: client.client_id,
      userId: storedRefreshToken.user_id,
      scopes: tokenScopes
    });

    res.json(tokens);
  }

  /**
   * Handle client credentials grant
   */
  async handleClientCredentialsGrant(req, res, client, params) {
    const { scope } = params;

    // Validate client type
    if (client.client_type !== 'confidential') {
      return this.sendTokenError(res, 'invalid_client', 'Client credentials grant requires confidential client');
    }

    // Validate scopes
    let tokenScopes = client.allowed_scopes;
    if (scope) {
      const requestedScopes = scope.split(' ');
      const validScopes = requestedScopes.filter(s => client.allowed_scopes.includes(s));
      if (validScopes.length !== requestedScopes.length) {
        return this.sendTokenError(res, 'invalid_scope', 'Invalid scope');
      }
      tokenScopes = validScopes;
    }

    // Generate access token (no refresh token for client credentials)
    const accessToken = await this.generateAccessToken(null, client, tokenScopes);

    auditLogger.logAuth('OAUTH_CLIENT_CREDENTIALS_GRANTED', {
      clientId: client.client_id,
      scopes: tokenScopes
    });

    res.json({
      access_token: accessToken.token,
      token_type: 'Bearer',
      expires_in: Math.floor(this.tokenLifetimes.accessToken / 1000),
      scope: tokenScopes.join(' ')
    });
  }

  /**
   * Generate authorization code
   */
  async generateAuthorizationCode(clientId, userId, scopes, redirectUri, codeChallenge, codeChallengeMethod, nonce) {
    const code = crypto.randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + this.tokenLifetimes.authorizationCode;

    this.authorizationCodes.set(code, {
      client_id: clientId,
      user_id: userId,
      scopes,
      redirect_uri: redirectUri,
      code_challenge: codeChallenge,
      code_challenge_method: codeChallengeMethod,
      nonce,
      expires_at: expiresAt,
      created_at: Date.now()
    });

    // Clean up expired codes
    setTimeout(() => {
      this.authorizationCodes.delete(code);
    }, this.tokenLifetimes.authorizationCode);

    return code;
  }

  /**
   * Generate OAuth tokens
   */
  async generateTokens(userId, client, scopes, nonce = null) {
    const accessToken = await this.generateAccessToken(userId, client, scopes);
    const refreshToken = await this.generateRefreshToken(userId, client, scopes);
    const idToken = nonce ? await this.generateIdToken(userId, client, nonce) : null;

    const response = {
      access_token: accessToken.token,
      token_type: 'Bearer',
      expires_in: Math.floor(this.tokenLifetimes.accessToken / 1000),
      refresh_token: refreshToken.token,
      scope: scopes.join(' ')
    };

    if (idToken) {
      response.id_token = idToken;
    }

    return response;
  }

  /**
   * Generate access token
   */
  async generateAccessToken(userId, client, scopes) {
    const tokenId = crypto.randomUUID();
    const expiresAt = Date.now() + this.tokenLifetimes.accessToken;

    const payload = {
      jti: tokenId,
      iss: config.OAUTH?.ISSUER || 'https://api.nanobana.app',
      aud: client.client_id,
      sub: userId,
      scope: scopes.join(' '),
      client_id: client.client_id,
      exp: Math.floor(expiresAt / 1000),
      iat: Math.floor(Date.now() / 1000)
    };

    const token = jwt.sign(payload, config.OAUTH?.JWT_SECRET || config.JWT?.SECRET, {
      algorithm: 'HS256'
    });

    // Store token metadata
    this.accessTokens.set(token, {
      id: tokenId,
      user_id: userId,
      client_id: client.client_id,
      scopes,
      expires_at: expiresAt,
      created_at: Date.now(),
      status: 'active'
    });

    // Schedule token cleanup
    setTimeout(() => {
      this.accessTokens.delete(token);
    }, this.tokenLifetimes.accessToken);

    return { token, id: tokenId, expires_at: expiresAt };
  }

  /**
   * Generate refresh token
   */
  async generateRefreshToken(userId, client, scopes) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + this.tokenLifetimes.refreshToken;

    this.refreshTokens.set(token, {
      user_id: userId,
      client_id: client.client_id,
      scopes,
      expires_at: expiresAt,
      created_at: Date.now(),
      status: 'active'
    });

    return { token, expires_at: expiresAt };
  }

  /**
   * Generate ID token (OpenID Connect)
   */
  async generateIdToken(userId, client, nonce) {
    // This would fetch user information for the ID token
    const userInfo = {
      sub: userId,
      email: 'user@example.com', // Would be fetched from database
      name: 'User Name',
      picture: 'https://example.com/avatar.jpg'
    };

    const payload = {
      iss: config.OAUTH?.ISSUER || 'https://api.nanobana.app',
      aud: client.client_id,
      sub: userId,
      exp: Math.floor((Date.now() + this.tokenLifetimes.idToken) / 1000),
      iat: Math.floor(Date.now() / 1000),
      nonce,
      ...userInfo
    };

    return jwt.sign(payload, config.OAUTH?.JWT_SECRET || config.JWT?.SECRET, {
      algorithm: 'HS256'
    });
  }

  /**
   * OAuth token validation middleware
   */
  validateOAuthToken() {
    return async (req, res, next) => {
      try {
        const token = this.extractBearerToken(req);
        if (!token) {
          return res.status(401).json({
            error: 'invalid_token',
            error_description: 'No access token provided'
          });
        }

        // Verify JWT token
        const decoded = jwt.verify(token, config.OAUTH?.JWT_SECRET || config.JWT?.SECRET);
        
        // Check token in storage
        const tokenData = this.accessTokens.get(token);
        if (!tokenData || tokenData.status !== 'active') {
          return res.status(401).json({
            error: 'invalid_token',
            error_description: 'Token not found or inactive'
          });
        }

        // Check expiration
        if (Date.now() > tokenData.expires_at) {
          this.accessTokens.delete(token);
          return res.status(401).json({
            error: 'invalid_token',
            error_description: 'Token expired'
          });
        }

        // Attach token info to request
        req.oauth = {
          token: decoded,
          scopes: tokenData.scopes,
          client_id: tokenData.client_id,
          user_id: tokenData.user_id
        };

        next();

      } catch (error) {
        if (error.name === 'TokenExpiredError') {
          return res.status(401).json({
            error: 'invalid_token',
            error_description: 'Token expired'
          });
        } else if (error.name === 'JsonWebTokenError') {
          return res.status(401).json({
            error: 'invalid_token',
            error_description: 'Invalid token format'
          });
        }

        logger.error('OAuth token validation error:', error);
        return res.status(500).json({
          error: 'server_error',
          error_description: 'Token validation failed'
        });
      }
    };
  }

  /**
   * OAuth scope validation middleware
   */
  requireScope(...requiredScopes) {
    return (req, res, next) => {
      if (!req.oauth) {
        return res.status(401).json({
          error: 'invalid_token',
          error_description: 'No valid token found'
        });
      }

      const hasRequiredScope = requiredScopes.some(scope => 
        req.oauth.scopes.includes(scope)
      );

      if (!hasRequiredScope) {
        auditLogger.logAuthz('ACCESS_DENIED', {
          clientId: req.oauth.client_id,
          userId: req.oauth.user_id,
          requiredScopes,
          availableScopes: req.oauth.scopes,
          resource: req.path
        });

        return res.status(403).json({
          error: 'insufficient_scope',
          error_description: 'Token does not have required scope'
        });
      }

      next();
    };
  }

  /**
   * API key authentication
   */
  generateApiKey(clientId, scopes = [], options = {}) {
    const keyId = crypto.randomUUID();
    const keySecret = crypto.randomBytes(32).toString('base64url');
    const apiKey = `${keyId}.${keySecret}`;

    const keyData = {
      id: keyId,
      client_id: clientId,
      scopes,
      created_at: Date.now(),
      expires_at: options.expiresAt || (Date.now() + 365 * 24 * 60 * 60 * 1000), // 1 year
      status: 'active',
      name: options.name || 'Generated API Key',
      last_used: null,
      usage_count: 0,
      rate_limit: options.rateLimit || 1000 // requests per hour
    };

    // Hash the secret part for storage
    keyData.secret_hash = crypto.createHash('sha256').update(keySecret).digest('hex');
    this.apiKeys.set(keyId, keyData);

    auditLogger.logSystem('API_KEY_GENERATED', {
      keyId,
      clientId,
      scopes,
      name: keyData.name
    });

    return {
      api_key: apiKey,
      key_id: keyId,
      expires_at: keyData.expires_at
    };
  }

  /**
   * API key validation middleware
   */
  validateApiKey() {
    return async (req, res, next) => {
      try {
        const apiKey = req.headers['x-api-key'];
        if (!apiKey) {
          return res.status(401).json({
            error: 'api_key_required',
            message: 'API key required'
          });
        }

        const [keyId, keySecret] = apiKey.split('.');
        if (!keyId || !keySecret) {
          return res.status(401).json({
            error: 'invalid_api_key',
            message: 'Invalid API key format'
          });
        }

        const keyData = this.apiKeys.get(keyId);
        if (!keyData || keyData.status !== 'active') {
          return res.status(401).json({
            error: 'invalid_api_key',
            message: 'API key not found or inactive'
          });
        }

        // Verify secret
        const secretHash = crypto.createHash('sha256').update(keySecret).digest('hex');
        if (secretHash !== keyData.secret_hash) {
          return res.status(401).json({
            error: 'invalid_api_key',
            message: 'Invalid API key'
          });
        }

        // Check expiration
        if (Date.now() > keyData.expires_at) {
          return res.status(401).json({
            error: 'api_key_expired',
            message: 'API key expired'
          });
        }

        // Update usage statistics
        keyData.last_used = Date.now();
        keyData.usage_count++;

        // Check rate limit
        const rateLimitKey = `api_key:${keyId}`;
        const rateLimitResult = await this.checkRateLimit(rateLimitKey, keyData.rate_limit, 60 * 60 * 1000); // per hour
        
        if (!rateLimitResult.allowed) {
          return res.status(429).json({
            error: 'rate_limit_exceeded',
            message: 'API key rate limit exceeded',
            retry_after: rateLimitResult.resetTime
          });
        }

        // Attach API key info to request
        req.apiKey = {
          id: keyId,
          client_id: keyData.client_id,
          scopes: keyData.scopes,
          name: keyData.name
        };

        next();

      } catch (error) {
        logger.error('API key validation error:', error);
        return res.status(500).json({
          error: 'server_error',
          message: 'API key validation failed'
        });
      }
    };
  }

  /**
   * Request signing for high-security APIs
   */
  setupRequestSigning() {
    this.signingAlgorithms = new Set(['hmac-sha256', 'rsa-sha256']);
    
    return {
      // Generate signing key pair
      generateSigningKeys: () => {
        const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
          modulusLength: 2048,
          publicKeyEncoding: { type: 'spki', format: 'pem' },
          privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
        });
        
        return { publicKey, privateKey };
      },
      
      // Sign request
      signRequest: (method, path, body, timestamp, privateKey, algorithm = 'rsa-sha256') => {
        const message = `${method.toUpperCase()}\n${path}\n${body || ''}\n${timestamp}`;
        
        if (algorithm === 'rsa-sha256') {
          return crypto.sign('sha256', Buffer.from(message), privateKey).toString('base64');
        } else if (algorithm === 'hmac-sha256') {
          return crypto.createHmac('sha256', privateKey).update(message).digest('base64');
        }
        
        throw new Error(`Unsupported signing algorithm: ${algorithm}`);
      },
      
      // Verify request signature
      verifySignature: (method, path, body, timestamp, signature, publicKey, algorithm = 'rsa-sha256') => {
        const message = `${method.toUpperCase()}\n${path}\n${body || ''}\n${timestamp}`;
        
        try {
          if (algorithm === 'rsa-sha256') {
            return crypto.verify('sha256', Buffer.from(message), publicKey, Buffer.from(signature, 'base64'));
          } else if (algorithm === 'hmac-sha256') {
            const computedSignature = crypto.createHmac('sha256', publicKey).update(message).digest('base64');
            return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(computedSignature));
          }
          
          return false;
        } catch (error) {
          return false;
        }
      }
    };
  }

  /**
   * Request signature validation middleware
   */
  validateRequestSignature() {
    const signing = this.setupRequestSigning();
    
    return async (req, res, next) => {
      try {
        const signature = req.headers['x-signature'];
        const timestamp = req.headers['x-timestamp'];
        const algorithm = req.headers['x-signature-algorithm'] || 'rsa-sha256';
        
        if (!signature || !timestamp) {
          return res.status(401).json({
            error: 'signature_required',
            message: 'Request signature required'
          });
        }

        // Check timestamp (prevent replay attacks)
        const requestTime = parseInt(timestamp);
        const now = Date.now();
        const maxAge = 5 * 60 * 1000; // 5 minutes
        
        if (isNaN(requestTime) || Math.abs(now - requestTime) > maxAge) {
          return res.status(401).json({
            error: 'invalid_timestamp',
            message: 'Request timestamp invalid or too old'
          });
        }

        // Get client's public key (would be stored for each client)
        const clientId = req.oauth?.client_id || req.apiKey?.client_id;
        if (!clientId) {
          return res.status(401).json({
            error: 'client_required',
            message: 'Client identification required'
          });
        }

        const publicKey = this.getClientPublicKey(clientId);
        if (!publicKey) {
          return res.status(401).json({
            error: 'public_key_not_found',
            message: 'Client public key not configured'
          });
        }

        // Verify signature
        const body = req.body ? JSON.stringify(req.body) : '';
        const isValid = signing.verifySignature(
          req.method,
          req.path,
          body,
          timestamp,
          signature,
          publicKey,
          algorithm
        );

        if (!isValid) {
          auditLogger.logViolation('INVALID_REQUEST_SIGNATURE', {
            clientId,
            method: req.method,
            path: req.path,
            timestamp,
            ip: req.ip
          });
          
          return res.status(401).json({
            error: 'invalid_signature',
            message: 'Request signature validation failed'
          });
        }

        // Check for replay attacks
        const signatureKey = `sig:${crypto.createHash('sha256').update(signature).digest('hex')}`;
        if (this.requestSignatures.has(signatureKey)) {
          return res.status(401).json({
            error: 'replay_attack',
            message: 'Request signature already used'
          });
        }

        // Store signature to prevent replay (with TTL)
        this.requestSignatures.set(signatureKey, Date.now());
        setTimeout(() => {
          this.requestSignatures.delete(signatureKey);
        }, maxAge);

        next();

      } catch (error) {
        logger.error('Request signature validation error:', error);
        return res.status(500).json({
          error: 'server_error',
          message: 'Signature validation failed'
        });
      }
    };
  }

  /**
   * Initialize advanced rate limiting
   */
  async initializeRateLimiting() {
    this.rateLimitPolicies = new Map([
      ['default', { requests: 1000, window: 60 * 60 * 1000 }], // 1000/hour
      ['authenticated', { requests: 5000, window: 60 * 60 * 1000 }], // 5000/hour
      ['premium', { requests: 10000, window: 60 * 60 * 1000 }], // 10000/hour
      ['api_key', { requests: 50000, window: 60 * 60 * 1000 }], // 50000/hour
      ['admin', { requests: 100000, window: 60 * 60 * 1000 }] // 100000/hour
    ]);
  }

  /**
   * Smart rate limiting middleware
   */
  smartRateLimit() {
    return async (req, res, next) => {
      try {
        // Determine rate limit policy
        let policy = 'default';
        let identifier = req.ip;

        if (req.apiKey) {
          policy = 'api_key';
          identifier = req.apiKey.id;
        } else if (req.oauth) {
          if (req.oauth.scopes.includes('admin:system')) {
            policy = 'admin';
          } else {
            policy = 'authenticated';
          }
          identifier = req.oauth.user_id;
        }

        const limits = this.rateLimitPolicies.get(policy);
        const rateLimitResult = await this.checkRateLimit(
          `${policy}:${identifier}`,
          limits.requests,
          limits.window
        );

        // Add rate limit headers
        res.set({
          'X-RateLimit-Limit': limits.requests,
          'X-RateLimit-Remaining': rateLimitResult.remaining,
          'X-RateLimit-Reset': rateLimitResult.resetTime,
          'X-RateLimit-Policy': policy
        });

        if (!rateLimitResult.allowed) {
          auditLogger.logViolation('RATE_LIMIT_EXCEEDED', {
            policy,
            identifier,
            ip: req.ip,
            userAgent: req.get('User-Agent')
          });

          return res.status(429).json({
            error: 'rate_limit_exceeded',
            message: `Rate limit exceeded for ${policy} policy`,
            retry_after: rateLimitResult.retryAfter
          });
        }

        next();

      } catch (error) {
        logger.error('Rate limiting error:', error);
        next(); // Continue on rate limiting errors
      }
    };
  }

  /**
   * Helper methods
   */
  extractBearerToken(req) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7);
    }
    return null;
  }

  generateClientSecret() {
    return crypto.randomBytes(32).toString('base64url');
  }

  async authenticateClient(clientId, clientSecret, req) {
    const client = this.oauthClients.get(clientId);
    if (!client) return null;

    if (client.client_type === 'public') {
      return client;
    }

    // For confidential clients, verify secret
    if (client.client_secret === clientSecret) {
      return client;
    }

    // Check for HTTP Basic authentication
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Basic ')) {
      const credentials = Buffer.from(authHeader.substring(6), 'base64').toString();
      const [id, secret] = credentials.split(':');
      if (id === clientId && secret === client.client_secret) {
        return client;
      }
    }

    return null;
  }

  sendAuthError(res, redirectUri, error, errorDescription, state = null) {
    if (redirectUri) {
      const errorUrl = new URL(redirectUri);
      errorUrl.searchParams.set('error', error);
      errorUrl.searchParams.set('error_description', errorDescription);
      if (state) errorUrl.searchParams.set('state', state);
      
      return res.redirect(errorUrl.toString());
    } else {
      return res.status(400).json({
        error,
        error_description: errorDescription
      });
    }
  }

  sendTokenError(res, error, errorDescription) {
    const statusCode = error === 'invalid_client' ? 401 : 400;
    return res.status(statusCode).json({
      error,
      error_description: errorDescription
    });
  }

  async checkRateLimit(key, limit, windowMs) {
    // Simplified rate limiting - in production, use Redis
    if (!this.rateLimiters.has(key)) {
      this.rateLimiters.set(key, {
        count: 0,
        resetTime: Date.now() + windowMs
      });
    }

    const limiter = this.rateLimiters.get(key);
    
    // Reset if window expired
    if (Date.now() > limiter.resetTime) {
      limiter.count = 0;
      limiter.resetTime = Date.now() + windowMs;
    }

    limiter.count++;
    
    return {
      allowed: limiter.count <= limit,
      remaining: Math.max(0, limit - limiter.count),
      resetTime: limiter.resetTime,
      retryAfter: Math.ceil((limiter.resetTime - Date.now()) / 1000)
    };
  }

  getClientPublicKey(clientId) {
    // In production, this would fetch from database
    return null; // Placeholder
  }

  async setupApiMonitoring() {
    // Setup monitoring for API usage, token usage, etc.
    setInterval(() => {
      this.cleanupExpiredTokens();
    }, 60 * 60 * 1000); // Cleanup every hour
  }

  cleanupExpiredTokens() {
    const now = Date.now();
    
    // Cleanup access tokens
    for (const [token, data] of this.accessTokens.entries()) {
      if (now > data.expires_at) {
        this.accessTokens.delete(token);
      }
    }
    
    // Cleanup refresh tokens
    for (const [token, data] of this.refreshTokens.entries()) {
      if (now > data.expires_at) {
        this.refreshTokens.delete(token);
      }
    }
    
    // Cleanup authorization codes
    for (const [code, data] of this.authorizationCodes.entries()) {
      if (now > data.expires_at) {
        this.authorizationCodes.delete(code);
      }
    }
  }
}

// Export singleton instance
module.exports = new AdvancedApiSecurityManager();