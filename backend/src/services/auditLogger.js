const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const crypto = require('crypto');
const geoip = require('geoip-lite');
const config = require('../config/environment');
const tracingService = require('./tracing');

/**
 * Enterprise-grade Audit Logging and Analytics Service
 * Comprehensive activity tracking with compliance, security monitoring, and business intelligence
 */
class AuditLoggingService {
  constructor() {
    this.auditLogger = null;
    this.securityLogger = null;
    this.analyticsLogger = null;
    this.complianceLogger = null;
    
    // Event categories
    this.eventCategories = {
      AUTHENTICATION: 'auth',
      AUTHORIZATION: 'authz',
      DATA_ACCESS: 'data_access',
      DATA_MODIFICATION: 'data_modification',
      SECURITY: 'security',
      SYSTEM: 'system',
      BUSINESS: 'business',
      COMPLIANCE: 'compliance',
      PERFORMANCE: 'performance',
      ERROR: 'error'
    };
    
    // Risk levels
    this.riskLevels = {
      NONE: 'none',
      LOW: 'low',
      MEDIUM: 'medium',
      HIGH: 'high',
      CRITICAL: 'critical'
    };
    
    // Compliance frameworks
    this.complianceFrameworks = {
      GDPR: 'gdpr',
      CCPA: 'ccpa',
      SOX: 'sox',
      HIPAA: 'hipaa',
      PCI_DSS: 'pci_dss'
    };
    
    // Analytics cache for real-time insights
    this.analyticsCache = new Map();
    this.securityIncidents = new Map();
    this.userActivities = new Map();
    
    this.initialize();
  }

  /**
   * Initialize audit logging with multiple specialized loggers
   */
  initialize() {
    // Create base log format
    const baseFormat = winston.format.combine(
      winston.format.timestamp(),
      winston.format.errors({ stack: true }),
      winston.format.json(),
      winston.format.printf(info => {
        return JSON.stringify({
          ...info,
          service: 'nano-banana-api',
          environment: config.NODE_ENV,
          version: '1.0.0'
        });
      })
    );

    // Audit Logger - Complete activity trail
    this.auditLogger = winston.createLogger({
      format: baseFormat,
      transports: [
        new DailyRotateFile({
          filename: './logs/audit/audit-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          maxSize: '100m',
          maxFiles: '90d',
          level: 'info',
          handleExceptions: false
        }),
        new DailyRotateFile({
          filename: './logs/audit/audit-errors-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          maxSize: '50m',
          maxFiles: '90d',
          level: 'error'
        })
      ]
    });

    // Security Logger - Security events and threats
    this.securityLogger = winston.createLogger({
      format: baseFormat,
      transports: [
        new DailyRotateFile({
          filename: './logs/security/security-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          maxSize: '100m',
          maxFiles: '365d',
          level: 'info'
        }),
        new DailyRotateFile({
          filename: './logs/security/security-alerts-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          maxSize: '50m',
          maxFiles: '365d',
          level: 'warn'
        })
      ]
    });

    // Analytics Logger - Business metrics and insights
    this.analyticsLogger = winston.createLogger({
      format: baseFormat,
      transports: [
        new DailyRotateFile({
          filename: './logs/analytics/analytics-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          maxSize: '200m',
          maxFiles: '180d',
          level: 'info'
        })
      ]
    });

    // Compliance Logger - Regulatory compliance events
    this.complianceLogger = winston.createLogger({
      format: baseFormat,
      transports: [
        new DailyRotateFile({
          filename: './logs/compliance/compliance-%DATE%.log',
          datePattern: 'YYYY-MM-DD',
          maxSize: '50m',
          maxFiles: '2555d', // 7 years retention for compliance
          level: 'info'
        })
      ]
    });

    // Add console output in development
    if (config.NODE_ENV === 'development') {
      const consoleFormat = winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      );

      [this.auditLogger, this.securityLogger, this.analyticsLogger, this.complianceLogger].forEach(logger => {
        logger.add(new winston.transports.Console({
          format: consoleFormat,
          level: 'debug'
        }));
      });
    }
  }

  /**
   * Log authentication events
   */
  logAuthentication(event, details = {}) {
    const auditEvent = this.createBaseEvent('authentication', event, details);
    
    auditEvent.category = this.eventCategories.AUTHENTICATION;
    auditEvent.authentication = {
      method: details.method || 'unknown',
      success: details.success || false,
      failure_reason: details.failure_reason,
      multi_factor: details.multi_factor || false,
      session_id: details.session_id,
      token_type: details.token_type,
      expires_at: details.expires_at
    };

    // Risk assessment
    auditEvent.risk_level = this.assessAuthenticationRisk(details);
    
    // Geographic analysis
    if (details.ip) {
      auditEvent.location = this.getLocationFromIP(details.ip);
    }

    this.auditLogger.info('Authentication event', auditEvent);
    
    // Security monitoring
    if (!details.success || auditEvent.risk_level === this.riskLevels.HIGH) {
      this.logSecurityEvent('authentication_anomaly', auditEvent);
    }

    // Analytics
    this.updateAuthenticationMetrics(auditEvent);
    
    // Compliance
    if (details.user_id) {
      this.logComplianceEvent('user_authentication', {
        user_id: details.user_id,
        timestamp: auditEvent.timestamp,
        success: details.success,
        ip_address: details.ip,
        user_agent: details.user_agent
      });
    }
  }

  /**
   * Log authorization events
   */
  logAuthorization(event, details = {}) {
    const auditEvent = this.createBaseEvent('authorization', event, details);
    
    auditEvent.category = this.eventCategories.AUTHORIZATION;
    auditEvent.authorization = {
      resource: details.resource,
      action: details.action,
      granted: details.granted || false,
      permission: details.permission,
      role: details.role,
      policy_id: details.policy_id,
      denial_reason: details.denial_reason
    };

    auditEvent.risk_level = details.granted ? this.riskLevels.LOW : this.riskLevels.MEDIUM;

    this.auditLogger.info('Authorization event', auditEvent);
    
    // Log access denials as security events
    if (!details.granted) {
      this.logSecurityEvent('access_denied', auditEvent);
    }

    this.updateAuthorizationMetrics(auditEvent);
  }

  /**
   * Log data access events
   */
  logDataAccess(event, details = {}) {
    const auditEvent = this.createBaseEvent('data_access', event, details);
    
    auditEvent.category = this.eventCategories.DATA_ACCESS;
    auditEvent.data_access = {
      entity_type: details.entity_type,
      entity_id: details.entity_id,
      fields_accessed: details.fields_accessed,
      query_type: details.query_type,
      record_count: details.record_count,
      sensitive_data: details.sensitive_data || false,
      data_classification: details.data_classification,
      purpose: details.purpose
    };

    // Higher risk for sensitive data access
    auditEvent.risk_level = details.sensitive_data ? this.riskLevels.MEDIUM : this.riskLevels.LOW;

    this.auditLogger.info('Data access event', auditEvent);

    // Compliance logging for personal data access
    if (details.sensitive_data || details.data_classification === 'personal') {
      this.logComplianceEvent('personal_data_access', {
        user_id: auditEvent.user_id,
        entity_type: details.entity_type,
        entity_id: details.entity_id,
        purpose: details.purpose,
        legal_basis: details.legal_basis,
        timestamp: auditEvent.timestamp
      });
    }

    this.updateDataAccessMetrics(auditEvent);
  }

  /**
   * Log data modification events
   */
  logDataModification(event, details = {}) {
    const auditEvent = this.createBaseEvent('data_modification', event, details);
    
    auditEvent.category = this.eventCategories.DATA_MODIFICATION;
    auditEvent.data_modification = {
      entity_type: details.entity_type,
      entity_id: details.entity_id,
      operation: details.operation, // create, update, delete
      fields_modified: details.fields_modified,
      old_values: details.old_values,
      new_values: details.new_values,
      change_reason: details.change_reason,
      bulk_operation: details.bulk_operation || false,
      records_affected: details.records_affected || 1
    };

    // Higher risk for bulk operations or deletions
    if (details.operation === 'delete' || details.bulk_operation) {
      auditEvent.risk_level = this.riskLevels.HIGH;
    } else {
      auditEvent.risk_level = this.riskLevels.MEDIUM;
    }

    this.auditLogger.info('Data modification event', auditEvent);

    // Security monitoring for high-risk modifications
    if (auditEvent.risk_level === this.riskLevels.HIGH) {
      this.logSecurityEvent('high_risk_data_modification', auditEvent);
    }

    this.updateDataModificationMetrics(auditEvent);
  }

  /**
   * Log security events
   */
  logSecurityEvent(event, details = {}) {
    const securityEvent = this.createBaseEvent('security', event, details);
    
    securityEvent.category = this.eventCategories.SECURITY;
    securityEvent.security = {
      threat_type: details.threat_type,
      severity: details.severity || 'medium',
      attack_vector: details.attack_vector,
      indicators: details.indicators || [],
      automated_response: details.automated_response,
      investigation_required: details.investigation_required || false
    };

    securityEvent.risk_level = this.riskLevels.HIGH;

    this.securityLogger.warn('Security event', securityEvent);
    
    // Track security incidents
    this.trackSecurityIncident(securityEvent);
    
    // Real-time alerting for critical security events
    if (details.severity === 'critical') {
      this.triggerSecurityAlert(securityEvent);
    }
  }

  /**
   * Log business events for analytics
   */
  logBusinessEvent(event, details = {}) {
    const businessEvent = this.createBaseEvent('business', event, details);
    
    businessEvent.category = this.eventCategories.BUSINESS;
    businessEvent.business = {
      event_type: details.event_type,
      value: details.value,
      currency: details.currency,
      quantity: details.quantity,
      product_id: details.product_id,
      campaign_id: details.campaign_id,
      conversion_funnel_step: details.conversion_funnel_step,
      customer_segment: details.customer_segment,
      revenue_impact: details.revenue_impact
    };

    businessEvent.risk_level = this.riskLevels.NONE;

    this.analyticsLogger.info('Business event', businessEvent);
    
    this.updateBusinessMetrics(businessEvent);
  }

  /**
   * Log system events
   */
  logSystemEvent(event, details = {}) {
    const systemEvent = this.createBaseEvent('system', event, details);
    
    systemEvent.category = this.eventCategories.SYSTEM;
    systemEvent.system = {
      component: details.component,
      action: details.action,
      status: details.status,
      performance_metrics: details.performance_metrics,
      resource_usage: details.resource_usage,
      configuration_change: details.configuration_change
    };

    systemEvent.risk_level = details.status === 'error' ? this.riskLevels.MEDIUM : this.riskLevels.LOW;

    this.auditLogger.info('System event', systemEvent);
  }

  /**
   * Log compliance events
   */
  logComplianceEvent(event, details = {}, frameworks = []) {
    const complianceEvent = this.createBaseEvent('compliance', event, details);
    
    complianceEvent.category = this.eventCategories.COMPLIANCE;
    complianceEvent.compliance = {
      frameworks: frameworks.length > 0 ? frameworks : [this.complianceFrameworks.GDPR],
      regulation_reference: details.regulation_reference,
      data_subject: details.data_subject || details.user_id,
      legal_basis: details.legal_basis,
      retention_period: details.retention_period,
      consent_status: details.consent_status,
      privacy_notice: details.privacy_notice
    };

    complianceEvent.risk_level = this.riskLevels.LOW;

    this.complianceLogger.info('Compliance event', complianceEvent);
  }

  /**
   * Create base audit event structure
   */
  createBaseEvent(domain, event, details = {}) {
    const eventId = this.generateEventId();
    
    return {
      event_id: eventId,
      domain,
      event,
      timestamp: new Date().toISOString(),
      user_id: details.user_id,
      session_id: details.session_id,
      correlation_id: details.correlation_id,
      trace_id: tracingService.getCurrentContext()?.traceId,
      request_id: details.request_id,
      ip_address: details.ip,
      user_agent: details.user_agent,
      source: {
        service: 'nano-banana-api',
        version: '1.0.0',
        environment: config.NODE_ENV,
        instance: process.env.HOSTNAME || 'local'
      },
      metadata: details.metadata || {}
    };
  }

  /**
   * Assess authentication risk
   */
  assessAuthenticationRisk(details) {
    let riskScore = 0;
    
    // Failed authentication
    if (!details.success) riskScore += 2;
    
    // No MFA
    if (!details.multi_factor) riskScore += 1;
    
    // Unusual location (implement geo-IP checking)
    if (details.ip && this.isUnusualLocation(details.user_id, details.ip)) {
      riskScore += 2;
    }
    
    // Unusual user agent
    if (this.isUnusualUserAgent(details.user_id, details.user_agent)) {
      riskScore += 1;
    }
    
    // Time-based anomalies
    if (this.isUnusualTime(details.user_id)) {
      riskScore += 1;
    }
    
    if (riskScore >= 4) return this.riskLevels.CRITICAL;
    if (riskScore >= 3) return this.riskLevels.HIGH;
    if (riskScore >= 2) return this.riskLevels.MEDIUM;
    if (riskScore >= 1) return this.riskLevels.LOW;
    return this.riskLevels.NONE;
  }

  /**
   * Get location from IP address
   */
  getLocationFromIP(ip) {
    try {
      const geo = geoip.lookup(ip);
      return geo ? {
        country: geo.country,
        region: geo.region,
        city: geo.city,
        timezone: geo.timezone,
        coordinates: [geo.ll[1], geo.ll[0]] // [longitude, latitude]
      } : null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Track security incidents for pattern analysis
   */
  trackSecurityIncident(securityEvent) {
    const key = `${securityEvent.user_id || 'unknown'}:${securityEvent.ip_address || 'unknown'}`;
    const incidents = this.securityIncidents.get(key) || [];
    
    incidents.push({
      timestamp: securityEvent.timestamp,
      event: securityEvent.event,
      severity: securityEvent.security.severity
    });
    
    // Keep only last 24 hours
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const recentIncidents = incidents.filter(incident => incident.timestamp > oneDayAgo);
    
    this.securityIncidents.set(key, recentIncidents);
    
    // Alert on repeated incidents
    if (recentIncidents.length >= 5) {
      this.triggerSecurityAlert({
        ...securityEvent,
        security: {
          ...securityEvent.security,
          severity: 'critical',
          threat_type: 'repeated_security_incidents',
          indicators: [`${recentIncidents.length} incidents in 24 hours`]
        }
      });
    }
  }

  /**
   * Trigger real-time security alert
   */
  triggerSecurityAlert(securityEvent) {
    // In a real implementation, this would integrate with alerting systems
    // like PagerDuty, Slack, email notifications, etc.
    console.error('🚨 CRITICAL SECURITY ALERT:', {
      event_id: securityEvent.event_id,
      event: securityEvent.event,
      severity: securityEvent.security.severity,
      user_id: securityEvent.user_id,
      ip_address: securityEvent.ip_address,
      timestamp: securityEvent.timestamp
    });
  }

  /**
   * Update various metrics for analytics
   */
  updateAuthenticationMetrics(event) {
    const key = `auth:${new Date().toDateString()}`;
    const metrics = this.analyticsCache.get(key) || { total: 0, successful: 0, failed: 0, mfa: 0 };
    
    metrics.total++;
    if (event.authentication.success) metrics.successful++;
    else metrics.failed++;
    if (event.authentication.multi_factor) metrics.mfa++;
    
    this.analyticsCache.set(key, metrics);
  }

  updateAuthorizationMetrics(event) {
    const key = `authz:${new Date().toDateString()}`;
    const metrics = this.analyticsCache.get(key) || { total: 0, granted: 0, denied: 0 };
    
    metrics.total++;
    if (event.authorization.granted) metrics.granted++;
    else metrics.denied++;
    
    this.analyticsCache.set(key, metrics);
  }

  updateDataAccessMetrics(event) {
    const key = `data_access:${new Date().toDateString()}`;
    const metrics = this.analyticsCache.get(key) || { total: 0, sensitive: 0, records: 0 };
    
    metrics.total++;
    if (event.data_access.sensitive_data) metrics.sensitive++;
    metrics.records += event.data_access.record_count || 1;
    
    this.analyticsCache.set(key, metrics);
  }

  updateDataModificationMetrics(event) {
    const key = `data_mod:${new Date().toDateString()}`;
    const metrics = this.analyticsCache.get(key) || { 
      total: 0, creates: 0, updates: 0, deletes: 0, bulk: 0 
    };
    
    metrics.total++;
    if (event.data_modification.operation === 'create') metrics.creates++;
    else if (event.data_modification.operation === 'update') metrics.updates++;
    else if (event.data_modification.operation === 'delete') metrics.deletes++;
    if (event.data_modification.bulk_operation) metrics.bulk++;
    
    this.analyticsCache.set(key, metrics);
  }

  updateBusinessMetrics(event) {
    const key = `business:${new Date().toDateString()}`;
    const metrics = this.analyticsCache.get(key) || { 
      events: 0, revenue: 0, conversions: 0 
    };
    
    metrics.events++;
    if (event.business.revenue_impact) metrics.revenue += event.business.revenue_impact;
    if (event.business.conversion_funnel_step === 'complete') metrics.conversions++;
    
    this.analyticsCache.set(key, metrics);
  }

  /**
   * Get analytics dashboard data
   */
  getAnalyticsDashboard(days = 7) {
    const dashboard = {
      overview: {
        total_events: 0,
        security_incidents: this.securityIncidents.size,
        compliance_events: 0
      },
      authentication: {
        daily_metrics: [],
        success_rate: 0,
        mfa_adoption: 0
      },
      authorization: {
        daily_metrics: [],
        access_patterns: {}
      },
      data_access: {
        daily_metrics: [],
        sensitive_access_trend: [],
        top_accessed_entities: []
      },
      security: {
        threat_levels: {},
        incident_trends: [],
        geographic_analysis: {}
      },
      business: {
        daily_revenue: [],
        conversion_metrics: [],
        user_engagement: {}
      }
    };

    // Process cached metrics
    for (const [key, metrics] of this.analyticsCache.entries()) {
      const [type, date] = key.split(':');
      
      switch (type) {
        case 'auth':
          dashboard.authentication.daily_metrics.push({ date, ...metrics });
          break;
        case 'authz':
          dashboard.authorization.daily_metrics.push({ date, ...metrics });
          break;
        case 'data_access':
          dashboard.data_access.daily_metrics.push({ date, ...metrics });
          break;
        case 'business':
          dashboard.business.daily_revenue.push({ date, revenue: metrics.revenue });
          break;
      }
    }

    return dashboard;
  }

  /**
   * Generate unique event ID
   */
  generateEventId() {
    return crypto.randomBytes(16).toString('hex');
  }

  /**
   * Middleware for automatic audit logging
   */
  getMiddleware() {
    return (req, res, next) => {
      // Capture request start time
      req.auditStartTime = Date.now();
      
      // Extract common audit information
      req.auditInfo = {
        user_id: req.user?.id,
        session_id: req.sessionID,
        ip: req.ip,
        user_agent: req.get('User-Agent'),
        request_id: req.headers['x-request-id'] || crypto.randomBytes(8).toString('hex'),
        correlation_id: req.headers['x-correlation-id']
      };

      // Override response methods to capture response data
      const originalJson = res.json;
      const originalSend = res.send;
      
      res.json = function(data) {
        req.auditResponseData = data;
        return originalJson.call(this, data);
      };
      
      res.send = function(data) {
        if (typeof data === 'object') {
          req.auditResponseData = data;
        }
        return originalSend.call(this, data);
      };

      // Log request completion
      res.on('finish', () => {
        const duration = Date.now() - req.auditStartTime;
        
        // Log API access
        this.logDataAccess('api_request', {
          ...req.auditInfo,
          method: req.method,
          path: req.path,
          query: req.query,
          status_code: res.statusCode,
          response_time: duration,
          entity_type: 'api_endpoint',
          entity_id: `${req.method}:${req.path}`,
          record_count: Array.isArray(req.auditResponseData?.data) ? 
            req.auditResponseData.data.length : (req.auditResponseData ? 1 : 0)
        });

        // Log security events for failed requests
        if (res.statusCode >= 400) {
          this.logSecurityEvent('api_error', {
            ...req.auditInfo,
            threat_type: res.statusCode === 401 ? 'unauthorized_access' : 'api_error',
            severity: res.statusCode >= 500 ? 'high' : 'medium',
            indicators: [`${res.statusCode} ${req.method} ${req.path}`]
          });
        }
      });

      next();
    };
  }

  /**
   * Helper methods for risk assessment
   */
  isUnusualLocation(userId, ip) {
    // Implement location-based anomaly detection
    // This is a simplified version
    return false;
  }

  isUnusualUserAgent(userId, userAgent) {
    // Implement user agent anomaly detection
    return false;
  }

  isUnusualTime(userId) {
    // Implement time-based anomaly detection
    return false;
  }

  /**
   * Health check
   */
  healthCheck() {
    return {
      status: 'healthy',
      loggers: {
        audit: this.auditLogger ? 'active' : 'inactive',
        security: this.securityLogger ? 'active' : 'inactive',
        analytics: this.analyticsLogger ? 'active' : 'inactive',
        compliance: this.complianceLogger ? 'active' : 'inactive'
      },
      metrics: {
        cached_analytics: this.analyticsCache.size,
        security_incidents: this.securityIncidents.size,
        user_activities: this.userActivities.size
      }
    };
  }

  /**
   * Graceful shutdown
   */
  async shutdown() {
    try {
      // Close all loggers
      await Promise.all([
        this.auditLogger?.close(),
        this.securityLogger?.close(),
        this.analyticsLogger?.close(),
        this.complianceLogger?.close()
      ].filter(Boolean));
      
      // Clear caches
      this.analyticsCache.clear();
      this.securityIncidents.clear();
      this.userActivities.clear();
    } catch (error) {
      console.error('Error during audit logger shutdown:', error);
    }
  }
}

// Export singleton instance
const auditLoggingService = new AuditLoggingService();

module.exports = auditLoggingService;