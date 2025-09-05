const os = require('os');
const process = require('process');
const logger = require('../utils/logger');
const cacheService = require('./cache');
const config = require('../config/environment');

/**
 * Comprehensive Performance Monitoring Service
 * Tracks p50, p95, p99 latencies, cache hit rates, and system metrics
 * Integrates with APM services (Datadog, New Relic, custom)
 */
class PerformanceMonitor {
  constructor() {
    this.metrics = {
      requests: new Map(),
      latencies: [],
      errors: new Map(),
      cacheHits: 0,
      cacheMisses: 0,
      imageProcessingTimes: [],
      systemMetrics: {
        cpu: [],
        memory: [],
        disk: [],
        network: []
      },
      alerts: []
    };
    
    this.samplingRate = 1.0; // Sample 100% of requests initially
    this.maxLatencyHistorySize = 10000;
    this.alertThresholds = {
      p95Latency: 2000,     // 2 seconds
      p99Latency: 5000,     // 5 seconds
      errorRate: 5,         // 5%
      cacheHitRate: 80,     // 80%
      cpuUsage: 85,         // 85%
      memoryUsage: 90,      // 90%
      diskUsage: 85         // 85%
    };
    
    this.isMonitoring = false;
    this.monitoringInterval = null;
    this.apmClient = null;
    
    // Initialize APM client
    this.initializeAPM();
  }

  /**
   * Initialize APM client (Datadog, New Relic, or custom)
   */
  initializeAPM() {
    const apmProvider = process.env.APM_PROVIDER || 'custom';
    
    try {
      switch (apmProvider) {
        case 'datadog':
          this.apmClient = this.initializeDatadog();
          break;
        case 'newrelic':
          this.apmClient = this.initializeNewRelic();
          break;
        case 'custom':
        default:
          this.apmClient = this.initializeCustomAPM();
          break;
      }
      
      logger.info(`APM client initialized: ${apmProvider}`);
    } catch (error) {
      logger.error('Failed to initialize APM client:', error);
      this.apmClient = this.initializeCustomAPM(); // Fallback
    }
  }

  initializeDatadog() {
    try {
      const StatsD = require('node-statsd');
      return new StatsD({
        host: process.env.DATADOG_HOST || 'localhost',
        port: process.env.DATADOG_PORT || 8125,
        prefix: 'nano-banana.',
        suffix: '',
        globalize: false,
        cacheDns: true,
        mock: process.env.NODE_ENV === 'test'
      });
    } catch (error) {
      logger.warn('Datadog client not available, using custom APM');
      return this.initializeCustomAPM();
    }
  }

  initializeNewRelic() {
    try {
      // New Relic would be initialized here if available
      logger.warn('New Relic client not implemented, using custom APM');
      return this.initializeCustomAPM();
    } catch (error) {
      return this.initializeCustomAPM();
    }
  }

  initializeCustomAPM() {
    return {
      histogram: (metric, value, tags = {}) => {
        this.recordCustomMetric('histogram', metric, value, tags);
      },
      increment: (metric, value = 1, tags = {}) => {
        this.recordCustomMetric('counter', metric, value, tags);
      },
      gauge: (metric, value, tags = {}) => {
        this.recordCustomMetric('gauge', metric, value, tags);
      },
      timing: (metric, value, tags = {}) => {
        this.recordCustomMetric('timing', metric, value, tags);
      }
    };
  }

  recordCustomMetric(type, metric, value, tags) {
    const timestamp = Date.now();
    const metricData = {
      type,
      metric,
      value,
      tags,
      timestamp
    };
    
    // Store in cache for aggregation
    cacheService.set(`metric:${metric}:${timestamp}`, metricData, 3600); // 1 hour
    
    logger.debug(`Custom metric recorded: ${metric} = ${value} (${type})`);
  }

  /**
   * Start performance monitoring
   */
  start() {
    if (this.isMonitoring) return;
    
    this.isMonitoring = true;
    
    // Start system metrics collection
    this.monitoringInterval = setInterval(() => {
      this.collectSystemMetrics();
    }, 30000); // Every 30 seconds
    
    // Start memory usage monitoring
    setInterval(() => {
      this.monitorMemoryUsage();
    }, 60000); // Every minute
    
    logger.info('Performance monitoring started');
  }

  /**
   * Stop performance monitoring
   */
  stop() {
    if (!this.isMonitoring) return;
    
    this.isMonitoring = false;
    
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }
    
    logger.info('Performance monitoring stopped');
  }

  /**
   * Middleware to track request performance
   */
  getMiddleware() {
    return (req, res, next) => {
      const startTime = process.hrtime.bigint();
      const startMemory = process.memoryUsage();
      
      // Store request start info
      req.performanceStart = {
        time: startTime,
        memory: startMemory
      };

      // Override res.end to capture response time
      const originalEnd = res.end;
      res.end = (...args) => {
        const endTime = process.hrtime.bigint();
        const duration = Number(endTime - startTime) / 1000000; // Convert to milliseconds
        
        this.recordRequest(req, res, duration);
        
        return originalEnd.apply(res, args);
      };

      next();
    };
  }

  /**
   * Record individual request metrics
   */
  recordRequest(req, res, duration) {
    const route = req.route?.path || req.path || 'unknown';
    const method = req.method;
    const statusCode = res.statusCode;
    const endpoint = `${method} ${route}`;
    
    // Record latency
    this.recordLatency(endpoint, duration);
    
    // Record request count
    const requestKey = `${endpoint}:${statusCode}`;
    const currentCount = this.metrics.requests.get(requestKey) || 0;
    this.metrics.requests.set(requestKey, currentCount + 1);
    
    // Record errors
    if (statusCode >= 400) {
      const errorKey = `${endpoint}:error`;
      const currentErrors = this.metrics.errors.get(errorKey) || 0;
      this.metrics.errors.set(errorKey, currentErrors + 1);
    }
    
    // Send to APM
    this.apmClient.timing('api.request.duration', duration, {
      endpoint: route,
      method,
      status_code: statusCode.toString()
    });
    
    this.apmClient.increment('api.request.count', 1, {
      endpoint: route,
      method,
      status_code: statusCode.toString()
    });

    // Check for slow requests
    if (duration > this.alertThresholds.p95Latency) {
      this.recordAlert('slow_request', {
        endpoint,
        duration,
        threshold: this.alertThresholds.p95Latency
      });
    }
  }

  /**
   * Record latency measurements
   */
  recordLatency(endpoint, duration) {
    // Add to global latency history
    this.metrics.latencies.push({
      endpoint,
      duration,
      timestamp: Date.now()
    });
    
    // Maintain history size limit
    if (this.metrics.latencies.length > this.maxLatencyHistorySize) {
      this.metrics.latencies = this.metrics.latencies.slice(-this.maxLatencyHistorySize * 0.8);
    }
  }

  /**
   * Record cache metrics
   */
  recordCacheHit() {
    this.metrics.cacheHits++;
    this.apmClient.increment('cache.hit', 1);
  }

  recordCacheMiss() {
    this.metrics.cacheMisses++;
    this.apmClient.increment('cache.miss', 1);
  }

  /**
   * Record image processing times
   */
  recordImageProcessingTime(duration, operation = 'unknown') {
    this.metrics.imageProcessingTimes.push({
      duration,
      operation,
      timestamp: Date.now()
    });
    
    // Keep only last 1000 measurements
    if (this.metrics.imageProcessingTimes.length > 1000) {
      this.metrics.imageProcessingTimes = this.metrics.imageProcessingTimes.slice(-800);
    }
    
    this.apmClient.timing('image.processing.duration', duration, {
      operation
    });
    
    // Alert on slow image processing
    if (duration > 10000) { // 10 seconds
      this.recordAlert('slow_image_processing', {
        operation,
        duration,
        threshold: 10000
      });
    }
  }

  /**
   * Collect system metrics
   */
  collectSystemMetrics() {
    const cpuUsage = process.cpuUsage();
    const memoryUsage = process.memoryUsage();
    const systemMemory = {
      total: os.totalmem(),
      free: os.freemem()
    };
    
    const metrics = {
      cpu: {
        user: cpuUsage.user / 1000000, // Convert to milliseconds
        system: cpuUsage.system / 1000000,
        usage: this.calculateCPUUsage()
      },
      memory: {
        rss: memoryUsage.rss,
        heapTotal: memoryUsage.heapTotal,
        heapUsed: memoryUsage.heapUsed,
        external: memoryUsage.external,
        arrayBuffers: memoryUsage.arrayBuffers,
        systemTotal: systemMemory.total,
        systemFree: systemMemory.free,
        systemUsed: systemMemory.total - systemMemory.free
      },
      uptime: process.uptime(),
      timestamp: Date.now()
    };
    
    // Store metrics
    this.metrics.systemMetrics.cpu.push(metrics.cpu);
    this.metrics.systemMetrics.memory.push(metrics.memory);
    
    // Keep only last 100 measurements (50 minutes)
    if (this.metrics.systemMetrics.cpu.length > 100) {
      this.metrics.systemMetrics.cpu = this.metrics.systemMetrics.cpu.slice(-80);
      this.metrics.systemMetrics.memory = this.metrics.systemMetrics.memory.slice(-80);
    }
    
    // Send to APM
    this.apmClient.gauge('system.cpu.usage', metrics.cpu.usage);
    this.apmClient.gauge('system.memory.heap_used', metrics.memory.heapUsed);
    this.apmClient.gauge('system.memory.system_usage', 
      (metrics.memory.systemUsed / metrics.memory.systemTotal) * 100);
    
    // Check thresholds and alert
    if (metrics.cpu.usage > this.alertThresholds.cpuUsage) {
      this.recordAlert('high_cpu_usage', {
        usage: metrics.cpu.usage,
        threshold: this.alertThresholds.cpuUsage
      });
    }
    
    const memoryUsagePercent = (metrics.memory.systemUsed / metrics.memory.systemTotal) * 100;
    if (memoryUsagePercent > this.alertThresholds.memoryUsage) {
      this.recordAlert('high_memory_usage', {
        usage: memoryUsagePercent,
        threshold: this.alertThresholds.memoryUsage
      });
    }
  }

  calculateCPUUsage() {
    const cpus = os.cpus();
    let totalIdle = 0;
    let totalTick = 0;
    
    for (const cpu of cpus) {
      for (const type in cpu.times) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    }
    
    return 100 - (totalIdle / totalTick) * 100;
  }

  /**
   * Monitor memory usage and detect leaks
   */
  monitorMemoryUsage() {
    const usage = process.memoryUsage();
    const threshold = 500 * 1024 * 1024; // 500MB
    
    if (usage.heapUsed > threshold) {
      this.recordAlert('potential_memory_leak', {
        heapUsed: usage.heapUsed,
        threshold,
        rss: usage.rss
      });
      
      // Force garbage collection if available
      if (global.gc) {
        global.gc();
        logger.info('Forced garbage collection due to high memory usage');
      }
    }
  }

  /**
   * Calculate percentile latencies
   */
  calculateLatencies() {
    const now = Date.now();
    const recentLatencies = this.metrics.latencies
      .filter(l => now - l.timestamp < 300000) // Last 5 minutes
      .map(l => l.duration)
      .sort((a, b) => a - b);
    
    if (recentLatencies.length === 0) {
      return { p50: 0, p95: 0, p99: 0, count: 0 };
    }
    
    const p50Index = Math.floor(recentLatencies.length * 0.5);
    const p95Index = Math.floor(recentLatencies.length * 0.95);
    const p99Index = Math.floor(recentLatencies.length * 0.99);
    
    return {
      p50: recentLatencies[p50Index] || 0,
      p95: recentLatencies[p95Index] || 0,
      p99: recentLatencies[p99Index] || 0,
      count: recentLatencies.length,
      min: recentLatencies[0] || 0,
      max: recentLatencies[recentLatencies.length - 1] || 0,
      avg: recentLatencies.reduce((a, b) => a + b, 0) / recentLatencies.length
    };
  }

  /**
   * Calculate cache hit rate
   */
  getCacheHitRate() {
    const total = this.metrics.cacheHits + this.metrics.cacheMisses;
    if (total === 0) return 0;
    
    const hitRate = (this.metrics.cacheHits / total) * 100;
    
    // Alert on low cache hit rate
    if (hitRate < this.alertThresholds.cacheHitRate && total > 100) {
      this.recordAlert('low_cache_hit_rate', {
        hitRate,
        threshold: this.alertThresholds.cacheHitRate,
        totalRequests: total
      });
    }
    
    return hitRate;
  }

  /**
   * Calculate error rate
   */
  getErrorRate() {
    const totalRequests = Array.from(this.metrics.requests.values()).reduce((a, b) => a + b, 0);
    const totalErrors = Array.from(this.metrics.errors.values()).reduce((a, b) => a + b, 0);
    
    if (totalRequests === 0) return 0;
    
    const errorRate = (totalErrors / totalRequests) * 100;
    
    // Alert on high error rate
    if (errorRate > this.alertThresholds.errorRate && totalRequests > 50) {
      this.recordAlert('high_error_rate', {
        errorRate,
        threshold: this.alertThresholds.errorRate,
        totalRequests,
        totalErrors
      });
    }
    
    return errorRate;
  }

  /**
   * Get image processing statistics
   */
  getImageProcessingStats() {
    const now = Date.now();
    const recentProcessing = this.metrics.imageProcessingTimes
      .filter(t => now - t.timestamp < 300000) // Last 5 minutes
      .map(t => t.duration)
      .sort((a, b) => a - b);
    
    if (recentProcessing.length === 0) {
      return { count: 0, avg: 0, p95: 0, p99: 0 };
    }
    
    const p95Index = Math.floor(recentProcessing.length * 0.95);
    const p99Index = Math.floor(recentProcessing.length * 0.99);
    
    return {
      count: recentProcessing.length,
      avg: recentProcessing.reduce((a, b) => a + b, 0) / recentProcessing.length,
      p95: recentProcessing[p95Index] || 0,
      p99: recentProcessing[p99Index] || 0,
      min: recentProcessing[0] || 0,
      max: recentProcessing[recentProcessing.length - 1] || 0
    };
  }

  /**
   * Record alerts
   */
  recordAlert(type, data) {
    const alert = {
      type,
      data,
      timestamp: Date.now(),
      severity: this.getAlertSeverity(type, data)
    };
    
    this.metrics.alerts.push(alert);
    
    // Keep only last 100 alerts
    if (this.metrics.alerts.length > 100) {
      this.metrics.alerts = this.metrics.alerts.slice(-80);
    }
    
    // Send to APM
    this.apmClient.increment('alert.triggered', 1, {
      type,
      severity: alert.severity
    });
    
    // Log based on severity
    if (alert.severity === 'critical') {
      logger.error(`Performance Alert [${type}]:`, data);
    } else if (alert.severity === 'warning') {
      logger.warn(`Performance Alert [${type}]:`, data);
    } else {
      logger.info(`Performance Alert [${type}]:`, data);
    }
  }

  getAlertSeverity(type, data) {
    const criticalAlerts = ['potential_memory_leak', 'high_error_rate'];
    const warningAlerts = ['slow_request', 'high_cpu_usage', 'high_memory_usage'];
    
    if (criticalAlerts.includes(type)) return 'critical';
    if (warningAlerts.includes(type)) return 'warning';
    return 'info';
  }

  /**
   * Get comprehensive performance report
   */
  getPerformanceReport() {
    const latencies = this.calculateLatencies();
    const cacheHitRate = this.getCacheHitRate();
    const errorRate = this.getErrorRate();
    const imageStats = this.getImageProcessingStats();
    
    const currentMemory = process.memoryUsage();
    const systemMemory = {
      total: os.totalmem(),
      free: os.freemem()
    };
    
    return {
      timestamp: new Date().toISOString(),
      latencies: {
        ...latencies,
        unit: 'milliseconds'
      },
      cache: {
        hitRate: Math.round(cacheHitRate * 100) / 100,
        hits: this.metrics.cacheHits,
        misses: this.metrics.cacheMisses,
        total: this.metrics.cacheHits + this.metrics.cacheMisses
      },
      errors: {
        rate: Math.round(errorRate * 100) / 100,
        total: Array.from(this.metrics.errors.values()).reduce((a, b) => a + b, 0)
      },
      imageProcessing: {
        ...imageStats,
        unit: 'milliseconds'
      },
      system: {
        memory: {
          heapUsed: Math.round(currentMemory.heapUsed / 1024 / 1024 * 100) / 100,
          heapTotal: Math.round(currentMemory.heapTotal / 1024 / 1024 * 100) / 100,
          systemUsage: Math.round(((systemMemory.total - systemMemory.free) / systemMemory.total * 100) * 100) / 100,
          unit: 'MB'
        },
        cpu: {
          usage: Math.round(this.calculateCPUUsage() * 100) / 100,
          unit: 'percent'
        },
        uptime: Math.round(process.uptime()),
        unit: 'seconds'
      },
      alerts: {
        recent: this.metrics.alerts.slice(-10), // Last 10 alerts
        total: this.metrics.alerts.length
      }
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    const report = this.getPerformanceReport();
    const issues = [];
    
    // Check for performance issues
    if (report.latencies.p95 > this.alertThresholds.p95Latency) {
      issues.push(`High p95 latency: ${report.latencies.p95}ms`);
    }
    
    if (report.cache.hitRate < this.alertThresholds.cacheHitRate) {
      issues.push(`Low cache hit rate: ${report.cache.hitRate}%`);
    }
    
    if (report.errors.rate > this.alertThresholds.errorRate) {
      issues.push(`High error rate: ${report.errors.rate}%`);
    }
    
    if (report.system.cpu.usage > this.alertThresholds.cpuUsage) {
      issues.push(`High CPU usage: ${report.system.cpu.usage}%`);
    }
    
    if (report.system.memory.systemUsage > this.alertThresholds.memoryUsage) {
      issues.push(`High memory usage: ${report.system.memory.systemUsage}%`);
    }
    
    return {
      status: issues.length === 0 ? 'healthy' : 'degraded',
      issues,
      monitoring: this.isMonitoring,
      report
    };
  }

  /**
   * Reset metrics
   */
  reset() {
    this.metrics.requests.clear();
    this.metrics.errors.clear();
    this.metrics.latencies = [];
    this.metrics.cacheHits = 0;
    this.metrics.cacheMisses = 0;
    this.metrics.imageProcessingTimes = [];
    this.metrics.alerts = [];
    
    logger.info('Performance metrics reset');
  }
}

// Export singleton instance
const performanceMonitor = new PerformanceMonitor();
module.exports = performanceMonitor;