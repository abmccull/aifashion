const helmet = require('helmet');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { auditLogger } = require('../security');

/**
 * Advanced Security Headers Middleware
 * Implements comprehensive security headers for enterprise-grade protection
 */
class SecurityHeadersManager {
  constructor() {
    this.cspNonce = this.generateNonce();
    this.initializeSecurityPolicies();
  }

  /**
   * Generate CSP nonce for inline scripts/styles
   */
  generateNonce() {
    const crypto = require('crypto');
    return crypto.randomBytes(16).toString('base64');
  }

  /**
   * Initialize security policies based on environment
   */
  initializeSecurityPolicies() {
    this.policies = {
      contentSecurityPolicy: this.getCSPConfig(),
      hsts: this.getHSTSConfig(),
      cors: this.getCORSConfig(),
      rateLimiting: this.getRateLimitConfig()
    };
  }

  /**
   * Get Content Security Policy configuration
   */
  getCSPConfig() {
    const isProduction = config.NODE_ENV === 'production';
    
    return {
      directives: {
        defaultSrc: ["'self'"],
        
        // Script sources - strict in production
        scriptSrc: isProduction 
          ? ["'self'", "'unsafe-eval'"] // Remove unsafe-eval in future iterations
          : ["'self'", "'unsafe-inline'", "'unsafe-eval'", "http://localhost:*", "ws://localhost:*"],
        
        // Style sources
        styleSrc: [
          "'self'", 
          "'unsafe-inline'", // Required for some UI libraries
          "https://fonts.googleapis.com",
          "https://cdnjs.cloudflare.com"
        ],
        
        // Font sources
        fontSrc: [
          "'self'",
          "https://fonts.gstatic.com",
          "https://cdnjs.cloudflare.com",
          "data:"
        ],
        
        // Image sources - allow data URLs for base64 images
        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          "https:",
          ...(isProduction ? [] : ["http://localhost:*"])
        ],
        
        // Media sources
        mediaSrc: [
          "'self'",
          "data:",
          "blob:"
        ],
        
        // Connect sources - API endpoints and websockets
        connectSrc: [
          "'self'",
          "https://api.supabase.co",
          "https://api.stripe.com",
          "https://api.openai.com",
          "https://generativelanguage.googleapis.com",
          ...(isProduction ? [] : [
            "http://localhost:*", 
            "ws://localhost:*",
            "wss://localhost:*"
          ])
        ],
        
        // Frame sources - prevent clickjacking
        frameSrc: [
          "'none'"
        ],
        
        // Object sources - prevent plugin execution
        objectSrc: [
          "'none'"
        ],
        
        // Base URI restrictions
        baseUri: [
          "'self'"
        ],
        
        // Form action restrictions
        formAction: [
          "'self'"
        ],
        
        // Frame ancestors - prevent embedding
        frameAncestors: [
          "'none'"
        ],
        
        // Worker sources
        workerSrc: [
          "'self'",
          "blob:"
        ],
        
        // Manifest source
        manifestSrc: [
          "'self'"
        ]
      },
      
      // Report violations to our endpoint
      reportOnly: !isProduction,
      reportUri: '/api/security/csp-report'
    };
  }

  /**
   * Get HTTP Strict Transport Security configuration
   */
  getHSTSConfig() {
    const isProduction = config.NODE_ENV === 'production';
    
    return {
      maxAge: isProduction ? 31536000 : 0, // 1 year in production, disabled in dev
      includeSubDomains: isProduction,
      preload: isProduction
    };
  }

  /**
   * Get CORS configuration
   */
  getCORSConfig() {
    const isProduction = config.NODE_ENV === 'production';
    
    // Production origins (replace with actual domains)
    const productionOrigins = [
      'https://nanobana.app',
      'https://app.nanobana.com',
      'https://www.nanobana.app'
    ];
    
    // Development origins
    const developmentOrigins = [
      'http://localhost:3000',
      'http://localhost:3001',
      'http://localhost:8080',
      'http://localhost:8081',
      'exp://localhost:19000',
      'exp://localhost:19001',
      'exp://192.168.1.100:19000', // React Native development
      'capacitor://localhost',
      'http://capacitor.localhost'
    ];
    
    return {
      origin: (origin, callback) => {
        // Allow requests with no origin (mobile apps, Postman, etc.)
        if (!origin) {
          return callback(null, true);
        }
        
        const allowedOrigins = isProduction ? productionOrigins : [...productionOrigins, ...developmentOrigins];
        
        // Check if origin is allowed
        const isAllowed = allowedOrigins.some(allowed => {
          if (allowed === origin) return true;
          
          // Support wildcard subdomains in production
          if (isProduction && allowed.startsWith('*.')) {
            const domain = allowed.substring(2);
            return origin.endsWith(domain);
          }
          
          return false;
        });
        
        if (!isAllowed) {
          auditLogger.logViolation('CORS_VIOLATION', {
            origin,
            allowed: allowedOrigins,
            timestamp: new Date().toISOString()
          });
          
          return callback(new Error('CORS policy violation'), false);
        }
        
        callback(null, true);
      },
      
      credentials: true,
      
      methods: [
        'GET',
        'POST',
        'PUT',
        'DELETE',
        'PATCH',
        'OPTIONS',
        'HEAD'
      ],
      
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'Accept',
        'Origin',
        'X-API-Key',
        'X-Client-Version',
        'X-Request-ID',
        'X-Timezone',
        'Cache-Control'
      ],
      
      exposedHeaders: [
        'X-Total-Count',
        'X-Page-Count',
        'X-Current-Page',
        'X-RateLimit-Limit',
        'X-RateLimit-Remaining',
        'X-RateLimit-Reset',
        'X-Request-ID'
      ],
      
      maxAge: 86400, // 24 hours
      
      optionsSuccessStatus: 200 // IE11 support
    };
  }

  /**
   * Get rate limiting configuration
   */
  getRateLimitConfig() {
    return {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 1000, // Requests per window per IP
      message: {
        error: 'Too many requests',
        retryAfter: '15 minutes'
      },
      standardHeaders: true,
      legacyHeaders: false,
      skipSuccessfulRequests: false,
      keyGenerator: (req) => {
        // Use authenticated user ID if available, otherwise IP
        return req.user?.id || req.ip;
      }
    };
  }

  /**
   * Create helmet middleware with comprehensive security headers
   */
  getHelmetMiddleware() {
    return helmet({
      // Content Security Policy
      contentSecurityPolicy: this.policies.contentSecurityPolicy,
      
      // HTTP Strict Transport Security
      hsts: this.policies.hsts,
      
      // X-Frame-Options
      frameguard: { action: 'deny' },
      
      // X-Content-Type-Options
      noSniff: true,
      
      // Referrer Policy
      referrerPolicy: { policy: ['strict-origin-when-cross-origin'] },
      
      // X-XSS-Protection (legacy but still useful)
      xssFilter: true,
      
      // X-DNS-Prefetch-Control
      dnsPrefetchControl: { allow: false },
      
      // X-Download-Options
      ieNoOpen: true,
      
      // X-Permitted-Cross-Domain-Policies
      permittedCrossDomainPolicies: false,
      
      // Permissions Policy (Feature Policy)
      permissionsPolicy: {
        camera: ['self'],
        microphone: ['none'],
        geolocation: ['self'],
        notifications: ['self'],
        push: ['self'],
        syncXhr: ['none'],
        payment: ['self'],
        accelerometer: ['none'],
        gyroscope: ['none'],
        magnetometer: ['none'],
        usb: ['none'],
        bluetooth: ['none']
      },
      
      // Cross-Origin-Embedder-Policy
      crossOriginEmbedderPolicy: config.NODE_ENV === 'production',
      
      // Cross-Origin-Opener-Policy  
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      
      // Cross-Origin-Resource-Policy
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    });
  }

  /**
   * Additional security headers middleware
   */
  additionalSecurityHeaders() {
    return (req, res, next) => {
      // Server header obfuscation
      res.removeHeader('X-Powered-By');
      res.setHeader('Server', 'NanoBana-Secure');
      
      // Request ID for tracing
      const requestId = require('crypto').randomUUID();
      res.setHeader('X-Request-ID', requestId);
      req.requestId = requestId;
      
      // Security information headers (non-standard but informative)
      if (config.NODE_ENV === 'production') {
        res.setHeader('X-Security-Level', 'Maximum');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'DENY');
      }
      
      // Cache control for sensitive endpoints
      if (req.path.includes('/api/auth') || req.path.includes('/api/user')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
      
      // CSRF protection headers
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-XSS-Protection', '1; mode=block');
      
      next();
    };
  }

  /**
   * CSP violation reporting endpoint
   */
  cspReportHandler() {
    return (req, res) => {
      try {
        const report = req.body;
        
        auditLogger.logViolation('CSP_VIOLATION', {
          report,
          userAgent: req.get('User-Agent'),
          ip: req.ip,
          timestamp: new Date().toISOString()
        });
        
        logger.warn('CSP Violation Reported:', {
          'blocked-uri': report['blocked-uri'],
          'document-uri': report['document-uri'],
          'violated-directive': report['violated-directive'],
          'source-file': report['source-file'],
          'line-number': report['line-number']
        });
        
        res.status(204).end();
      } catch (error) {
        logger.error('Error processing CSP report:', error);
        res.status(400).json({ error: 'Invalid CSP report' });
      }
    };
  }

  /**
   * Security testing headers (for development)
   */
  developmentSecurityHeaders() {
    if (config.NODE_ENV !== 'development') {
      return (req, res, next) => next();
    }
    
    return (req, res, next) => {
      // Add security testing headers
      res.setHeader('X-Security-Test-Mode', 'enabled');
      res.setHeader('X-CSP-Report-Only', 'true');
      
      next();
    };
  }

  /**
   * Mobile app specific headers
   */
  mobileSecurityHeaders() {
    return (req, res, next) => {
      const userAgent = req.get('User-Agent') || '';
      
      // Detect mobile apps
      if (userAgent.includes('okhttp') || // Android
          userAgent.includes('CFNetwork') || // iOS
          userAgent.includes('Expo') ||
          req.headers['x-requested-with'] === 'com.nanobana.app') {
        
        // Mobile-specific security headers
        res.setHeader('X-Mobile-App', 'true');
        res.setHeader('X-App-Transport-Security', 'enforce');
        
        // Disable caching for sensitive mobile endpoints
        if (req.path.includes('/api/auth') || req.path.includes('/api/user/profile')) {
          res.setHeader('Cache-Control', 'no-store');
        }
      }
      
      next();
    };
  }

  /**
   * Get complete security middleware stack
   */
  getMiddlewareStack() {
    return [
      this.getHelmetMiddleware(),
      this.additionalSecurityHeaders(),
      this.developmentSecurityHeaders(),
      this.mobileSecurityHeaders()
    ];
  }

  /**
   * Update CSP nonce (for dynamic content)
   */
  updateNonce() {
    this.cspNonce = this.generateNonce();
    return this.cspNonce;
  }

  /**
   * Get current security configuration
   */
  getConfiguration() {
    return {
      csp: this.policies.contentSecurityPolicy,
      hsts: this.policies.hsts,
      cors: this.policies.cors,
      environment: config.NODE_ENV,
      timestamp: new Date().toISOString()
    };
  }
}

// Export singleton instance
module.exports = new SecurityHeadersManager();