const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const hpp = require('hpp');
const rateLimit = require('express-rate-limit');
const slowDown = require('express-slow-down');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cluster = require('cluster');
const os = require('os');
require('dotenv').config();

// Import configurations and middleware
const config = require('./config/environment');
const logger = require('./utils/logger');
const { errorHandler } = require('./middleware/errorHandler');
const authMiddleware = require('./middleware/auth');
const validationMiddleware = require('./middleware/validation');
const rateLimitMiddleware = require('./middleware/rateLimit');

// Import routes
const looksRoutes = require('./routes/looks');
const baseLooksRoutes = require('./routes/baseLooks');
const tryOnRoutes = require('./routes/tryOn');
const wardrobeRoutes = require('./routes/wardrobe');
const renderRoutes = require('./routes/renders');
const receiptRoutes = require('./routes/receipts');
const healthRoutes = require('./routes/health');

// Cluster mode for production
if (config.NODE_ENV === 'production' && cluster.isMaster) {
  const numCPUs = os.cpus().length;
  logger.info(`Master ${process.pid} is running with ${numCPUs} workers`);

  // Fork workers
  for (let i = 0; i < numCPUs; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    logger.error(`Worker ${worker.process.pid} died with code ${code} and signal ${signal}`);
    logger.info('Starting a new worker');
    cluster.fork();
  });
} else {
  // Initialize Express app
  const app = express();
  const server = createServer(app);

  // Initialize Socket.IO
  const io = new Server(server, {
    cors: {
      origin: config.CORS_ORIGINS,
      methods: ['GET', 'POST'],
      credentials: true
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000
  });

  // Trust proxy for rate limiting behind load balancer
  app.set('trust proxy', config.TRUST_PROXY || 1);

  // Enhanced Security middleware
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        scriptSrc: ["'self'", "'strict-dynamic'"],
        imgSrc: ["'self'", "data:", "https:", "blob:"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        connectSrc: ["'self'", config.SUPABASE.URL],
        mediaSrc: ["'self'", "blob:"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: config.NODE_ENV === 'production' ? [] : null
      },
    },
    crossOriginEmbedderPolicy: true,
    crossOriginOpenerPolicy: { policy: "same-origin" },
    crossOriginResourcePolicy: { policy: "same-origin" },
    dnsPrefetchControl: { allow: false },
    frameguard: { action: 'deny' },
    hidePoweredBy: true,
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true
    },
    ieNoOpen: true,
    noSniff: true,
    originAgentCluster: true,
    permittedCrossDomainPolicies: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    xssFilter: true
  }));

  // Additional security headers
  app.use((req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    next();
  });

  // Strict CORS configuration
  const corsOptions = {
    origin: function(origin, callback) {
      // Native mobile clients and same-origin probes often omit Origin.
      if (!origin) {
        return callback(null, true);
      }

      if (config.CORS_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      logger.warn('CORS rejection', { origin });
      callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'X-CSRF-Token'],
    exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
    maxAge: 86400, // 24 hours
    preflightContinue: false,
    optionsSuccessStatus: 204
  };
  
  app.use(cors(corsOptions));

  // Cookie parser for secure token handling
  app.use(cookieParser(config.SECURITY.SESSION_SECRET));
  
  // Request parsing with security enhancements
  app.use(express.json({ 
    limit: '2mb', // Reduced from 10mb for security
    verify: (req, res, buf) => {
      req.rawBody = buf;
      // Verify content-type
      const contentType = req.get('content-type');
      if (contentType && !contentType.includes('application/json') && req.method !== 'GET') {
        logger.warn('Invalid content-type', { contentType, path: req.path });
      }
    }
  }));
  app.use(express.urlencoded({ extended: true, limit: '2mb', parameterLimit: 100 }));
  
  // Data sanitization against NoSQL query injection
  app.use(mongoSanitize({
    replaceWith: '_',
    onSanitize: ({ req, key }) => {
      logger.warn('Attempted NoSQL injection', {
        key,
        ip: req.ip,
        path: req.path
      });
    }
  }));
  
  // Data sanitization against XSS
  app.use(xss());
  
  // Prevent HTTP Parameter Pollution
  app.use(hpp({
    whitelist: ['sort', 'fields', 'page', 'limit']
  }));
  
  app.use(compression());

  // Logging middleware
  app.use(morgan('combined', {
    stream: { write: message => logger.info(message.trim()) },
    skip: (req, res) => req.url === '/health' && res.statusCode < 400
  }));

  // Global rate limiting
  const globalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: (req) => {
      // Higher limits for authenticated users
      if (req.user?.subscription_status === 'active') return 2000;
      if (req.user) return 1000;
      return 500; // Anonymous users
    },
    message: {
      error: 'Too many requests from this IP, please try again later.',
      code: 'RATE_LIMIT_EXCEEDED'
    },
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      logger.warn(`Rate limit exceeded for IP: ${req.ip}`, {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });
      res.status(429).json({
        error: 'Too many requests from this IP, please try again later.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfter: Math.round(req.rateLimit.resetTime / 1000)
      });
    }
  });

  // Speed limiting (slow down responses)
  const speedLimiter = slowDown({
    windowMs: 15 * 60 * 1000, // 15 minutes
    delayAfter: 100, // Allow 100 requests per windowMs without delay
    delayMs: 500 // Add 500ms delay per request after delayAfter
  });

  // Apply rate limiting to all API routes
  app.use('/v1/', globalLimiter);
  app.use('/v1/', speedLimiter);

  // Health check route (before other middleware)
  app.use('/health', healthRoutes);

  // API Routes (v1)
  const validateRequest = validationMiddleware.handleValidationResult;
  app.use('/v1/looks', validateRequest, looksRoutes);
  app.use('/v1/base-looks', authMiddleware.required, validateRequest, baseLooksRoutes);
  app.use('/v1/try-on', authMiddleware.required, validateRequest, tryOnRoutes);
  app.use('/v1/wardrobe', authMiddleware.required, validateRequest, wardrobeRoutes);
  app.use('/v1/renders', authMiddleware.required, validateRequest, renderRoutes);
  app.use('/v1/receipt', validateRequest, receiptRoutes);

  // Legacy API support (redirect to v1)
  app.use('/api/v1/*', (req, res) => {
    const newUrl = req.originalUrl.replace('/api/v1', '/v1');
    res.redirect(301, newUrl);
  });

  // WebSocket connection handling
  io.on('connection', (socket) => {
    logger.info(`WebSocket client connected: ${socket.id}`, {
      socketId: socket.id,
      ip: socket.handshake.address
    });
    
    socket.on('join_room', (data) => {
      const token = data?.token || socket.handshake.auth?.token;
      if (!token || !data?.userId) {
        socket.emit('room_join_error', { error: 'Authentication required' });
        return;
      }

      try {
        const verified = require('./security').tokenManager.verifyToken(token);
        const tokenUserId = verified.userId || verified.sub;
        if (!tokenUserId || tokenUserId !== data.userId) {
          socket.emit('room_join_error', { error: 'Unauthorized room join' });
          return;
        }
        socket.join(`user_${tokenUserId}`);
        logger.info(`User ${tokenUserId} joined room`, { socketId: socket.id });
        socket.emit('room_joined', { userId: tokenUserId });
      } catch (error) {
        logger.warn('WebSocket room join rejected', { error: error.message, socketId: socket.id });
        socket.emit('room_join_error', { error: 'Invalid token' });
      }
    });

    socket.on('ping', () => {
      socket.emit('pong');
    });
    
    socket.on('disconnect', (reason) => {
      logger.info(`WebSocket client disconnected: ${socket.id}`, {
        socketId: socket.id,
        reason
      });
    });

    socket.on('error', (error) => {
      logger.error(`WebSocket error for ${socket.id}:`, error);
    });
  });

  // Make io available to routes
  app.set('io', io);

  // API documentation route
  app.get('/v1', (req, res) => {
    res.json({
      name: 'Nano-Banana API',
      version: '1.0.0',
      description: 'AI-powered fashion try-on API',
      endpoints: {
        'POST /v1/looks': 'Create AI-generated fashion looks',
        'POST /v1/base-looks': 'Upload base look images (max 10 per user)',
        'GET /v1/base-looks': 'Get user base looks',
        'DELETE /v1/base-looks/:id': 'Remove base look',
        'POST /v1/try-on': 'Generate virtual try-on',
        'GET /v1/try-on': 'Get user try-on renders',
        'GET /v1/try-on/:id': 'Get specific try-on render',
        'POST /v1/wardrobe': 'Upload wardrobe items',
        'GET /v1/wardrobe/try-ons': 'Get saved try-on results',
        'POST /v1/renders': 'Start AI rendering process',
        'GET /v1/renders/:id': 'Get render status and results',
        'POST /v1/receipt/verify': 'Verify in-app purchase receipts'
      },
      websocket: 'Real-time updates for render progress',
      rateLimit: 'Applied per IP and user tier',
      health: '/health'
    });
  });

  // 404 handler
  app.use('*', (req, res) => {
    logger.warn(`404 - Route not found: ${req.method} ${req.originalUrl}`, {
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    
    res.status(404).json({
      error: 'Not Found',
      message: `Route ${req.method} ${req.originalUrl} not found`,
      code: 'ROUTE_NOT_FOUND'
    });
  });

  // Error handling middleware (must be last)
  app.use(errorHandler);

  // Graceful shutdown handlers
  const gracefulShutdown = (signal) => {
    logger.info(`${signal} received. Starting graceful shutdown...`);
    
    server.close(() => {
      logger.info('HTTP server closed');
      
      // Close database connections, cleanup etc.
      process.exit(0);
    });

    // Force shutdown after 30 seconds
    setTimeout(() => {
      logger.error('Forced shutdown due to timeout');
      process.exit(1);
    }, 30000);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  // Uncaught exception handler
  process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception:', error);
    process.exit(1);
  });

  // Unhandled rejection handler
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
    process.exit(1);
  });

  // Start server unless imported by tests
  const PORT = config.PORT || 3000;
  if (process.env.NODE_ENV !== 'test') {
    server.listen(PORT, () => {
      logger.info(`Nano-Banana API Server (Worker ${process.pid}) running on port ${PORT}`, {
        environment: config.NODE_ENV,
        port: PORT,
        workerId: process.pid,
        healthCheck: `http://localhost:${PORT}/health`,
        apiDocs: `http://localhost:${PORT}/v1`
      });
    });
  }

  module.exports = { app, server, io };
}

module.exports = module.exports || {};