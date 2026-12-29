const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');
const crypto = require('crypto');
const config = require('../config/environment');

/**
 * Security Audit Logger
 * Logs all security-related events for compliance and forensic analysis
 */
class SecurityAuditLogger {
  constructor() {
    this.initializeLogger();
    this.eventQueue = [];
    this.flushInterval = null;
    this.startFlushInterval();
  }

  initializeLogger() {
    // Security audit log format
    const auditFormat = winston.format.combine(
      winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
      winston.format.errors({ stack: true }),
      winston.format.json(),
      winston.format.printf(({ timestamp, level, message, ...meta }) => {
        const log = {
          timestamp,
          level,
          message,
          eventId: crypto.randomUUID(),
          ...meta
        };
        return JSON.stringify(log);
      })
    );

    // Daily rotating file transport for audit logs
    const logPath = (config.MONITORING && config.MONITORING.LOG_FILE_PATH) || './logs';
    const auditFileTransport = new DailyRotateFile({
      filename: path.join(logPath, 'security-audit-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '100m',
      maxFiles: '90d', // Keep 90 days of audit logs
      format: auditFormat
    });

    // Critical security events also go to a separate file
    const criticalFileTransport = new DailyRotateFile({
      filename: path.join(logPath, 'security-critical-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      zippedArchive: true,
      maxSize: '50m',
      maxFiles: '365d', // Keep 1 year of critical logs
      level: 'error',
      format: auditFormat
    });

    // Console transport for development
    const consoleTransport = new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      ),
      level: config.NODE_ENV === 'development' ? 'debug' : 'warn'
    });

    // Create the audit logger
    this.logger = winston.createLogger({
      level: 'info',
      transports: [
        auditFileTransport,
        criticalFileTransport,
        ...(config.NODE_ENV !== 'test' ? [consoleTransport] : [])
      ]
    });

    // Also send to Sentry if configured
    if (config.MONITORING && config.MONITORING.SENTRY_DSN) {
      const Sentry = require('@sentry/node');
      this.sentryEnabled = true;
    }
  }

  /**
   * Start the flush interval to batch write events
   */
  startFlushInterval() {
    this.flushInterval = setInterval(() => {
      this.flushEvents();
    }, 5000); // Flush every 5 seconds
    if (this.flushInterval && typeof this.flushInterval.unref === 'function') {
      this.flushInterval.unref();
    }
  }

  /**
   * Flush queued events to log
   */
  flushEvents() {
    if (this.eventQueue.length === 0) return;

    const events = [...this.eventQueue];
    this.eventQueue = [];

    events.forEach(event => {
      this.logger.log(event.level, event.message, event.meta);
    });
  }

  /**
   * Log authentication events
   */
  logAuth(event, meta = {}) {
    const authEvents = {
      LOGIN_SUCCESS: { level: 'info', message: 'User login successful' },
      LOGIN_FAILED: { level: 'warn', message: 'User login failed' },
      LOGOUT: { level: 'info', message: 'User logged out' },
      TOKEN_EXPIRED: { level: 'info', message: 'Authentication token expired' },
      TOKEN_INVALID: { level: 'warn', message: 'Invalid authentication token' },
      MFA_SUCCESS: { level: 'info', message: 'MFA verification successful' },
      MFA_FAILED: { level: 'warn', message: 'MFA verification failed' },
      PASSWORD_RESET_REQUEST: { level: 'info', message: 'Password reset requested' },
      PASSWORD_RESET_SUCCESS: { level: 'info', message: 'Password reset successful' },
      PASSWORD_CHANGE: { level: 'info', message: 'Password changed' },
      ACCOUNT_LOCKED: { level: 'error', message: 'Account locked due to multiple failed attempts' },
      SUSPICIOUS_LOGIN: { level: 'error', message: 'Suspicious login attempt detected' }
    };

    const eventConfig = authEvents[event] || { level: 'info', message: event };
    
    this.log(eventConfig.level, eventConfig.message, {
      category: 'AUTHENTICATION',
      event,
      ...this.sanitizeMeta(meta)
    });
  }

  /**
   * Log authorization events
   */
  logAuthz(event, meta = {}) {
    const authzEvents = {
      ACCESS_GRANTED: { level: 'info', message: 'Access granted to resource' },
      ACCESS_DENIED: { level: 'warn', message: 'Access denied to resource' },
      PRIVILEGE_ESCALATION: { level: 'error', message: 'Privilege escalation attempt' },
      ROLE_CHANGED: { level: 'info', message: 'User role changed' },
      PERMISSION_CHANGED: { level: 'info', message: 'User permissions changed' },
      UNAUTHORIZED_ACCESS: { level: 'error', message: 'Unauthorized access attempt' }
    };

    const eventConfig = authzEvents[event] || { level: 'info', message: event };
    
    this.log(eventConfig.level, eventConfig.message, {
      category: 'AUTHORIZATION',
      event,
      ...this.sanitizeMeta(meta)
    });
  }

  /**
   * Log data access events
   */
  logDataAccess(event, meta = {}) {
    const dataEvents = {
      READ: { level: 'info', message: 'Data read operation' },
      WRITE: { level: 'info', message: 'Data write operation' },
      DELETE: { level: 'warn', message: 'Data delete operation' },
      EXPORT: { level: 'warn', message: 'Data export operation' },
      BULK_OPERATION: { level: 'warn', message: 'Bulk data operation' },
      SENSITIVE_ACCESS: { level: 'warn', message: 'Sensitive data accessed' },
      PII_ACCESS: { level: 'warn', message: 'PII data accessed' },
      ENCRYPTION: { level: 'info', message: 'Data encrypted' },
      DECRYPTION: { level: 'info', message: 'Data decrypted' }
    };

    const eventConfig = dataEvents[event] || { level: 'info', message: event };
    
    this.log(eventConfig.level, eventConfig.message, {
      category: 'DATA_ACCESS',
      event,
      ...this.sanitizeMeta(meta)
    });
  }

  /**
   * Log security violations
   */
  logViolation(event, meta = {}) {
    const violationEvents = {
      RATE_LIMIT: { level: 'warn', message: 'Rate limit exceeded' },
      INJECTION_ATTEMPT: { level: 'error', message: 'Injection attack attempted' },
      XSS_ATTEMPT: { level: 'error', message: 'XSS attack attempted' },
      CSRF_ATTEMPT: { level: 'error', message: 'CSRF attack attempted' },
      PATH_TRAVERSAL: { level: 'error', message: 'Path traversal attempted' },
      MALWARE_DETECTED: { level: 'critical', message: 'Malware detected in upload' },
      BRUTE_FORCE: { level: 'error', message: 'Brute force attack detected' },
      SESSION_HIJACK: { level: 'critical', message: 'Session hijacking attempted' },
      INVALID_INPUT: { level: 'warn', message: 'Invalid input detected' },
      FILE_UPLOAD_VIOLATION: { level: 'warn', message: 'File upload policy violation' }
    };

    const eventConfig = violationEvents[event] || { level: 'error', message: event };
    
    this.log(eventConfig.level === 'critical' ? 'error' : eventConfig.level, eventConfig.message, {
      category: 'SECURITY_VIOLATION',
      event,
      severity: eventConfig.level,
      ...this.sanitizeMeta(meta)
    });

    // Alert on critical violations
    if (eventConfig.level === 'critical') {
      this.sendAlert(event, meta);
    }
  }

  /**
   * Log API events
   */
  logAPI(event, meta = {}) {
    const apiEvents = {
      REQUEST: { level: 'info', message: 'API request received' },
      RESPONSE: { level: 'info', message: 'API response sent' },
      ERROR: { level: 'error', message: 'API error occurred' },
      WEBHOOK: { level: 'info', message: 'Webhook received' },
      EXTERNAL_CALL: { level: 'info', message: 'External API call made' },
      API_KEY_CREATED: { level: 'info', message: 'API key created' },
      API_KEY_REVOKED: { level: 'warn', message: 'API key revoked' },
      API_KEY_INVALID: { level: 'warn', message: 'Invalid API key used' }
    };

    const eventConfig = apiEvents[event] || { level: 'info', message: event };
    
    this.log(eventConfig.level, eventConfig.message, {
      category: 'API',
      event,
      ...this.sanitizeMeta(meta)
    });
  }

  /**
   * Log system events
   */
  logSystem(event, meta = {}) {
    const systemEvents = {
      STARTUP: { level: 'info', message: 'System started' },
      SHUTDOWN: { level: 'info', message: 'System shutdown' },
      CONFIG_CHANGE: { level: 'warn', message: 'Configuration changed' },
      BACKUP_CREATED: { level: 'info', message: 'Backup created' },
      BACKUP_RESTORED: { level: 'warn', message: 'Backup restored' },
      MAINTENANCE_MODE: { level: 'info', message: 'Maintenance mode activated' },
      HIGH_MEMORY: { level: 'warn', message: 'High memory usage detected' },
      HIGH_CPU: { level: 'warn', message: 'High CPU usage detected' },
      DISK_SPACE_LOW: { level: 'error', message: 'Low disk space' },
      SERVICE_DOWN: { level: 'error', message: 'Service down' }
    };

    const eventConfig = systemEvents[event] || { level: 'info', message: event };
    
    this.log(eventConfig.level, eventConfig.message, {
      category: 'SYSTEM',
      event,
      ...this.sanitizeMeta(meta)
    });
  }

  /**
   * Log compliance events
   */
  logCompliance(event, meta = {}) {
    const complianceEvents = {
      GDPR_REQUEST: { level: 'info', message: 'GDPR data request received' },
      GDPR_DELETION: { level: 'warn', message: 'GDPR data deletion performed' },
      CONSENT_GRANTED: { level: 'info', message: 'User consent granted' },
      CONSENT_REVOKED: { level: 'info', message: 'User consent revoked' },
      AUDIT_PERFORMED: { level: 'info', message: 'Security audit performed' },
      POLICY_VIOLATION: { level: 'error', message: 'Compliance policy violation' },
      DATA_RETENTION: { level: 'info', message: 'Data retention policy applied' }
    };

    const eventConfig = complianceEvents[event] || { level: 'info', message: event };
    
    this.log(eventConfig.level, eventConfig.message, {
      category: 'COMPLIANCE',
      event,
      ...this.sanitizeMeta(meta)
    });
  }

  /**
   * Core logging method
   */
  log(level, message, meta = {}) {
    // Add context information
    const enrichedMeta = {
      ...meta,
      timestamp: new Date().toISOString(),
      environment: config.NODE_ENV,
      serverHost: process.env.HOSTNAME || 'unknown',
      processId: process.pid
    };

    // Queue the event for batch writing
    this.eventQueue.push({
      level,
      message,
      meta: enrichedMeta
    });

    // Immediately flush for critical events
    if (level === 'error' || meta.immediate) {
      this.flushEvents();
    }

    // Send to Sentry for errors
    if (this.sentryEnabled && level === 'error') {
      const Sentry = require('@sentry/node');
      Sentry.captureMessage(message, {
        level: 'error',
        extra: enrichedMeta
      });
    }
  }

  /**
   * Sanitize metadata to prevent log injection
   */
  sanitizeMeta(meta) {
    const sanitized = {};
    
    for (const [key, value] of Object.entries(meta)) {
      // Remove sensitive fields
      if (['password', 'token', 'secret', 'apiKey', 'creditCard'].includes(key)) {
        sanitized[key] = '[REDACTED]';
        continue;
      }

      // Sanitize string values
      if (typeof value === 'string') {
        // Remove control characters and limit length
        sanitized[key] = value
          .split('')
          .filter((char) => {
            const code = char.charCodeAt(0);
            return code > 31 && code !== 127;
          })
          .join('')
          .substring(0, 1000); // Limit to 1000 chars
      } else if (typeof value === 'object' && value !== null) {
        // Recursively sanitize objects
        sanitized[key] = this.sanitizeMeta(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Send alert for critical security events
   */
  async sendAlert(event, meta) {
    // Implementation would depend on alerting system (email, Slack, PagerDuty, etc.)
    console.error(`CRITICAL SECURITY ALERT: ${event}`, meta);
    
    // If email is configured, send alert
    if (config.EMAIL?.SMTP_HOST) {
      // Email implementation would go here
    }
  }

  /**
   * Generate audit report
   */
  async generateAuditReport(startDate, endDate, filters = {}) {
    // This would query the audit logs and generate a report
    // Implementation depends on log storage backend
    return {
      period: { startDate, endDate },
      filters,
      summary: {
        totalEvents: 0,
        byCategory: {},
        bySeverity: {},
        topUsers: [],
        topIPs: []
      },
      events: []
    };
  }

  /**
   * Search audit logs
   */
  async search(query, options = {}) {
    // Implementation would search through audit logs
    // This is a placeholder for the actual implementation
    return {
      query,
      results: [],
      total: 0
    };
  }

  /**
   * Close the logger
   */
  close() {
    if (this.flushInterval) {
      clearInterval(this.flushInterval);
    }
    this.flushEvents();
    this.logger.close();
  }
}

// Export singleton instance
module.exports = new SecurityAuditLogger();