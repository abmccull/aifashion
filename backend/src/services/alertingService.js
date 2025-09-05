const axios = require('axios');
const config = require('../config/environment');
const logger = require('../utils/logger');
const performanceMonitor = require('./performanceMonitor');
const cacheService = require('./cache');

/**
 * Performance Monitoring and Alerting Service
 * Implements real-time monitoring, intelligent alerting, and performance analytics
 */
class AlertingService {
  constructor() {
    this.alertChannels = new Map();
    this.alertRules = new Map();
    this.alertHistory = [];
    this.rateLimits = new Map();
    
    // Performance thresholds
    this.thresholds = {
      tryOnGeneration: 2000,      // 2 seconds
      apiResponse: 50,            // 50ms
      databaseQuery: 50,          // 50ms
      imageLoad: 500,            // 500ms
      memoryUsage: 80,           // 80%
      cpuUsage: 75,              // 75%
      errorRate: 5,              // 5%
      cacheHitRate: 85,          // 85%
      diskUsage: 85,             // 85%
      networkLatency: 1000       // 1 second
    };
    
    // Alert severity levels
    this.severity = {
      LOW: 'low',
      MEDIUM: 'medium',
      HIGH: 'high',
      CRITICAL: 'critical'
    };
    
    // Rate limiting for alerts (prevent spam)
    this.rateLimitConfig = {
      default: 300000,    // 5 minutes
      critical: 60000,    // 1 minute
      high: 120000,       // 2 minutes
      medium: 300000,     // 5 minutes
      low: 600000         // 10 minutes
    };
    
    this.initialize();
  }

  /**
   * Initialize alerting service with channels and rules
   */
  async initialize() {
    try {
      await this.initializeAlertChannels();
      await this.setupAlertRules();
      await this.startMonitoring();
      
      logger.info('Alerting service initialized successfully');
    } catch (error) {
      logger.error('Alerting service initialization failed:', error);
    }
  }

  /**
   * Initialize alert channels (Slack, email, webhooks, etc.)
   */
  async initializeAlertChannels() {
    // Slack integration
    if (config.SLACK_WEBHOOK_URL) {
      this.alertChannels.set('slack', {
        type: 'slack',
        url: config.SLACK_WEBHOOK_URL,
        enabled: true,
        format: 'slack'
      });
    }
    
    // Email integration
    if (config.ALERT_EMAIL) {
      this.alertChannels.set('email', {
        type: 'email',
        recipients: config.ALERT_EMAIL.split(','),
        enabled: true,
        format: 'email'
      });
    }
    
    // Discord integration
    if (config.DISCORD_WEBHOOK_URL) {
      this.alertChannels.set('discord', {
        type: 'discord',
        url: config.DISCORD_WEBHOOK_URL,
        enabled: true,
        format: 'discord'
      });
    }
    
    // PagerDuty integration for critical alerts
    if (config.PAGERDUTY_API_KEY) {
      this.alertChannels.set('pagerduty', {
        type: 'pagerduty',
        apiKey: config.PAGERDUTY_API_KEY,
        serviceKey: config.PAGERDUTY_SERVICE_KEY,
        enabled: true,
        severityFilter: ['critical', 'high']
      });
    }
    
    // Custom webhook
    if (config.CUSTOM_WEBHOOK_URL) {
      this.alertChannels.set('webhook', {
        type: 'webhook',
        url: config.CUSTOM_WEBHOOK_URL,
        enabled: true,
        format: 'json'
      });
    }
    
    logger.info('Initialized alert channels:', {
      channels: Array.from(this.alertChannels.keys())
    });
  }

  /**
   * Setup intelligent alert rules
   */
  async setupAlertRules() {
    // Try-on generation performance
    this.alertRules.set('tryon_slow', {
      name: 'Slow Try-On Generation',
      condition: (metrics) => metrics.tryOnGeneration > this.thresholds.tryOnGeneration,
      severity: this.severity.HIGH,
      description: 'Try-on generation exceeding 2 second target',
      channels: ['slack', 'email'],
      cooldown: this.rateLimitConfig.high
    });
    
    // API response time
    this.alertRules.set('api_slow', {
      name: 'Slow API Response',
      condition: (metrics) => metrics.apiResponse > this.thresholds.apiResponse,
      severity: this.severity.MEDIUM,
      description: 'API response time exceeding 50ms target',
      channels: ['slack'],
      cooldown: this.rateLimitConfig.medium
    });
    
    // Database query performance
    this.alertRules.set('db_slow', {
      name: 'Slow Database Query',
      condition: (metrics) => metrics.databaseQuery > this.thresholds.databaseQuery,
      severity: this.severity.MEDIUM,
      description: 'Database query exceeding 50ms target',
      channels: ['slack'],
      cooldown: this.rateLimitConfig.medium
    });
    
    // High error rate
    this.alertRules.set('high_error_rate', {
      name: 'High Error Rate',
      condition: (metrics) => metrics.errorRate > this.thresholds.errorRate,
      severity: this.severity.HIGH,
      description: 'Error rate exceeding 5% threshold',
      channels: ['slack', 'email', 'pagerduty'],
      cooldown: this.rateLimitConfig.high
    });
    
    // Memory usage
    this.alertRules.set('high_memory', {
      name: 'High Memory Usage',
      condition: (metrics) => metrics.memoryUsage > this.thresholds.memoryUsage,
      severity: this.severity.MEDIUM,
      description: 'Memory usage exceeding 80% threshold',
      channels: ['slack'],
      cooldown: this.rateLimitConfig.medium
    });
    
    // CPU usage
    this.alertRules.set('high_cpu', {
      name: 'High CPU Usage',
      condition: (metrics) => metrics.cpuUsage > this.thresholds.cpuUsage,
      severity: this.severity.MEDIUM,
      description: 'CPU usage exceeding 75% threshold',
      channels: ['slack'],
      cooldown: this.rateLimitConfig.medium
    });
    
    // Cache hit rate
    this.alertRules.set('low_cache_hit', {
      name: 'Low Cache Hit Rate',
      condition: (metrics) => metrics.cacheHitRate < this.thresholds.cacheHitRate,
      severity: this.severity.LOW,
      description: 'Cache hit rate below 85% target',
      channels: ['slack'],
      cooldown: this.rateLimitConfig.low
    });
    
    // Service downtime
    this.alertRules.set('service_down', {
      name: 'Service Downtime',
      condition: (metrics) => !metrics.serviceHealthy,
      severity: this.severity.CRITICAL,
      description: 'Critical service is down or unhealthy',
      channels: ['slack', 'email', 'pagerduty', 'discord'],
      cooldown: this.rateLimitConfig.critical
    });
    
    // Image processing failures
    this.alertRules.set('image_processing_failures', {
      name: 'Image Processing Failures',
      condition: (metrics) => metrics.imageProcessingFailureRate > 10,
      severity: this.severity.HIGH,
      description: 'High rate of image processing failures',
      channels: ['slack', 'email'],
      cooldown: this.rateLimitConfig.high
    });
    
    logger.info('Alert rules configured:', {
      rules: Array.from(this.alertRules.keys())
    });
  }

  /**
   * Start continuous monitoring and alerting
   */
  async startMonitoring() {
    // Check performance metrics every 30 seconds
    setInterval(async () => {
      await this.checkPerformanceMetrics();
    }, 30000);
    
    // Check health endpoints every minute
    setInterval(async () => {
      await this.checkServiceHealth();
    }, 60000);
    
    // Generate performance reports every hour
    setInterval(async () => {
      await this.generatePerformanceReport();
    }, 3600000);
    
    // Clean up old alerts every day
    setInterval(() => {
      this.cleanupOldAlerts();
    }, 86400000);
    
    logger.info('Performance monitoring started');
  }

  /**
   * Check current performance metrics against thresholds
   */
  async checkPerformanceMetrics() {
    try {
      // Get current metrics from performance monitor
      const performanceReport = performanceMonitor.getPerformanceReport();
      
      // Get additional metrics
      const metrics = {
        tryOnGeneration: performanceReport.imageProcessing.avg,
        apiResponse: performanceReport.latencies.avg,
        databaseQuery: await this.getDatabaseLatency(),
        errorRate: performanceReport.errors.rate,
        memoryUsage: performanceReport.system.memory.systemUsage,
        cpuUsage: performanceReport.system.cpu.usage,
        cacheHitRate: performanceReport.cache.hitRate,
        imageLoad: await this.getImageLoadTime(),
        networkLatency: await this.getNetworkLatency(),
        serviceHealthy: await this.checkServicesHealth(),
        imageProcessingFailureRate: await this.getImageProcessingFailureRate()
      };
      
      // Check each alert rule
      for (const [ruleId, rule] of this.alertRules.entries()) {
        if (rule.condition(metrics)) {
          await this.triggerAlert(ruleId, rule, metrics);
        }
      }
      
    } catch (error) {
      logger.error('Performance metrics check failed:', error);
    }
  }

  /**
   * Trigger alert if conditions are met and not rate limited
   */
  async triggerAlert(ruleId, rule, metrics) {
    const now = Date.now();
    const lastAlerted = this.rateLimits.get(ruleId) || 0;
    
    // Check rate limiting
    if (now - lastAlerted < rule.cooldown) {
      return; // Skip due to rate limiting
    }
    
    // Update rate limit
    this.rateLimits.set(ruleId, now);
    
    // Create alert object
    const alert = {
      id: `${ruleId}_${now}`,
      ruleId,
      name: rule.name,
      severity: rule.severity,
      description: rule.description,
      metrics,
      timestamp: new Date().toISOString(),
      channels: rule.channels,
      acknowledged: false
    };
    
    // Add to alert history
    this.alertHistory.push(alert);
    
    // Send alert to configured channels
    await this.sendAlert(alert);
    
    logger.warn('Alert triggered:', {
      ruleId,
      severity: rule.severity,
      description: rule.description
    });
  }

  /**
   * Send alert to all configured channels
   */
  async sendAlert(alert) {
    const sendPromises = alert.channels.map(async (channelName) => {
      const channel = this.alertChannels.get(channelName);
      if (!channel || !channel.enabled) {
        return;
      }
      
      // Check severity filter for channel
      if (channel.severityFilter && !channel.severityFilter.includes(alert.severity)) {
        return;
      }
      
      try {
        switch (channel.type) {
          case 'slack':
            await this.sendSlackAlert(channel, alert);
            break;
          case 'discord':
            await this.sendDiscordAlert(channel, alert);
            break;
          case 'email':
            await this.sendEmailAlert(channel, alert);
            break;
          case 'pagerduty':
            await this.sendPagerDutyAlert(channel, alert);
            break;
          case 'webhook':
            await this.sendWebhookAlert(channel, alert);
            break;
        }
      } catch (error) {
        logger.error(`Failed to send alert via ${channelName}:`, error);
      }
    });
    
    await Promise.allSettled(sendPromises);
  }

  /**
   * Send Slack alert
   */
  async sendSlackAlert(channel, alert) {
    const color = this.getSeverityColor(alert.severity);
    const emoji = this.getSeverityEmoji(alert.severity);
    
    const payload = {
      username: 'Nano-Banana Performance Monitor',
      icon_emoji: ':chart_with_upwards_trend:',
      attachments: [
        {
          color,
          title: `${emoji} ${alert.name}`,
          text: alert.description,
          fields: [
            {
              title: 'Severity',
              value: alert.severity.toUpperCase(),
              short: true
            },
            {
              title: 'Timestamp',
              value: alert.timestamp,
              short: true
            },
            {
              title: 'Metrics',
              value: this.formatMetricsForSlack(alert.metrics),
              short: false
            }
          ],
          footer: 'Nano-Banana Performance Monitor',
          ts: Math.floor(Date.now() / 1000)
        }
      ]
    };
    
    await axios.post(channel.url, payload);
  }

  /**
   * Send Discord alert
   */
  async sendDiscordAlert(channel, alert) {
    const color = this.getSeverityColorHex(alert.severity);
    const emoji = this.getSeverityEmoji(alert.severity);
    
    const payload = {
      username: 'Performance Monitor',
      embeds: [
        {
          title: `${emoji} ${alert.name}`,
          description: alert.description,
          color: parseInt(color.substring(1), 16),
          fields: [
            {
              name: 'Severity',
              value: alert.severity.toUpperCase(),
              inline: true
            },
            {
              name: 'Timestamp',
              value: alert.timestamp,
              inline: true
            },
            {
              name: 'Key Metrics',
              value: this.formatMetricsForDiscord(alert.metrics),
              inline: false
            }
          ],
          timestamp: alert.timestamp
        }
      ]
    };
    
    await axios.post(channel.url, payload);
  }

  /**
   * Send email alert
   */
  async sendEmailAlert(channel, alert) {
    // This would integrate with email service (SendGrid, AWS SES, etc.)
    const subject = `[${alert.severity.toUpperCase()}] ${alert.name}`;
    const body = `
      Alert: ${alert.name}
      Severity: ${alert.severity.toUpperCase()}
      Description: ${alert.description}
      Timestamp: ${alert.timestamp}
      
      Metrics:
      ${this.formatMetricsForEmail(alert.metrics)}
      
      --
      Nano-Banana Performance Monitor
    `;
    
    logger.info('Email alert would be sent:', { subject, recipients: channel.recipients });
  }

  /**
   * Send PagerDuty alert
   */
  async sendPagerDutyAlert(channel, alert) {
    const payload = {
      routing_key: channel.serviceKey,
      event_action: 'trigger',
      dedup_key: alert.ruleId,
      payload: {
        summary: alert.name,
        source: 'nano-banana-performance-monitor',
        severity: this.mapSeverityToPagerDuty(alert.severity),
        component: 'performance-monitor',
        group: 'infrastructure',
        class: 'performance',
        custom_details: {
          description: alert.description,
          metrics: alert.metrics,
          timestamp: alert.timestamp
        }
      }
    };
    
    await axios.post('https://events.pagerduty.com/v2/enqueue', payload, {
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  /**
   * Send webhook alert
   */
  async sendWebhookAlert(channel, alert) {
    await axios.post(channel.url, alert, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Nano-Banana-Performance-Monitor/1.0'
      }
    });
  }

  /**
   * Generate comprehensive performance report
   */
  async generatePerformanceReport() {
    try {
      const report = {
        timestamp: new Date().toISOString(),
        period: 'last_hour',
        summary: await this.getPerformanceSummary(),
        metrics: await this.getDetailedMetrics(),
        alerts: this.getRecentAlerts(3600000), // Last hour
        recommendations: await this.generateRecommendations()
      };
      
      // Send report to configured channels (if enabled)
      if (config.SEND_PERFORMANCE_REPORTS) {
        await this.sendPerformanceReport(report);
      }
      
      // Store report for historical analysis
      await this.storePerformanceReport(report);
      
    } catch (error) {
      logger.error('Performance report generation failed:', error);
    }
  }

  /**
   * Get performance summary
   */
  async getPerformanceSummary() {
    const performanceReport = performanceMonitor.getPerformanceReport();
    
    return {
      tryOnGeneration: {
        average: performanceReport.imageProcessing.avg,
        p95: performanceReport.imageProcessing.p95,
        target: this.thresholds.tryOnGeneration,
        status: performanceReport.imageProcessing.avg <= this.thresholds.tryOnGeneration ? 'good' : 'poor'
      },
      apiLatency: {
        average: performanceReport.latencies.avg,
        p95: performanceReport.latencies.p95,
        target: this.thresholds.apiResponse,
        status: performanceReport.latencies.avg <= this.thresholds.apiResponse ? 'good' : 'poor'
      },
      errorRate: {
        rate: performanceReport.errors.rate,
        target: this.thresholds.errorRate,
        status: performanceReport.errors.rate <= this.thresholds.errorRate ? 'good' : 'poor'
      },
      cachePerformance: {
        hitRate: performanceReport.cache.hitRate,
        target: this.thresholds.cacheHitRate,
        status: performanceReport.cache.hitRate >= this.thresholds.cacheHitRate ? 'good' : 'poor'
      }
    };
  }

  /**
   * Generate performance recommendations
   */
  async generateRecommendations() {
    const recommendations = [];
    const performanceReport = performanceMonitor.getPerformanceReport();
    
    // Check try-on generation performance
    if (performanceReport.imageProcessing.avg > this.thresholds.tryOnGeneration) {
      recommendations.push({
        priority: 'high',
        category: 'try-on-generation',
        issue: 'Slow try-on generation',
        recommendation: 'Optimize AI model inference, implement better caching, or scale processing resources',
        impact: 'User experience, conversion rates'
      });
    }
    
    // Check API latency
    if (performanceReport.latencies.avg > this.thresholds.apiResponse) {
      recommendations.push({
        priority: 'medium',
        category: 'api-performance',
        issue: 'High API latency',
        recommendation: 'Optimize database queries, implement response caching, or add CDN',
        impact: 'User experience, mobile app responsiveness'
      });
    }
    
    // Check cache hit rate
    if (performanceReport.cache.hitRate < this.thresholds.cacheHitRate) {
      recommendations.push({
        priority: 'medium',
        category: 'caching',
        issue: 'Low cache hit rate',
        recommendation: 'Review cache TTL settings, implement predictive caching, or optimize cache keys',
        impact: 'Performance, cost optimization'
      });
    }
    
    return recommendations;
  }

  /**
   * Utility functions for alert formatting
   */
  getSeverityColor(severity) {
    const colors = {
      low: 'good',
      medium: 'warning', 
      high: 'danger',
      critical: 'danger'
    };
    return colors[severity] || 'good';
  }
  
  getSeverityColorHex(severity) {
    const colors = {
      low: '#36a64f',
      medium: '#ff9500',
      high: '#ff0000',
      critical: '#8b0000'
    };
    return colors[severity] || '#36a64f';
  }
  
  getSeverityEmoji(severity) {
    const emojis = {
      low: '🟡',
      medium: '🟠',
      high: '🔴',
      critical: '🚨'
    };
    return emojis[severity] || '🟡';
  }
  
  formatMetricsForSlack(metrics) {
    return Object.entries(metrics)
      .filter(([key, value]) => typeof value === 'number')
      .map(([key, value]) => `${key}: ${value.toFixed(2)}`)
      .join('\n');
  }
  
  formatMetricsForDiscord(metrics) {
    return Object.entries(metrics)
      .filter(([key, value]) => typeof value === 'number')
      .map(([key, value]) => `**${key}**: ${value.toFixed(2)}`)
      .join('\n');
  }
  
  formatMetricsForEmail(metrics) {
    return Object.entries(metrics)
      .filter(([key, value]) => typeof value === 'number')
      .map(([key, value]) => `  ${key}: ${value.toFixed(2)}`)
      .join('\n');
  }
  
  mapSeverityToPagerDuty(severity) {
    const mapping = {
      low: 'info',
      medium: 'warning',
      high: 'error',
      critical: 'critical'
    };
    return mapping[severity] || 'info';
  }

  /**
   * Helper methods for metrics collection
   */
  async getDatabaseLatency() {
    // Would integrate with database optimizer
    return 25; // Placeholder
  }
  
  async getImageLoadTime() {
    // Would measure actual image load times
    return 300; // Placeholder
  }
  
  async getNetworkLatency() {
    // Would measure network latency to various endpoints
    return 150; // Placeholder
  }
  
  async checkServicesHealth() {
    // Would check health of critical services
    return true; // Placeholder
  }
  
  async getImageProcessingFailureRate() {
    // Would calculate image processing failure rate
    return 2; // Placeholder
  }
  
  getRecentAlerts(timeWindow) {
    const cutoff = Date.now() - timeWindow;
    return this.alertHistory.filter(alert => 
      new Date(alert.timestamp).getTime() > cutoff
    );
  }
  
  cleanupOldAlerts() {
    const oneWeekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    this.alertHistory = this.alertHistory.filter(alert => 
      new Date(alert.timestamp).getTime() > oneWeekAgo
    );
  }

  /**
   * API methods for external access
   */
  async acknowledgeAlert(alertId) {
    const alert = this.alertHistory.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedAt = new Date().toISOString();
      return { success: true, alert };
    }
    return { success: false, error: 'Alert not found' };
  }
  
  getAlertHistory(limit = 100) {
    return this.alertHistory
      .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
      .slice(0, limit);
  }
  
  getCurrentStatus() {
    const recentAlerts = this.getRecentAlerts(3600000); // Last hour
    const criticalAlerts = recentAlerts.filter(a => a.severity === 'critical');
    const highAlerts = recentAlerts.filter(a => a.severity === 'high');
    
    return {
      status: criticalAlerts.length > 0 ? 'critical' : 
              highAlerts.length > 0 ? 'degraded' : 'healthy',
      alertCounts: {
        critical: criticalAlerts.length,
        high: highAlerts.filter(a => a.severity === 'high').length,
        medium: recentAlerts.filter(a => a.severity === 'medium').length,
        low: recentAlerts.filter(a => a.severity === 'low').length
      },
      lastAlert: recentAlerts[0] || null,
      activeChannels: Array.from(this.alertChannels.keys()),
      activeRules: Array.from(this.alertRules.keys())
    };
  }

  /**
   * Health check
   */
  async healthCheck() {
    try {
      const status = this.getCurrentStatus();
      
      return {
        status: 'healthy',
        service: 'alerting',
        channels: Array.from(this.alertChannels.keys()),
        rules: Array.from(this.alertRules.keys()),
        recentAlerts: this.getRecentAlerts(3600000).length,
        systemStatus: status
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }
}

module.exports = new AlertingService();
