const { NodeSDK } = require('@opentelemetry/sdk-node');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
const { JaegerExporter } = require('@opentelemetry/exporter-jaeger');
const { trace, context, propagation } = require('@opentelemetry/api');
const logger = require('../utils/logger');
const config = require('../config/environment');

/**
 * Enterprise-grade Distributed Tracing Service
 * OpenTelemetry implementation with Jaeger backend for microservices monitoring
 */
class TracingService {
  constructor() {
    this.sdk = null;
    this.tracer = null;
    this.initialized = false;
    this.serviceName = 'nano-banana-api';
    this.serviceVersion = '1.0.0';
  }

  /**
   * Initialize OpenTelemetry SDK with comprehensive instrumentation
   */
  async initialize() {
    try {
      // Configure Jaeger exporter
      const jaegerExporter = new JaegerExporter({
        endpoint: process.env.JAEGER_ENDPOINT || 'http://localhost:14268/api/traces',
        tags: {
          'service.name': this.serviceName,
          'service.version': this.serviceVersion,
          'deployment.environment': config.NODE_ENV
        }
      });

      // Initialize SDK with auto-instrumentations
      this.sdk = new NodeSDK({
        serviceName: this.serviceName,
        serviceVersion: this.serviceVersion,
        traceExporter: jaegerExporter,
        instrumentations: [
          getNodeAutoInstrumentations({
            // Enable/disable specific instrumentations
            '@opentelemetry/instrumentation-dns': { enabled: false },
            '@opentelemetry/instrumentation-fs': { enabled: false },
            '@opentelemetry/instrumentation-http': {
              enabled: true,
              requestHook: (span, request) => {
                // Add custom attributes to HTTP spans
                span.setAttributes({
                  'http.request.id': request.headers['x-request-id'] || 'unknown',
                  'http.user.agent': request.headers['user-agent'] || 'unknown',
                  'http.user.id': request.headers['x-user-id'] || 'anonymous'
                });
              }
            },
            '@opentelemetry/instrumentation-express': {
              enabled: true,
              requestHook: (span, info) => {
                span.setAttributes({
                  'express.route': info.route || 'unknown',
                  'express.method': info.req?.method || 'unknown'
                });
              }
            },
            '@opentelemetry/instrumentation-redis': { enabled: true },
            '@opentelemetry/instrumentation-ioredis': { enabled: true }
          })
        ],
        resource: {
          attributes: {
            'service.name': this.serviceName,
            'service.version': this.serviceVersion,
            'deployment.environment': config.NODE_ENV,
            'service.instance.id': process.env.HOSTNAME || 'local',
            'service.namespace': 'nano-banana'
          }
        }
      });

      // Start the SDK
      await this.sdk.start();

      // Get tracer instance
      this.tracer = trace.getTracer(this.serviceName, this.serviceVersion);

      this.initialized = true;
      logger.info('Distributed tracing initialized successfully', {
        service: this.serviceName,
        version: this.serviceVersion,
        environment: config.NODE_ENV
      });

    } catch (error) {
      logger.error('Failed to initialize distributed tracing:', error);
      throw error;
    }
  }

  /**
   * Create a new span for manual instrumentation
   */
  createSpan(name, options = {}) {
    if (!this.initialized || !this.tracer) {
      logger.warn('Tracing not initialized, creating no-op span');
      return trace.getActiveSpan() || trace.wrapSpanContext(trace.INVALID_SPAN_CONTEXT);
    }

    return this.tracer.startSpan(name, {
      kind: options.kind || trace.SpanKind.INTERNAL,
      attributes: {
        'operation.name': name,
        'service.name': this.serviceName,
        ...options.attributes
      }
    });
  }

  /**
   * Trace async operations with automatic span management
   */
  async traceAsync(name, fn, options = {}) {
    if (!this.initialized) {
      return await fn();
    }

    const span = this.createSpan(name, options);
    
    try {
      // Run function in span context
      const result = await context.with(trace.setSpan(context.active(), span), async () => {
        return await fn(span);
      });

      span.setStatus({ code: trace.SpanStatusCode.OK });
      return result;

    } catch (error) {
      // Record error in span
      span.recordException(error);
      span.setStatus({
        code: trace.SpanStatusCode.ERROR,
        message: error.message
      });
      throw error;

    } finally {
      span.end();
    }
  }

  /**
   * Trace synchronous operations
   */
  traceSync(name, fn, options = {}) {
    if (!this.initialized) {
      return fn();
    }

    const span = this.createSpan(name, options);
    
    try {
      const result = context.with(trace.setSpan(context.active(), span), () => {
        return fn(span);
      });

      span.setStatus({ code: trace.SpanStatusCode.OK });
      return result;

    } catch (error) {
      span.recordException(error);
      span.setStatus({
        code: trace.SpanStatusCode.ERROR,
        message: error.message
      });
      throw error;

    } finally {
      span.end();
    }
  }

  /**
   * Express middleware for request tracing
   */
  getMiddleware() {
    return (req, res, next) => {
      if (!this.initialized) {
        return next();
      }

      // Generate or extract trace ID
      const traceId = req.headers['x-trace-id'] || this.generateTraceId();
      const requestId = req.headers['x-request-id'] || this.generateRequestId();

      // Set trace context headers
      req.traceId = traceId;
      req.requestId = requestId;
      res.setHeader('X-Trace-ID', traceId);
      res.setHeader('X-Request-ID', requestId);

      // Get current span (created by auto-instrumentation)
      const span = trace.getActiveSpan();
      if (span) {
        // Add custom attributes to request span
        span.setAttributes({
          'http.request.id': requestId,
          'http.trace.id': traceId,
          'http.route': req.route?.path || req.path,
          'http.user.id': req.user?.id || 'anonymous',
          'http.user.tier': req.user?.subscription_tier || 'unknown'
        });

        // Add span to request for downstream use
        req.span = span;
      }

      next();
    };
  }

  /**
   * Database operation tracing
   */
  async traceDBOperation(operation, table, fn, options = {}) {
    return await this.traceAsync(`db.${operation}`, async (span) => {
      span.setAttributes({
        'db.operation': operation,
        'db.table': table,
        'db.system': 'postgresql',
        ...options.attributes
      });

      const startTime = Date.now();
      try {
        const result = await fn();
        const duration = Date.now() - startTime;
        
        span.setAttributes({
          'db.duration': duration,
          'db.rows_affected': options.rowCount || 0
        });

        return result;
      } catch (error) {
        span.setAttributes({
          'db.error': error.message,
          'db.duration': Date.now() - startTime
        });
        throw error;
      }
    }, {
      kind: trace.SpanKind.CLIENT,
      attributes: { 'component': 'database' }
    });
  }

  /**
   * Cache operation tracing
   */
  async traceCacheOperation(operation, key, fn, options = {}) {
    return await this.traceAsync(`cache.${operation}`, async (span) => {
      span.setAttributes({
        'cache.operation': operation,
        'cache.key': key,
        'cache.system': 'redis',
        ...options.attributes
      });

      const startTime = Date.now();
      try {
        const result = await fn();
        const duration = Date.now() - startTime;
        
        span.setAttributes({
          'cache.duration': duration,
          'cache.hit': operation === 'get' ? (result !== null) : undefined
        });

        return result;
      } catch (error) {
        span.setAttributes({
          'cache.error': error.message,
          'cache.duration': Date.now() - startTime
        });
        throw error;
      }
    }, {
      kind: trace.SpanKind.CLIENT,
      attributes: { 'component': 'cache' }
    });
  }

  /**
   * AI/ML operation tracing
   */
  async traceAIOperation(operation, model, fn, options = {}) {
    return await this.traceAsync(`ai.${operation}`, async (span) => {
      span.setAttributes({
        'ai.operation': operation,
        'ai.model': model,
        'ai.provider': 'gemini',
        ...options.attributes
      });

      const startTime = Date.now();
      try {
        const result = await fn();
        const duration = Date.now() - startTime;
        
        span.setAttributes({
          'ai.duration': duration,
          'ai.tokens_used': options.tokensUsed || 0,
          'ai.confidence': options.confidence || 0
        });

        return result;
      } catch (error) {
        span.setAttributes({
          'ai.error': error.message,
          'ai.duration': Date.now() - startTime
        });
        throw error;
      }
    }, {
      kind: trace.SpanKind.CLIENT,
      attributes: { 'component': 'ai' }
    });
  }

  /**
   * Queue operation tracing
   */
  async traceQueueOperation(operation, jobType, fn, options = {}) {
    return await this.traceAsync(`queue.${operation}`, async (span) => {
      span.setAttributes({
        'queue.operation': operation,
        'queue.job_type': jobType,
        'queue.system': 'bull',
        'queue.job_id': options.jobId || 'unknown',
        ...options.attributes
      });

      const startTime = Date.now();
      try {
        const result = await fn();
        const duration = Date.now() - startTime;
        
        span.setAttributes({
          'queue.duration': duration,
          'queue.priority': options.priority || 0
        });

        return result;
      } catch (error) {
        span.setAttributes({
          'queue.error': error.message,
          'queue.duration': Date.now() - startTime
        });
        throw error;
      }
    }, {
      kind: trace.SpanKind.PRODUCER,
      attributes: { 'component': 'queue' }
    });
  }

  /**
   * Image processing tracing
   */
  async traceImageProcessing(operation, fn, options = {}) {
    return await this.traceAsync(`image.${operation}`, async (span) => {
      span.setAttributes({
        'image.operation': operation,
        'image.format': options.format || 'unknown',
        'image.width': options.width || 0,
        'image.height': options.height || 0,
        ...options.attributes
      });

      const startTime = Date.now();
      try {
        const result = await fn();
        const duration = Date.now() - startTime;
        
        span.setAttributes({
          'image.processing_time': duration,
          'image.output_size': options.outputSize || 0
        });

        return result;
      } catch (error) {
        span.setAttributes({
          'image.error': error.message,
          'image.processing_time': Date.now() - startTime
        });
        throw error;
      }
    }, {
      kind: trace.SpanKind.INTERNAL,
      attributes: { 'component': 'image-processor' }
    });
  }

  /**
   * Add custom attributes to current span
   */
  addAttributes(attributes) {
    const span = trace.getActiveSpan();
    if (span) {
      span.setAttributes(attributes);
    }
  }

  /**
   * Add event to current span
   */
  addEvent(name, attributes = {}) {
    const span = trace.getActiveSpan();
    if (span) {
      span.addEvent(name, {
        timestamp: Date.now(),
        ...attributes
      });
    }
  }

  /**
   * Get current trace context for propagation
   */
  getCurrentContext() {
    return context.active();
  }

  /**
   * Inject trace context into headers for external requests
   */
  injectHeaders(headers = {}) {
    const newHeaders = { ...headers };
    propagation.inject(context.active(), newHeaders);
    return newHeaders;
  }

  /**
   * Extract trace context from incoming headers
   */
  extractContext(headers) {
    return propagation.extract(context.active(), headers);
  }

  /**
   * Generate unique trace ID
   */
  generateTraceId() {
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
  }

  /**
   * Generate unique request ID
   */
  generateRequestId() {
    return Math.random().toString(36).substring(2, 15);
  }

  /**
   * Health check
   */
  async healthCheck() {
    return {
      status: this.initialized ? 'healthy' : 'unhealthy',
      service: this.serviceName,
      version: this.serviceVersion,
      initialized: this.initialized,
      tracer: this.tracer ? 'active' : 'inactive'
    };
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      if (this.sdk && this.initialized) {
        await this.sdk.shutdown();
        this.initialized = false;
        logger.info('Distributed tracing shutdown completed');
      }
    } catch (error) {
      logger.error('Tracing shutdown error:', error);
    }
  }
}

// Export singleton instance
const tracingService = new TracingService();

module.exports = tracingService;