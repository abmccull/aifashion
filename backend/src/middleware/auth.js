const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { AuthenticationError, AuthorizationError } = require('./errorHandler');
const { tokenManager, auditLogger } = require('../security');

// Initialize Supabase client
const supabase = createClient(
  config.SUPABASE.URL,
  config.SUPABASE.SERVICE_KEY
);

// Extract token from request
const extractToken = (req) => {
  // Check authorization header first
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7);
  }
  
  // Check for token in secure httpOnly cookie
  if (req.cookies && req.cookies.authToken) {
    return req.cookies.authToken;
  }
  
  // DEPRECATED: Query param tokens are a security risk
  // Only allow for WebSocket upgrade requests with strict validation
  const upgradeHeader = req.headers && (req.headers.upgrade || req.headers.Upgrade);
  if (req.query && req.query.token && String(upgradeHeader || '').toLowerCase() === 'websocket') {
    logger.warn('Token in query params detected (WebSocket)', {
      ip: req.ip,
      path: req.path
    });
    // Token will be invalidated after WebSocket connection is established
    return req.query.token;
  }
  
  return null;
};

// Verify JWT token using enhanced token manager
const verifyToken = async (token) => {
  try {
    const decoded = tokenManager.verifyToken(token);
    return decoded;
  } catch (error) {
    if (error.message.includes('expired')) {
      throw new AuthenticationError('Token expired');
    }
    if (error.message.includes('invalid') || error.message.includes('malformed')) {
      throw new AuthenticationError('Invalid token');
    }
    if (error.message.includes('revoked')) {
      throw new AuthenticationError('Token has been revoked');
    }
    throw new AuthenticationError('Token verification failed');
  }
};

// Get user from Supabase
const getUserFromSupabase = async (userId) => {
  try {
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();
    
    if (error) {
      logger.error('Error fetching user from Supabase:', error);
      return null;
    }
    
    return user;
  } catch (error) {
    logger.error('Supabase user fetch error:', error);
    return null;
  }
};

// Main authentication middleware
const authenticateToken = async (req, res, next) => {
  try {
    const token = extractToken(req);
    
    if (!token) {
      throw new AuthenticationError('No token provided');
    }
    
    // Verify token
    const decoded = await verifyToken(token);
    
    // Get user details from database
    const user = await getUserFromSupabase(decoded.userId || decoded.sub);
    
    if (!user) {
      throw new AuthenticationError('User not found');
    }
    
    // Check if user is active
    if (!user.is_active) {
      throw new AuthenticationError('Account deactivated');
    }
    
    // Attach user to request
    req.user = user;
    req.token = token;
    
    // Log successful authentication
    logger.info('User authenticated', {
      userId: user.id,
      email: user.email,
      ip: req.ip
    });
    
    next();
  } catch (error) {
    logger.logSecurity('Authentication failed', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      url: req.originalUrl,
      error: error.message
    });
    
    next(error);
  }
};

// Optional authentication middleware
const optionalAuth = async (req, res, next) => {
  try {
    const token = extractToken(req);
    
    if (token) {
      const decoded = await verifyToken(token);
      const user = await getUserFromSupabase(decoded.userId || decoded.sub);
      
      if (user && user.is_active) {
        req.user = user;
        req.token = token;
      }
    }
    
    next();
  } catch (error) {
    // For optional auth, we don't throw errors
    // Just proceed without user context
    logger.warn('Optional auth failed', {
      error: error.message,
      ip: req.ip
    });
    next();
  }
};

// Role-based authorization middleware
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }
    
    const userRoles = Array.isArray(req.user.roles) ? req.user.roles : [req.user.role];
    const requiredRoles = Array.isArray(roles) ? roles : [roles];
    
    const hasRole = requiredRoles.some(role => userRoles.includes(role));
    
    if (!hasRole) {
      logger.logSecurity('Authorization failed', {
        userId: req.user.id,
        requiredRoles,
        userRoles,
        ip: req.ip,
        url: req.originalUrl
      });
      
      return next(new AuthorizationError());
    }
    
    next();
  };
};

// Subscription-based authorization
const requireSubscription = (plan = null) => {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }
    
    // Check if user has active subscription
    if (!req.user.subscription_status || req.user.subscription_status !== 'active') {
      return next(new AuthorizationError('Active subscription required'));
    }
    
    // Check specific plan if provided
    if (plan && req.user.subscription_plan !== plan) {
      return next(new AuthorizationError(`${plan} subscription required`));
    }
    
    next();
  };
};

// Rate limiting per user
const userRateLimit = (options = {}) => {
  const {
    windowMs = 15 * 60 * 1000, // 15 minutes
    max = 100, // requests per window
    keyGenerator = (req) => req.user?.id || req.ip
  } = options;
  
  const requests = new Map();
  
  return (req, res, next) => {
    const key = keyGenerator(req);
    const now = Date.now();
    
    // Clean up expired entries
    for (const [k, data] of requests.entries()) {
      if (now - data.resetTime > windowMs) {
        requests.delete(k);
      }
    }
    
    // Get or create user request data
    let userData = requests.get(key);
    if (!userData || now - userData.resetTime > windowMs) {
      userData = {
        count: 0,
        resetTime: now
      };
      requests.set(key, userData);
    }
    
    // Check if limit exceeded
    if (userData.count >= max) {
      const resetTime = new Date(userData.resetTime + windowMs);
      
      logger.logSecurity('Rate limit exceeded', {
        key,
        count: userData.count,
        max,
        resetTime,
        ip: req.ip,
        userId: req.user?.id
      });
      
      return res.status(429).json({
        error: 'Too many requests',
        code: 'RATE_LIMIT_EXCEEDED',
        resetTime: resetTime.toISOString()
      });
    }
    
    // Increment counter
    userData.count++;
    
    // Add headers
    res.set({
      'X-RateLimit-Limit': max,
      'X-RateLimit-Remaining': Math.max(0, max - userData.count),
      'X-RateLimit-Reset': new Date(userData.resetTime + windowMs).toISOString()
    });
    
    next();
  };
};

// Enhanced ownership validation with database check
const requireOwnership = (resourceIdParam = 'id', userIdField = 'user_id', tableName = null) => {
  return async (req, res, next) => {
    if (!req.user) {
      return next(new AuthenticationError());
    }
    
    const resourceId = req.params[resourceIdParam];
    const userId = req.user.id;
    
    if (tableName) {
      try {
        const { data: resource, error } = await supabase
          .from(tableName)
          .select(userIdField)
          .eq('id', resourceId)
          .single();
        
        if (error || !resource) {
          return next(new AuthorizationError('Resource not found'));
        }
        
        if (resource[userIdField] !== userId) {
          logger.logSecurity('Ownership check failed', {
            userId,
            resourceId,
            tableName,
            ip: req.ip,
            url: req.originalUrl
          });
          
          return next(new AuthorizationError('Access denied'));
        }
      } catch (error) {
        logger.error('Ownership validation failed:', error);
        return next(new AuthorizationError('Access validation failed'));
      }
    } else {
      // Store for later validation if no table specified
      req.ownershipCheck = {
        resourceId,
        userId,
        userIdField
      };
    }
    
    next();
  };
};

module.exports = {
  // Main authentication middleware
  required: authenticateToken,
  optional: optionalAuth,
  
  // Legacy exports
  authenticateToken,
  optionalAuth,
  requireRole,
  requireSubscription,
  userRateLimit,
  requireOwnership,
  extractToken,
  verifyToken,
  getUserFromSupabase
};