#!/usr/bin/env node

/**
 * Security Validation Script
 * Validates all security configurations and credentials
 * 
 * Usage:
 * node src/scripts/validateSecurity.js [environment]
 * 
 * Examples:
 * node src/scripts/validateSecurity.js development
 * node src/scripts/validateSecurity.js all
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class SecurityValidator {
  constructor() {
    this.issues = [];
    this.warnings = [];
    this.validations = 0;
    
    // Weak credential patterns to detect
    this.weakPatterns = [
      /dev(-|_)?jwt(-|_)?secret/i,
      /dev(-|_)?session(-|_)?secret/i,
      /change(-|_)?in(-|_)?production/i,
      /your(-|_)?.*(-|_)key/i,
      /your(-|_)?.*(-|_)secret/i,
      /placeholder/i,
      /insecure/i,
      /replace(-|_)?me/i,
      /todo/i,
      /fixme/i,
      /test(-|_)?key/i,
      /test(-|_)?secret/i,
      /example/i,
      /sample/i,
      /dummy/i,
      /fake/i
    ];
    
    // Required minimum lengths for secrets
    this.minLengths = {
      JWT_SECRET: 64,
      SESSION_SECRET: 64,
      ENCRYPTION_KEY: 64, // 32 bytes = 64 hex chars
      HMAC_KEY: 32,
      CSRF_SECRET: 32,
      API_KEY: 32,
      WEBHOOK_SECRET: 32
    };
  }

  /**
   * Add security issue
   */
  addIssue(severity, category, message, file = null, line = null) {
    const issue = {
      severity, // CRITICAL, HIGH, MEDIUM, LOW
      category,
      message,
      file,
      line,
      timestamp: new Date().toISOString()
    };
    
    if (severity === 'CRITICAL' || severity === 'HIGH') {
      this.issues.push(issue);
    } else {
      this.warnings.push(issue);
    }
  }

  /**
   * Validate environment file
   */
  validateEnvironmentFile(filePath) {
    if (!fs.existsSync(filePath)) {
      this.addIssue('HIGH', 'MISSING_FILE', `Environment file not found: ${filePath}`);
      return;
    }

    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split('\n');
    const fileName = path.basename(filePath);
    
    console.log(`🔍 Validating ${fileName}...`);

    lines.forEach((line, index) => {
      const lineNum = index + 1;
      
      // Skip comments and empty lines
      if (line.trim().startsWith('#') || !line.trim()) return;
      
      // Parse environment variable
      const match = line.match(/^([A-Z_]+)=(.*)$/);
      if (!match) return;
      
      const [, key, value] = match;
      this.validations++;
      
      // Validate specific credentials
      this.validateCredential(key, value, fileName, lineNum);
    });
  }

  /**
   * Validate specific credential
   */
  validateCredential(key, value, file, line) {
    // Check for weak patterns
    for (const pattern of this.weakPatterns) {
      if (pattern.test(value)) {
        this.addIssue('CRITICAL', 'WEAK_CREDENTIAL', 
          `Weak or placeholder credential detected: ${key}`, file, line);
        return;
      }
    }

    // Check minimum lengths
    if (this.minLengths[key]) {
      const minLength = this.minLengths[key];
      const actualLength = value.replace(/\$\{[^}]+\}/g, '').length; // Remove env var syntax
      
      if (actualLength < minLength && !value.includes('${') && !value.includes('PLACEHOLDER')) {
        this.addIssue('HIGH', 'SHORT_CREDENTIAL', 
          `${key} is too short (${actualLength} chars, minimum ${minLength})`, file, line);
      }
    }

    // JWT specific validations
    if (key === 'JWT_SECRET') {
      this.validateJWTSecret(value, file, line);
    }

    // Encryption key validations
    if (key === 'ENCRYPTION_KEY') {
      this.validateEncryptionKey(value, file, line);
    }

    // Check for common security antipatterns
    this.validateSecurityAntipatterns(key, value, file, line);
  }

  /**
   * Validate JWT secret strength
   */
  validateJWTSecret(value, file, line) {
    if (value.includes('${') || value.includes('PLACEHOLDER')) return;
    
    const requirements = [
      { test: /[a-z]/, message: 'Must contain lowercase letters' },
      { test: /[A-Z]/, message: 'Must contain uppercase letters' },
      { test: /[0-9]/, message: 'Must contain numbers' },
      { test: /[^a-zA-Z0-9]/, message: 'Must contain special characters' },
    ];

    requirements.forEach(req => {
      if (!req.test.test(value)) {
        this.addIssue('HIGH', 'JWT_WEAK_COMPLEXITY', 
          `JWT_SECRET complexity issue: ${req.message}`, file, line);
      }
    });
  }

  /**
   * Validate encryption key format
   */
  validateEncryptionKey(value, file, line) {
    if (value.includes('${') || value.includes('PLACEHOLDER')) return;
    
    // Should be 64 hex characters for AES-256
    if (!/^[a-fA-F0-9]{64}$/.test(value)) {
      this.addIssue('HIGH', 'INVALID_ENCRYPTION_KEY', 
        'ENCRYPTION_KEY must be exactly 64 hex characters (256-bit)', file, line);
    }
  }

  /**
   * Validate security antipatterns
   */
  validateSecurityAntipatterns(key, value, file, line) {
    // Check for hardcoded localhost in production
    if (file.includes('production') && value.includes('localhost')) {
      this.addIssue('HIGH', 'LOCALHOST_IN_PROD', 
        `Production environment contains localhost: ${key}`, file, line);
    }

    // Check for HTTP in production
    if (file.includes('production') && value.startsWith('http://')) {
      this.addIssue('HIGH', 'HTTP_IN_PROD', 
        `Production environment uses insecure HTTP: ${key}`, file, line);
    }

    // Check for debug mode in production
    if (file.includes('production') && key === 'DEBUG' && value === 'true') {
      this.addIssue('MEDIUM', 'DEBUG_IN_PROD', 
        'Debug mode enabled in production', file, line);
    }

    // Check for weak bcrypt rounds
    if (key === 'BCRYPT_ROUNDS') {
      const rounds = parseInt(value);
      if (rounds < 12) {
        this.addIssue('MEDIUM', 'WEAK_BCRYPT', 
          `Bcrypt rounds too low: ${rounds} (minimum 12 recommended)`, file, line);
      }
    }

    // Check for overly long JWT expiry
    if (key === 'JWT_EXPIRES_IN') {
      if (value.includes('d') && parseInt(value) > 1) {
        this.addIssue('MEDIUM', 'LONG_JWT_EXPIRY', 
          `JWT expiry too long: ${value} (recommend 15m-1h)`, file, line);
      }
    }
  }

  /**
   * Validate mobile configuration
   */
  validateMobileConfig() {
    console.log('🔍 Validating mobile configuration...');
    
    const mobileConfigPath = path.resolve(process.cwd(), '../mobile/src/config/environment.ts');
    if (!fs.existsSync(mobileConfigPath)) {
      this.addIssue('HIGH', 'MISSING_CONFIG', 'Mobile environment configuration not found');
      return;
    }

    const content = fs.readFileSync(mobileConfigPath, 'utf8');
    
    // Check for hardcoded credentials in mobile config
    if (content.includes('https://your-project.supabase.co')) {
      this.addIssue('CRITICAL', 'HARDCODED_MOBILE_CREDS', 
        'Mobile app contains hardcoded placeholder credentials');
    }

    // Check for proper error handling
    if (!content.includes('throw new Error')) {
      this.addIssue('MEDIUM', 'MISSING_VALIDATION', 
        'Mobile config lacks proper credential validation');
    }
  }

  /**
   * Validate gitignore files
   */
  validateGitignore() {
    console.log('🔍 Validating .gitignore files...');
    
    const gitignoreFiles = [
      path.resolve(process.cwd(), '../.gitignore'),
      path.resolve(process.cwd(), '../mobile/.gitignore'),
      path.resolve(process.cwd(), '.gitignore')
    ];

    gitignoreFiles.forEach(filePath => {
      if (!fs.existsSync(filePath)) {
        this.addIssue('HIGH', 'MISSING_GITIGNORE', `Missing .gitignore: ${filePath}`);
        return;
      }

      const content = fs.readFileSync(filePath, 'utf8');
      const requiredPatterns = ['.env', '.env.local', '.env.development', '.env.production'];
      
      requiredPatterns.forEach(pattern => {
        if (!content.includes(pattern)) {
          this.addIssue('HIGH', 'GITIGNORE_INCOMPLETE', 
            `${filePath} missing pattern: ${pattern}`);
        }
      });
    });
  }

  /**
   * Check for committed secrets
   */
  async checkCommittedSecrets() {
    console.log('🔍 Checking for committed secrets...');
    
    const envFiles = [
      '../.env.development',
      '../.env.staging', 
      '../.env.production',
      '../mobile/.env.development',
      '../mobile/.env.staging',
      '../mobile/.env.production'
    ];

    // Note: In a real implementation, we'd use git commands to check
    // if these files are tracked. For now, just warn if they exist.
    envFiles.forEach(file => {
      const fullPath = path.resolve(process.cwd(), file);
      if (fs.existsSync(fullPath)) {
        this.addIssue('CRITICAL', 'POTENTIAL_COMMITTED_SECRETS', 
          `Environment file exists and might be committed: ${file}`);
      }
    });
  }

  /**
   * Validate file permissions
   */
  validateFilePermissions() {
    console.log('🔍 Validating file permissions...');
    
    const envFiles = [
      '../.env.development',
      '../.env.staging', 
      '../.env.production'
    ];

    envFiles.forEach(file => {
      const fullPath = path.resolve(process.cwd(), file);
      if (fs.existsSync(fullPath)) {
        try {
          const stats = fs.statSync(fullPath);
          const permissions = (stats.mode & parseInt('777', 8)).toString(8);
          
          if (permissions !== '600') {
            this.addIssue('MEDIUM', 'INSECURE_PERMISSIONS', 
              `Environment file has insecure permissions: ${file} (${permissions}, should be 600)`);
          }
        } catch (error) {
          this.addIssue('LOW', 'PERMISSION_CHECK_FAILED', 
            `Could not check permissions for: ${file}`);
        }
      }
    });
  }

  /**
   * Validate all environments
   */
  validateAllEnvironments() {
    const environments = ['development', 'staging', 'production'];
    const basePaths = [
      path.resolve(process.cwd(), '..'),
      path.resolve(process.cwd(), '../mobile')
    ];

    basePaths.forEach(basePath => {
      environments.forEach(env => {
        const envFile = path.join(basePath, `.env.${env}`);
        this.validateEnvironmentFile(envFile);
      });
    });
  }

  /**
   * Generate security report
   */
  generateReport() {
    const report = {
      timestamp: new Date().toISOString(),
      summary: {
        totalValidations: this.validations,
        criticalIssues: this.issues.filter(i => i.severity === 'CRITICAL').length,
        highIssues: this.issues.filter(i => i.severity === 'HIGH').length,
        mediumIssues: this.issues.filter(i => i.severity === 'MEDIUM').length,
        lowIssues: this.warnings.filter(w => w.severity === 'LOW').length
      },
      issues: this.issues,
      warnings: this.warnings
    };

    return report;
  }

  /**
   * Print formatted report
   */
  printReport(report) {
    console.log('\n' + '='.repeat(60));
    console.log('🛡️  NANO-BANANA SECURITY VALIDATION REPORT');
    console.log('='.repeat(60));
    
    console.log(`\n📊 SUMMARY:`);
    console.log(`   Total Validations: ${report.summary.totalValidations}`);
    console.log(`   🔴 Critical Issues: ${report.summary.criticalIssues}`);
    console.log(`   🟠 High Issues: ${report.summary.highIssues}`);
    console.log(`   🟡 Medium Issues: ${report.summary.mediumIssues}`);
    console.log(`   🔵 Low Issues: ${report.summary.lowIssues}`);

    if (report.issues.length > 0) {
      console.log('\n🚨 SECURITY ISSUES:');
      report.issues.forEach((issue, index) => {
        const emoji = issue.severity === 'CRITICAL' ? '🔴' : '🟠';
        console.log(`\n${emoji} Issue #${index + 1} [${issue.severity}]`);
        console.log(`   Category: ${issue.category}`);
        console.log(`   Message: ${issue.message}`);
        if (issue.file) console.log(`   File: ${issue.file}:${issue.line}`);
      });
    }

    if (report.warnings.length > 0) {
      console.log('\n⚠️  WARNINGS:');
      report.warnings.forEach((warning, index) => {
        const emoji = warning.severity === 'MEDIUM' ? '🟡' : '🔵';
        console.log(`\n${emoji} Warning #${index + 1} [${warning.severity}]`);
        console.log(`   Category: ${warning.category}`);
        console.log(`   Message: ${warning.message}`);
        if (warning.file) console.log(`   File: ${warning.file}:${warning.line}`);
      });
    }

    console.log('\n' + '='.repeat(60));
    
    if (report.summary.criticalIssues > 0) {
      console.log('❌ SECURITY VALIDATION FAILED');
      console.log('🔧 Run: node src/scripts/generateSecrets.js [environment]');
      console.log('📖 See: backend/.env.example for guidance');
      return false;
    } else if (report.summary.highIssues > 0) {
      console.log('⚠️  SECURITY VALIDATION PASSED WITH WARNINGS');
      console.log('🔧 Address high-priority issues before production deployment');
      return true;
    } else {
      console.log('✅ SECURITY VALIDATION PASSED');
      console.log('🛡️  All security checks completed successfully');
      return true;
    }
  }

  /**
   * Run full security validation
   */
  async runValidation(environment = 'all') {
    console.log('🛡️  Starting Nano-Banana Security Validation...\n');

    if (environment === 'all') {
      this.validateAllEnvironments();
    } else {
      const envFile = path.resolve(process.cwd(), `../.env.${environment}`);
      this.validateEnvironmentFile(envFile);
      
      const mobileEnvFile = path.resolve(process.cwd(), `../mobile/.env.${environment}`);
      this.validateEnvironmentFile(mobileEnvFile);
    }

    this.validateMobileConfig();
    this.validateGitignore();
    await this.checkCommittedSecrets();
    this.validateFilePermissions();

    const report = this.generateReport();
    const passed = this.printReport(report);
    
    // Save report to file
    const reportPath = path.resolve(process.cwd(), 'security-validation-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n📄 Report saved to: ${reportPath}`);

    return passed;
  }
}

// CLI interface
if (require.main === module) {
  const validator = new SecurityValidator();
  const environment = process.argv[2] || 'all';
  
  validator.runValidation(environment).then(passed => {
    process.exit(passed ? 0 : 1);
  }).catch(error => {
    console.error('❌ Validation failed:', error.message);
    process.exit(1);
  });
}

module.exports = SecurityValidator;