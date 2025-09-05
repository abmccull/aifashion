const crypto = require('crypto');
const geoip = require('geoip-lite');
const { auditLogger } = require('./index');
const config = require('../config/environment');
const logger = require('../utils/logger');

/**
 * Advanced Threat Detection System
 * Real-time analysis of security threats with ML-powered detection
 */
class ThreatDetectionSystem {
  constructor() {
    this.suspiciousPatterns = new Map();
    this.ipReputationCache = new Map();
    this.behaviorProfiles = new Map();
    this.alertThresholds = {
      BRUTE_FORCE: 5,
      RATE_LIMIT_VIOLATIONS: 10,
      SUSPICIOUS_PATTERNS: 3,
      GEOLOCATION_ANOMALY: 1,
      TIME_BASED_ANOMALY: 1
    };
    this.knownMaliciousIPs = new Set();
    this.suspiciousUserAgents = new Set([
      'sqlmap',
      'nikto',
      'nmap',
      'gobuster',
      'dirbuster',
      'wpscan',
      'burpsuite',
      'owasp-zap'
    ]);
    this.initializeDetectionRules();
  }

  /**
   * Initialize threat detection rules
   */
  initializeDetectionRules() {
    this.detectionRules = {
      // SQL Injection patterns
      sqlInjection: [
        /(\bunion\b.*\bselect\b)|(\bselect\b.*\bunion\b)/i,
        /(\bor\b\s+\d+\s*=\s*\d+)|(\band\b\s+\d+\s*=\s*\d+)/i,
        /'(\s*or\s*'1'\s*=\s*'1)|('.*\s*or\s*.*')/i,
        /(\bdrop\b\s+\btable\b)|(\bdelete\b\s+\bfrom\b)|(\binsert\b\s+\binto\b)/i,
        /(\bexec\b\s*\()|(\bexecute\b\s*\()/i
      ],
      
      // XSS patterns
      xss: [
        /<script[^>]*>[\s\S]*?<\/script>/gi,
        /javascript:/i,
        /on\w+\s*=\s*["\'][^"\']*["\']?/i,
        /<iframe[^>]*>[\s\S]*?<\/iframe>/gi,
        /eval\s*\(/i
      ],
      
      // Path traversal patterns
      pathTraversal: [
        /\.\.\//g,
        /\.\.\\/g,
        /%2e%2e%2f/gi,
        /%2e%2e%5c/gi,
        /\.\.\%2f/gi
      ],
      
      // Command injection patterns
      commandInjection: [
        /;\s*(ls|cat|ps|wget|curl|nc|netcat)/i,
        /\|\s*(ls|cat|ps|wget|curl|nc|netcat)/i,
        /`[^`]*`/,
        /\$\([^)]*\)/
      ],
      
      // LDAP injection patterns
      ldapInjection: [
        /\*\)\(|\)\(/,
        /\(\|/,
        /\)&/
      ]
    };

    // Load known malicious IPs from threat intelligence feeds
    this.loadThreatIntelligence();
  }

  /**
   * Load threat intelligence data
   */
  async loadThreatIntelligence() {
    // In production, this would load from threat intelligence feeds
    // For now, we'll use a static list of known bad IPs
    const knownBadIPs = [
      '127.0.0.1', // Example - would be real malicious IPs
      '0.0.0.0'
    ];
    
    knownBadIPs.forEach(ip => this.knownMaliciousIPs.add(ip));
  }

  /**
   * Analyze incoming request for threats
   */
  async analyzeRequest(req) {
    const analysis = {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      path: req.path,
      method: req.method,
      timestamp: new Date().toISOString(),
      threats: [],
      riskScore: 0
    };

    try {
      // Check IP reputation
      await this.checkIPReputation(req.ip, analysis);
      
      // Analyze user agent
      this.analyzeUserAgent(req.get('User-Agent'), analysis);
      
      // Check for malicious patterns in request
      this.analyzeRequestPatterns(req, analysis);
      
      // Behavioral analysis
      await this.analyzeBehavior(req, analysis);
      
      // Geolocation analysis
      await this.analyzeGeolocation(req.ip, analysis);
      
      // Rate limiting analysis
      this.analyzeRatePatterns(req.ip, analysis);
      
      // Calculate final risk score
      this.calculateRiskScore(analysis);
      
      // Log and alert if threats detected
      if (analysis.threats.length > 0) {
        await this.handleThreatDetection(analysis);
      }
      
    } catch (error) {
      logger.error('Threat analysis error:', error);
    }

    return analysis;
  }

  /**
   * Check IP reputation against known threat sources
   */
  async checkIPReputation(ip, analysis) {
    // Check cache first
    if (this.ipReputationCache.has(ip)) {
      const cached = this.ipReputationCache.get(ip);
      if (Date.now() - cached.timestamp < 3600000) { // 1 hour cache
        if (cached.reputation === 'malicious') {
          analysis.threats.push({
            type: 'MALICIOUS_IP',
            severity: 'HIGH',
            details: `IP ${ip} is on malicious IP list`
          });
        }
        return;
      }
    }

    // Check against known malicious IPs
    if (this.knownMaliciousIPs.has(ip)) {
      analysis.threats.push({
        type: 'KNOWN_MALICIOUS_IP',
        severity: 'CRITICAL',
        details: `IP ${ip} is on known malicious IP list`
      });
    }

    // In production, query external threat intelligence APIs
    // For now, simulate reputation check
    const reputation = this.knownMaliciousIPs.has(ip) ? 'malicious' : 'clean';
    
    this.ipReputationCache.set(ip, {
      reputation,
      timestamp: Date.now()
    });
  }

  /**
   * Analyze user agent for suspicious patterns
   */
  analyzeUserAgent(userAgent, analysis) {
    if (!userAgent) {
      analysis.threats.push({
        type: 'MISSING_USER_AGENT',
        severity: 'MEDIUM',
        details: 'Request missing User-Agent header'
      });
      return;
    }

    // Check for suspicious user agents
    const lowerUA = userAgent.toLowerCase();
    for (const suspicious of this.suspiciousUserAgents) {
      if (lowerUA.includes(suspicious)) {
        analysis.threats.push({
          type: 'SUSPICIOUS_USER_AGENT',
          severity: 'HIGH',
          details: `Suspicious user agent detected: ${suspicious}`
        });
        break;
      }
    }

    // Check for automated tools patterns
    const automatedPatterns = [
      /bot|crawler|spider/i,
      /python|curl|wget/i,
      /postman|insomnia/i
    ];

    for (const pattern of automatedPatterns) {
      if (pattern.test(userAgent)) {
        analysis.threats.push({
          type: 'AUTOMATED_TOOL',
          severity: 'LOW',
          details: `Automated tool detected: ${userAgent}`
        });
        break;
      }
    }
  }

  /**
   * Analyze request for malicious patterns
   */
  analyzeRequestPatterns(req, analysis) {
    const inputs = [
      req.path,
      req.query ? JSON.stringify(req.query) : '',
      req.body ? JSON.stringify(req.body) : '',
      req.get('Referer') || '',
      req.get('Cookie') || ''
    ].join(' ');

    // Check each detection rule
    Object.entries(this.detectionRules).forEach(([attackType, patterns]) => {
      patterns.forEach(pattern => {
        if (pattern.test(inputs)) {
          analysis.threats.push({
            type: attackType.toUpperCase(),
            severity: this.getAttackSeverity(attackType),
            details: `${attackType} pattern detected in request`,
            pattern: pattern.toString()
          });
        }
      });
    });

    // Check for suspicious file uploads
    if (req.files || (req.body && typeof req.body === 'object')) {
      this.analyzeFileUploads(req, analysis);
    }
  }

  /**
   * Analyze file uploads for threats
   */
  analyzeFileUploads(req, analysis) {
    const dangerousExtensions = [
      '.php', '.asp', '.jsp', '.exe', '.bat', '.cmd',
      '.sh', '.ps1', '.vbs', '.jar', '.war'
    ];

    const files = req.files || [];
    files.forEach(file => {
      const ext = file.originalname ? file.originalname.toLowerCase().split('.').pop() : '';
      if (dangerousExtensions.includes('.' + ext)) {
        analysis.threats.push({
          type: 'DANGEROUS_FILE_UPLOAD',
          severity: 'HIGH',
          details: `Dangerous file extension detected: .${ext}`,
          filename: file.originalname
        });
      }
    });
  }

  /**
   * Behavioral analysis based on user patterns
   */
  async analyzeBehavior(req, analysis) {
    const userId = req.user?.id;
    const sessionKey = userId || req.ip;
    
    if (!this.behaviorProfiles.has(sessionKey)) {
      this.behaviorProfiles.set(sessionKey, {
        requests: [],
        lastSeen: Date.now(),
        geolocations: new Set(),
        userAgents: new Set(),
        suspiciousActions: 0
      });
    }

    const profile = this.behaviorProfiles.get(sessionKey);
    profile.lastSeen = Date.now();
    profile.userAgents.add(req.get('User-Agent'));

    // Add current request
    profile.requests.push({
      timestamp: Date.now(),
      path: req.path,
      method: req.method,
      ip: req.ip
    });

    // Keep only recent requests (last 1 hour)
    const oneHourAgo = Date.now() - 3600000;
    profile.requests = profile.requests.filter(r => r.timestamp > oneHourAgo);

    // Analyze patterns
    this.analyzeRequestFrequency(profile, analysis);
    this.analyzePathPatterns(profile, analysis);
    this.analyzeUserAgentSwitching(profile, analysis);
  }

  /**
   * Analyze request frequency for brute force attacks
   */
  analyzeRequestFrequency(profile, analysis) {
    const recentRequests = profile.requests.filter(
      r => Date.now() - r.timestamp < 300000 // Last 5 minutes
    );

    if (recentRequests.length > 50) {
      analysis.threats.push({
        type: 'HIGH_FREQUENCY_REQUESTS',
        severity: 'MEDIUM',
        details: `${recentRequests.length} requests in 5 minutes`
      });
    }

    // Check for authentication brute force
    const authRequests = recentRequests.filter(r => 
      r.path.includes('/auth') || r.path.includes('/login')
    );

    if (authRequests.length > this.alertThresholds.BRUTE_FORCE) {
      analysis.threats.push({
        type: 'BRUTE_FORCE_ATTACK',
        severity: 'HIGH',
        details: `${authRequests.length} authentication attempts in 5 minutes`
      });
    }
  }

  /**
   * Analyze path access patterns
   */
  analyzePathPatterns(profile, analysis) {
    const paths = profile.requests.map(r => r.path);
    const uniquePaths = new Set(paths);

    // Directory traversal pattern
    const traversalPaths = paths.filter(p => p.includes('../') || p.includes('..\\'));
    if (traversalPaths.length > 0) {
      analysis.threats.push({
        type: 'PATH_TRAVERSAL_PATTERN',
        severity: 'HIGH',
        details: `${traversalPaths.length} path traversal attempts detected`
      });
    }

    // Scanning behavior (accessing many different endpoints)
    if (uniquePaths.size > 20 && profile.requests.length > 30) {
      analysis.threats.push({
        type: 'SCANNING_BEHAVIOR',
        severity: 'MEDIUM',
        details: `Accessing ${uniquePaths.size} different endpoints`
      });
    }
  }

  /**
   * Analyze user agent switching behavior
   */
  analyzeUserAgentSwitching(profile, analysis) {
    if (profile.userAgents.size > 3) {
      analysis.threats.push({
        type: 'USER_AGENT_SWITCHING',
        severity: 'MEDIUM',
        details: `${profile.userAgents.size} different user agents used`
      });
    }
  }

  /**
   * Analyze geolocation patterns
   */
  async analyzeGeolocation(ip, analysis) {
    const geo = geoip.lookup(ip);
    if (!geo) return;

    const location = `${geo.country}-${geo.region}-${geo.city}`;
    
    // Check for impossible travel
    if (analysis.userId) {
      const profile = this.behaviorProfiles.get(analysis.userId);
      if (profile) {
        profile.geolocations.add(location);
        
        // If user has locations from multiple countries in short time
        if (profile.geolocations.size > 1) {
          const locations = Array.from(profile.geolocations);
          const countries = locations.map(l => l.split('-')[0]);
          const uniqueCountries = new Set(countries);
          
          if (uniqueCountries.size > 1) {
            analysis.threats.push({
              type: 'IMPOSSIBLE_TRAVEL',
              severity: 'HIGH',
              details: `Access from multiple countries: ${Array.from(uniqueCountries).join(', ')}`
            });
          }
        }
      }
    }

    // Check for access from high-risk countries
    const highRiskCountries = ['CN', 'RU', 'KP', 'IR']; // Example list
    if (highRiskCountries.includes(geo.country)) {
      analysis.threats.push({
        type: 'HIGH_RISK_GEOLOCATION',
        severity: 'MEDIUM',
        details: `Access from high-risk country: ${geo.country}`
      });
    }
  }

  /**
   * Analyze rate limiting patterns
   */
  analyzeRatePatterns(ip, analysis) {
    const key = `rate_${ip}`;
    if (!this.suspiciousPatterns.has(key)) {
      this.suspiciousPatterns.set(key, { count: 0, resetTime: Date.now() });
    }

    const rateData = this.suspiciousPatterns.get(key);
    
    // Reset counter every minute
    if (Date.now() - rateData.resetTime > 60000) {
      rateData.count = 0;
      rateData.resetTime = Date.now();
    }

    rateData.count++;

    if (rateData.count > 100) { // 100 requests per minute
      analysis.threats.push({
        type: 'RATE_LIMIT_VIOLATION',
        severity: 'HIGH',
        details: `${rateData.count} requests in 1 minute`
      });
    }
  }

  /**
   * Calculate overall risk score
   */
  calculateRiskScore(analysis) {
    const severityScores = {
      LOW: 1,
      MEDIUM: 3,
      HIGH: 7,
      CRITICAL: 10
    };

    analysis.riskScore = analysis.threats.reduce((total, threat) => {
      return total + (severityScores[threat.severity] || 1);
    }, 0);

    // Normalize score to 0-100 range
    analysis.riskScore = Math.min(analysis.riskScore * 2, 100);
  }

  /**
   * Get attack severity level
   */
  getAttackSeverity(attackType) {
    const severityMap = {
      sqlInjection: 'CRITICAL',
      xss: 'HIGH',
      pathTraversal: 'HIGH',
      commandInjection: 'CRITICAL',
      ldapInjection: 'HIGH'
    };

    return severityMap[attackType] || 'MEDIUM';
  }

  /**
   * Handle threat detection
   */
  async handleThreatDetection(analysis) {
    // Log the threat
    auditLogger.logViolation('THREAT_DETECTED', {
      ip: analysis.ip,
      userAgent: analysis.userAgent,
      path: analysis.path,
      method: analysis.method,
      threats: analysis.threats,
      riskScore: analysis.riskScore,
      immediate: analysis.riskScore > 70
    });

    // Automatic blocking for critical threats
    if (analysis.riskScore > 80) {
      await this.blockIP(analysis.ip, 'Automatic block due to critical threat detection');
    }

    // Alert security team for high-risk events
    if (analysis.riskScore > 60) {
      await this.sendSecurityAlert(analysis);
    }

    // Update suspicious patterns
    this.updateSuspiciousPatterns(analysis);
  }

  /**
   * Block IP address
   */
  async blockIP(ip, reason) {
    // Add to blocked IPs (in production, this would update firewall rules)
    this.knownMaliciousIPs.add(ip);
    
    logger.warn(`IP blocked automatically: ${ip} - ${reason}`);
    
    auditLogger.logSystem('IP_BLOCKED', {
      ip,
      reason,
      automatic: true
    });
  }

  /**
   * Send security alert
   */
  async sendSecurityAlert(analysis) {
    const alertData = {
      timestamp: new Date().toISOString(),
      ip: analysis.ip,
      userAgent: analysis.userAgent,
      path: analysis.path,
      method: analysis.method,
      riskScore: analysis.riskScore,
      threats: analysis.threats.map(t => ({
        type: t.type,
        severity: t.severity,
        details: t.details
      }))
    };

    // In production, send to security team via email/Slack/PagerDuty
    console.log('SECURITY ALERT:', JSON.stringify(alertData, null, 2));
    
    auditLogger.logSystem('SECURITY_ALERT_SENT', alertData);
  }

  /**
   * Update suspicious patterns
   */
  updateSuspiciousPatterns(analysis) {
    const key = `suspicious_${analysis.ip}`;
    if (!this.suspiciousPatterns.has(key)) {
      this.suspiciousPatterns.set(key, { count: 0, lastSeen: Date.now() });
    }

    const pattern = this.suspiciousPatterns.get(key);
    pattern.count += analysis.threats.length;
    pattern.lastSeen = Date.now();
  }

  /**
   * Get threat statistics
   */
  getStatistics() {
    return {
      knownMaliciousIPs: this.knownMaliciousIPs.size,
      behaviorProfiles: this.behaviorProfiles.size,
      suspiciousPatterns: this.suspiciousPatterns.size,
      cacheSize: this.ipReputationCache.size,
      detectionRules: Object.keys(this.detectionRules).length
    };
  }

  /**
   * Clean up old data
   */
  cleanup() {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours

    // Clean behavior profiles
    for (const [key, profile] of this.behaviorProfiles.entries()) {
      if (now - profile.lastSeen > maxAge) {
        this.behaviorProfiles.delete(key);
      }
    }

    // Clean suspicious patterns
    for (const [key, pattern] of this.suspiciousPatterns.entries()) {
      if (now - pattern.lastSeen > maxAge) {
        this.suspiciousPatterns.delete(key);
      }
    }

    // Clean IP reputation cache
    for (const [key, data] of this.ipReputationCache.entries()) {
      if (now - data.timestamp > 3600000) { // 1 hour
        this.ipReputationCache.delete(key);
      }
    }
  }
}

// Export singleton instance
module.exports = new ThreatDetectionSystem();