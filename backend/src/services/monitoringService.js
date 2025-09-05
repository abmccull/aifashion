const client = require('prom-client');
const express = require('express');
const config = require('../config/environment');
const logger = require('../utils/logger');
const tracingService = require('./tracing');

/**
 * Enterprise Monitoring and Alerting Service
 * Comprehensive metrics collection, real-time alerting, and performance dashboards
 */
class MonitoringService {
  constructor() {
    // Prometheus metrics registry
    this.register = new client.Registry();
    this.metrics = {};
    this.alerts = new Map();
    this.dashboards = new Map();
    
    // Alerting thresholds
    this.thresholds = {
      responseTime: {
        warning: 1000,  // 1 second
        critical: 5000  // 5 seconds
      },
      errorRate: {
        warning: 5,     // 5%
        critical: 10    // 10%
      },
      cpuUsage: {
        warning: 80,    // 80%
        critical: 95    // 95%
      },
      memoryUsage: {
        warning: 85,    // 85%
        critical: 95    // 95%
      },
      diskUsage: {
        warning: 85,    // 85%
        critical: 95    // 95%
      },
      queueDepth: {
        warning: 100,   // 100 jobs
        critical: 500   // 500 jobs
      },
      cacheHitRate: {
        warning: 80,    // Below 80%
        critical: 60    // Below 60%
      },
      databaseConnections: {
        warning: 80,    // 80% of pool
        critical: 95    // 95% of pool
      }
    };
    
    // Alert channels
    this.alertChannels = {
      email: process.env.ALERT_EMAIL_ENABLED === 'true',
      slack: process.env.ALERT_SLACK_ENABLED === 'true',
      webhook: process.env.ALERT_WEBHOOK_ENABLED === 'true',
      pagerduty: process.env.ALERT_PAGERDUTY_ENABLED === 'true'
    };
    
    // Alert suppression (to prevent spam)
    this.alertCooldowns = new Map();
    this.cooldownDuration = 300000; // 5 minutes
    
    this.initializeMetrics();
    this.initializeDashboards();
  }

  /**
   * Initialize Prometheus metrics
   */
  initializeMetrics() {
    // Default Node.js metrics
    client.collectDefaultMetrics({
      register: this.register,
      prefix: 'nano_banana_',
      gcDurationBuckets: [0.001, 0.01, 0.1, 1, 2, 5]
    });

    // HTTP Request metrics
    this.metrics.httpRequestDuration = new client.Histogram({
      name: 'nano_banana_http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code', 'user_tier'],
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
      registers: [this.register]
    });

    this.metrics.httpRequestTotal = new client.Counter({
      name: 'nano_banana_http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status_code', 'user_tier'],
      registers: [this.register]
    });

    this.metrics.httpRequestErrors = new client.Counter({
      name: 'nano_banana_http_request_errors_total',
      help: 'Total number of HTTP request errors',
      labelNames: ['method', 'route', 'error_type'],
      registers: [this.register]
    });

    // Business metrics
    this.metrics.tryOnRequests = new client.Counter({
      name: 'nano_banana_tryon_requests_total',
      help: 'Total number of try-on requests',
      labelNames: ['user_tier', 'priority', 'result'],
      registers: [this.register]
    });

    this.metrics.tryOnDuration = new client.Histogram({
      name: 'nano_banana_tryon_duration_seconds',
      help: 'Duration of try-on processing in seconds',
      labelNames: ['user_tier', 'priority', 'model_version'],
      buckets: [1, 2, 5, 10, 20, 30, 60, 120, 300],
      registers: [this.register]
    });

    this.metrics.userRegistrations = new client.Counter({
      name: 'nano_banana_user_registrations_total',
      help: 'Total number of user registrations',
      labelNames: ['source', 'tier'],
      registers: [this.register]
    });

    this.metrics.revenue = new client.Counter({
      name: 'nano_banana_revenue_total',
      help: 'Total revenue in USD',
      labelNames: ['tier', 'payment_method'],
      registers: [this.register]
    });

    // Database metrics
    this.metrics.dbQueryDuration = new client.Histogram({
      name: 'nano_banana_db_query_duration_seconds',
      help: 'Duration of database queries in seconds',
      labelNames: ['operation', 'table'],
      buckets: [0.001, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
      registers: [this.register]
    });

    this.metrics.dbConnectionsActive = new client.Gauge({
      name: 'nano_banana_db_connections_active',
      help: 'Number of active database connections',
      labelNames: ['pool_type'],
      registers: [this.register]
    });

    this.metrics.dbQueryErrors = new client.Counter({
      name: 'nano_banana_db_query_errors_total',
      help: 'Total number of database query errors',
      labelNames: ['operation', 'table', 'error_type'],
      registers: [this.register]
    });

    // Cache metrics
    this.metrics.cacheHits = new client.Counter({
      name: 'nano_banana_cache_hits_total',
      help: 'Total number of cache hits',
      labelNames: ['cache_type', 'key_prefix'],
      registers: [this.register]
    });

    this.metrics.cacheMisses = new client.Counter({
      name: 'nano_banana_cache_misses_total',
      help: 'Total number of cache misses',
      labelNames: ['cache_type', 'key_prefix'],
      registers: [this.register]
    });

    this.metrics.cacheOperationDuration = new client.Histogram({
      name: 'nano_banana_cache_operation_duration_seconds',
      help: 'Duration of cache operations in seconds',
      labelNames: ['operation', 'cache_type'],
      buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
      registers: [this.register]
    });

    // Queue metrics
    this.metrics.queueJobsTotal = new client.Counter({
      name: 'nano_banana_queue_jobs_total',
      help: 'Total number of queue jobs',
      labelNames: ['queue_name', 'job_type', 'status'],
      registers: [this.register]
    });

    this.metrics.queueJobDuration = new client.Histogram({
      name: 'nano_banana_queue_job_duration_seconds',
      help: 'Duration of queue job processing in seconds',
      labelNames: ['queue_name', 'job_type'],
      buckets: [1, 5, 10, 30, 60, 120, 300, 600, 1200],
      registers: [this.register]
    });

    this.metrics.queueDepth = new client.Gauge({
      name: 'nano_banana_queue_depth',
      help: 'Number of jobs waiting in queue',
      labelNames: ['queue_name', 'priority'],
      registers: [this.register]
    });

    // AI/ML metrics
    this.metrics.aiRequestDuration = new client.Histogram({
      name: 'nano_banana_ai_request_duration_seconds',
      help: 'Duration of AI service requests in seconds',
      labelNames: ['service', 'model', 'operation'],
      buckets: [0.1, 0.5, 1, 2, 5, 10, 20, 30, 60],
      registers: [this.register]
    });

    this.metrics.aiTokensUsed = new client.Counter({
      name: 'nano_banana_ai_tokens_used_total',
      help: 'Total number of AI tokens used',
      labelNames: ['service', 'model', 'operation'],
      registers: [this.register]
    });

    // Security metrics
    this.metrics.securityEvents = new client.Counter({
      name: 'nano_banana_security_events_total',
      help: 'Total number of security events',
      labelNames: ['event_type', 'severity', 'source'],
      registers: [this.register]
    });

    this.metrics.authenticationAttempts = new client.Counter({
      name: 'nano_banana_authentication_attempts_total',
      help: 'Total number of authentication attempts',
      labelNames: ['method', 'result', 'user_tier'],
      registers: [this.register]
    });

    // Custom business metrics
    this.metrics.activeUsers = new client.Gauge({
      name: 'nano_banana_active_users',
      help: 'Number of active users',
      labelNames: ['timeframe', 'tier'],
      registers: [this.register]
    });

    this.metrics.conversionRate = new client.Gauge({
      name: 'nano_banana_conversion_rate',
      help: 'Conversion rate percentage',
      labelNames: ['funnel_step', 'source'],
      registers: [this.register]
    });
  }

  /**
   * Initialize monitoring dashboards
   */
  initializeDashboards() {
    // System Overview Dashboard
    this.dashboards.set('system', {
      title: 'System Overview',
      panels: [
        { title: 'Response Time', query: 'nano_banana_http_request_duration_seconds', type: 'graph' },
        { title: 'Request Rate', query: 'rate(nano_banana_http_requests_total[5m])', type: 'singlestat' },
        { title: 'Error Rate', query: 'rate(nano_banana_http_request_errors_total[5m])', type: 'singlestat' },
        { title: 'CPU Usage', query: 'nano_banana_process_cpu_user_seconds_total', type: 'graph' },
        { title: 'Memory Usage', query: 'nano_banana_process_resident_memory_bytes', type: 'graph' }
      ]
    });

    // Business Dashboard
    this.dashboards.set('business', {
      title: 'Business Metrics',
      panels: [
        { title: 'Try-On Requests', query: 'nano_banana_tryon_requests_total', type: 'counter' },
        { title: 'Revenue', query: 'nano_banana_revenue_total', type: 'counter' },
        { title: 'User Registrations', query: 'nano_banana_user_registrations_total', type: 'counter' },
        { title: 'Conversion Rate', query: 'nano_banana_conversion_rate', type: 'gauge' },
        { title: 'Active Users', query: 'nano_banana_active_users', type: 'gauge' }
      ]
    });

    // Performance Dashboard
    this.dashboards.set('performance', {
      title: 'Performance Metrics',
      panels: [
        { title: 'Database Query Time', query: 'nano_banana_db_query_duration_seconds', type: 'histogram' },
        { title: 'Cache Hit Rate', query: 'nano_banana_cache_hits_total/(nano_banana_cache_hits_total+nano_banana_cache_misses_total)', type: 'gauge' },
        { title: 'Queue Depth', query: 'nano_banana_queue_depth', type: 'graph' },
        { title: 'AI Processing Time', query: 'nano_banana_ai_request_duration_seconds', type: 'histogram' }
      ]
    });

    // Security Dashboard
    this.dashboards.set('security', {
      title: 'Security Overview',
      panels: [
        { title: 'Security Events', query: 'nano_banana_security_events_total', type: 'counter' },
        { title: 'Failed Logins', query: 'nano_banana_authentication_attempts_total{result="failed"}', type: 'counter' },
        { title: 'Error Rate by Endpoint', query: 'rate(nano_banana_http_request_errors_total[5m])', type: 'table' }
      ]
    });
  }

  /**
   * Record HTTP request metrics
   */
  recordHTTPRequest(req, res, duration) {
    const labels = {
      method: req.method,
      route: req.route?.path || req.path,
      status_code: res.statusCode.toString(),
      user_tier: req.user?.subscription_tier || 'anonymous'
    };

    this.metrics.httpRequestTotal.inc(labels);
    this.metrics.httpRequestDuration.observe(labels, duration / 1000);

    if (res.statusCode >= 400) {
      this.metrics.httpRequestErrors.inc({
        method: req.method,
        route: req.route?.path || req.path,
        error_type: this.getErrorType(res.statusCode)
      });
    }

    // Check for alerting thresholds
    this.checkResponseTimeAlert(duration, labels);
    this.checkErrorRateAlert(res.statusCode, labels);
  }

  /**
   * Record try-on processing metrics
   */
  recordTryOnRequest(userTier, priority, duration, result) {
    const labels = {
      user_tier: userTier,
      priority,
      result
    };

    this.metrics.tryOnRequests.inc(labels);
    
    if (duration) {
      this.metrics.tryOnDuration.observe({
        ...labels,
        model_version: '2.1.0'
      }, duration / 1000);
    }
  }

  /**
   * Record database operation metrics
   */
  recordDatabaseOperation(operation, table, duration, error = null) {
    const labels = { operation, table };

    this.metrics.dbQueryDuration.observe(labels, duration / 1000);

    if (error) {
      this.metrics.dbQueryErrors.inc({
        ...labels,
        error_type: error.name || 'unknown'
      });
    }

    // Check for slow query alerts
    this.checkSlowQueryAlert(duration, labels);
  }

  /**
   * Record cache operation metrics
   */
  recordCacheOperation(operation, cacheType, keyPrefix, duration, hit = null) {
    const labels = { cache_type: cacheType, key_prefix: keyPrefix };

    this.metrics.cacheOperationDuration.observe({
      operation,
      cache_type: cacheType
    }, duration / 1000);

    if (hit === true) {
      this.metrics.cacheHits.inc(labels);
    } else if (hit === false) {
      this.metrics.cacheMisses.inc(labels);
    }

    // Check cache hit rate
    this.checkCacheHitRateAlert(cacheType);
  }

  /**
   * Record queue job metrics
   */
  recordQueueJob(queueName, jobType, status, duration = null) {
    const labels = { queue_name: queueName, job_type: jobType, status };

    this.metrics.queueJobsTotal.inc(labels);

    if (duration && status === 'completed') {
      this.metrics.queueJobDuration.observe({
        queue_name: queueName,
        job_type: jobType
      }, duration / 1000);
    }
  }

  /**
   * Update queue depth metrics
   */
  updateQueueDepth(queueName, priority, depth) {
    this.metrics.queueDepth.set({
      queue_name: queueName,
      priority: priority || 'normal'
    }, depth);

    // Check queue depth alerts
    this.checkQueueDepthAlert(queueName, depth);
  }

  /**
   * Record AI service metrics
   */
  recordAIOperation(service, model, operation, duration, tokensUsed = 0) {
    const labels = { service, model, operation };

    this.metrics.aiRequestDuration.observe(labels, duration / 1000);
    
    if (tokensUsed > 0) {
      this.metrics.aiTokensUsed.inc(labels, tokensUsed);
    }
  }

  /**
   * Record security event metrics
   */
  recordSecurityEvent(eventType, severity, source) {
    this.metrics.securityEvents.inc({
      event_type: eventType,
      severity,
      source
    });

    // Trigger alert for high severity security events
    if (severity === 'critical' || severity === 'high') {
      this.triggerAlert('security', `Security event: ${eventType}`, {
        severity,
        source,
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Record authentication metrics
   */
  recordAuthentication(method, result, userTier = 'unknown') {
    this.metrics.authenticationAttempts.inc({
      method,
      result,
      user_tier: userTier
    });
  }

  /**
   * Update business metrics
   */
  updateActiveUsers(timeframe, tier, count) {
    this.metrics.activeUsers.set({ timeframe, tier }, count);
  }

  updateConversionRate(funnelStep, source, rate) {
    this.metrics.conversionRate.set({ funnel_step: funnelStep, source }, rate);
  }

  recordRevenue(amount, tier, paymentMethod) {
    this.metrics.revenue.inc({
      tier,
      payment_method: paymentMethod
    }, amount);
  }

  recordUserRegistration(source, tier) {
    this.metrics.userRegistrations.inc({ source, tier });
  }

  /**
   * Alert checking methods
   */
  checkResponseTimeAlert(duration, labels) {
    const responseTimeMs = duration;
    
    if (responseTimeMs > this.thresholds.responseTime.critical) {
      this.triggerAlert('response_time_critical', 
        `Critical response time: ${responseTimeMs}ms for ${labels.method} ${labels.route}`,
        { duration: responseTimeMs, ...labels }
      );
    } else if (responseTimeMs > this.thresholds.responseTime.warning) {
      this.triggerAlert('response_time_warning',
        `High response time: ${responseTimeMs}ms for ${labels.method} ${labels.route}`,
        { duration: responseTimeMs, ...labels }
      );
    }
  }

  checkErrorRateAlert(statusCode, labels) {
    if (statusCode >= 500) {
      this.triggerAlert('server_error',
        `Server error ${statusCode} on ${labels.method} ${labels.route}`,
        { status_code: statusCode, ...labels }
      );
    }
  }

  checkSlowQueryAlert(duration, labels) {
    if (duration > 5000) { // > 5 seconds
      this.triggerAlert('slow_query',
        `Slow database query: ${duration}ms for ${labels.operation} on ${labels.table}`,
        { duration, ...labels }
      );
    }
  }

  async checkCacheHitRateAlert(cacheType) {
    try {
      // Get current hit rate from metrics
      const hitMetric = await this.register.getSingleMetric('nano_banana_cache_hits_total');
      const missMetric = await this.register.getSingleMetric('nano_banana_cache_misses_total');
      
      if (hitMetric && missMetric) {
        const hits = hitMetric.get().values.find(v => v.labels.cache_type === cacheType)?.value || 0;
        const misses = missMetric.get().values.find(v => v.labels.cache_type === cacheType)?.value || 0;
        
        if (hits + misses > 100) { // Only alert if we have enough data
          const hitRate = (hits / (hits + misses)) * 100;
          
          if (hitRate < this.thresholds.cacheHitRate.critical) {
            this.triggerAlert('cache_hit_rate_critical',
              `Critical cache hit rate: ${hitRate.toFixed(2)}% for ${cacheType}`,
              { hit_rate: hitRate, cache_type: cacheType }
            );
          } else if (hitRate < this.thresholds.cacheHitRate.warning) {
            this.triggerAlert('cache_hit_rate_warning',
              `Low cache hit rate: ${hitRate.toFixed(2)}% for ${cacheType}`,
              { hit_rate: hitRate, cache_type: cacheType }
            );
          }
        }
      }
    } catch (error) {
      logger.error('Error checking cache hit rate alert:', error);
    }
  }

  checkQueueDepthAlert(queueName, depth) {
    if (depth > this.thresholds.queueDepth.critical) {
      this.triggerAlert('queue_depth_critical',
        `Critical queue depth: ${depth} jobs in ${queueName}`,
        { queue_name: queueName, depth }
      );
    } else if (depth > this.thresholds.queueDepth.warning) {
      this.triggerAlert('queue_depth_warning',
        `High queue depth: ${depth} jobs in ${queueName}`,
        { queue_name: queueName, depth }
      );
    }
  }

  /**
   * Trigger alert with suppression
   */
  triggerAlert(alertType, message, data = {}) {
    const alertKey = `${alertType}:${JSON.stringify(data)}`;
    const now = Date.now();
    
    // Check if alert is in cooldown
    const lastAlertTime = this.alertCooldowns.get(alertKey);
    if (lastAlertTime && (now - lastAlertTime) < this.cooldownDuration) {
      return; // Suppress duplicate alert
    }

    const alert = {
      id: Math.random().toString(36).substring(7),
      type: alertType,
      message,
      data,
      timestamp: new Date().toISOString(),
      severity: this.getAlertSeverity(alertType),
      resolved: false
    };

    // Store alert
    this.alerts.set(alert.id, alert);
    
    // Set cooldown
    this.alertCooldowns.set(alertKey, now);

    // Send to alert channels
    this.sendAlert(alert);

    // Log alert
    logger.warn('Alert triggered:', alert);

    // Add to tracing
    tracingService.addEvent('alert_triggered', {
      alert_type: alertType,
      alert_id: alert.id,
      severity: alert.severity
    });
  }

  /**
   * Send alert to configured channels
   */
  async sendAlert(alert) {
    const promises = [];

    if (this.alertChannels.email) {
      promises.push(this.sendEmailAlert(alert));
    }

    if (this.alertChannels.slack) {
      promises.push(this.sendSlackAlert(alert));
    }

    if (this.alertChannels.webhook) {
      promises.push(this.sendWebhookAlert(alert));
    }

    if (this.alertChannels.pagerduty) {
      promises.push(this.sendPagerDutyAlert(alert));
    }

    try {
      await Promise.allSettled(promises);
    } catch (error) {
      logger.error('Error sending alerts:', error);
    }
  }

  /**
   * Alert channel implementations (stubbed for example)
   */
  async sendEmailAlert(alert) {
    // Implementation would integrate with email service
    logger.info(`Email alert sent: ${alert.message}`);
  }

  async sendSlackAlert(alert) {
    // Implementation would integrate with Slack API
    logger.info(`Slack alert sent: ${alert.message}`);
  }

  async sendWebhookAlert(alert) {
    // Implementation would send HTTP webhook
    logger.info(`Webhook alert sent: ${alert.message}`);
  }

  async sendPagerDutyAlert(alert) {
    // Implementation would integrate with PagerDuty API
    logger.info(`PagerDuty alert sent: ${alert.message}`);
  }

  /**
   * Get alert severity based on alert type
   */
  getAlertSeverity(alertType) {
    if (alertType.includes('critical') || alertType.includes('security')) {
      return 'critical';
    } else if (alertType.includes('warning') || alertType.includes('slow')) {
      return 'warning';
    } else {
      return 'info';
    }
  }

  /**
   * Get error type from HTTP status code
   */
  getErrorType(statusCode) {
    if (statusCode >= 500) return 'server_error';
    if (statusCode === 404) return 'not_found';
    if (statusCode === 403) return 'forbidden';
    if (statusCode === 401) return 'unauthorized';
    if (statusCode >= 400) return 'client_error';
    return 'unknown';
  }

  /**
   * Get metrics endpoint middleware
   */
  getMetricsMiddleware() {
    return async (req, res) => {
      try {
        res.set('Content-Type', this.register.contentType);
        res.send(await this.register.metrics());
      } catch (error) {
        res.status(500).send('Error generating metrics');
        logger.error('Error generating metrics:', error);
      }
    };
  }

  /**
   * Get dashboard data
   */
  getDashboard(dashboardName) {
    const dashboard = this.dashboards.get(dashboardName);
    if (!dashboard) {
      throw new Error(`Dashboard '${dashboardName}' not found`);
    }
    return dashboard;
  }

  /**
   * Get all alerts
   */
  getAlerts(options = {}) {
    const alerts = Array.from(this.alerts.values());
    
    let filtered = alerts;
    
    if (options.severity) {
      filtered = filtered.filter(alert => alert.severity === options.severity);
    }
    
    if (options.resolved !== undefined) {
      filtered = filtered.filter(alert => alert.resolved === options.resolved);
    }
    
    if (options.limit) {
      filtered = filtered.slice(0, options.limit);
    }
    
    return filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }

  /**
   * Resolve alert
   */
  resolveAlert(alertId) {
    const alert = this.alerts.get(alertId);
    if (alert) {
      alert.resolved = true;
      alert.resolved_at = new Date().toISOString();
      logger.info(`Alert resolved: ${alertId}`);
      return true;
    }
    return false;
  }

  /**
   * Get system health summary
   */
  getHealthSummary() {
    const unresolvedAlerts = Array.from(this.alerts.values()).filter(alert => !alert.resolved);
    const criticalAlerts = unresolvedAlerts.filter(alert => alert.severity === 'critical');
    const warningAlerts = unresolvedAlerts.filter(alert => alert.severity === 'warning');

    let status = 'healthy';
    if (criticalAlerts.length > 0) {
      status = 'critical';
    } else if (warningAlerts.length > 0) {
      status = 'warning';
    }

    return {
      status,
      timestamp: new Date().toISOString(),
      alerts: {
        total: this.alerts.size,
        unresolved: unresolvedAlerts.length,
        critical: criticalAlerts.length,
        warning: warningAlerts.length,
        info: unresolvedAlerts.filter(alert => alert.severity === 'info').length
      },
      uptime: process.uptime(),
      environment: config.NODE_ENV
    };
  }

  /**
   * Middleware for automatic HTTP monitoring
   */
  getHTTPMonitoringMiddleware() {
    return (req, res, next) => {
      const startTime = process.hrtime.bigint();

      res.on('finish', () => {
        const endTime = process.hrtime.bigint();
        const duration = Number(endTime - startTime) / 1000000; // Convert to milliseconds
        
        this.recordHTTPRequest(req, res, duration);
      });

      next();
    };
  }

  /**
   * Start monitoring services
   */
  async start() {
    // Start metrics server
    if (process.env.METRICS_PORT) {
      const metricsApp = express();
      metricsApp.get('/metrics', this.getMetricsMiddleware());
      metricsApp.get('/health', (req, res) => {
        res.json(this.getHealthSummary());
      });
      
      metricsApp.listen(process.env.METRICS_PORT, () => {
        logger.info(`Metrics server started on port ${process.env.METRICS_PORT}`);
      });
    }

    // Start periodic cleanup
    setInterval(() => {
      this.cleanupOldAlerts();
    }, 3600000); // Every hour

    logger.info('Monitoring service started successfully');
  }

  /**
   * Cleanup old resolved alerts
   */
  cleanupOldAlerts() {
    const cutoffTime = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days ago
    
    for (const [alertId, alert] of this.alerts.entries()) {
      const alertTime = new Date(alert.timestamp).getTime();
      if (alert.resolved && alertTime < cutoffTime) {
        this.alerts.delete(alertId);
      }
    }

    // Cleanup cooldowns
    for (const [key, time] of this.alertCooldowns.entries()) {
      if (Date.now() - time > this.cooldownDuration * 2) { // Double the cooldown
        this.alertCooldowns.delete(key);
      }
    }
  }

  /**
   * Health check
   */
  healthCheck() {
    const summary = this.getHealthSummary();
    
    return {
      status: summary.status,
      metrics: {
        collected: this.register.getMetricsAsArray().length,
        alerts: summary.alerts.total,
        dashboards: this.dashboards.size
      },
      uptime: summary.uptime,
      environment: summary.environment
    };
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      logger.info('Shutting down monitoring service...');
      
      // Clear intervals and cleanup
      this.alerts.clear();
      this.alertCooldowns.clear();
      this.register.clear();
      
      logger.info('Monitoring service shutdown completed');
    } catch (error) {
      logger.error('Monitoring service shutdown error:', error);
    }
  }
}

// Export singleton instance
const monitoringService = new MonitoringService();

module.exports = monitoringService;