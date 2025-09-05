const validator = require('validator');
const xss = require('xss');
const DOMPurify = require('isomorphic-dompurify');
const auditLogger = require('./auditLogger');

/**
 * Comprehensive Input Validation and Sanitization
 * Prevents injection attacks and validates all user inputs
 */
class InputValidator {
  constructor() {
    // SQL injection patterns
    this.sqlPatterns = [
      /(\b(SELECT|INSERT|UPDATE|DELETE|DROP|UNION|CREATE|ALTER|EXEC|EXECUTE|SCRIPT|TRUNCATE)\b)/gi,
      /(--|\||;|\/\*|\*\/|xp_|sp_|0x)/gi,
      /(\bOR\b\s*\d+\s*=\s*\d+)/gi,
      /(\bAND\b\s*\d+\s*=\s*\d+)/gi,
      /(['"])\s*OR\s*\1\s*=\s*\1/gi
    ];

    // NoSQL injection patterns
    this.noSqlPatterns = [
      /(\$where|\$regex|\$ne|\$gt|\$lt|\$gte|\$lte|\$in|\$nin|\$exists)/gi,
      /({|}|\[|\])/g,
      /(\$\w+:)/gi
    ];

    // XSS patterns
    this.xssPatterns = [
      /<script[^>]*>.*?<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /<iframe/gi,
      /<embed/gi,
      /<object/gi,
      /eval\(/gi,
      /expression\(/gi
    ];

    // Path traversal patterns
    this.pathTraversalPatterns = [
      /\.\.\//g,
      /\.\.%2[fF]/g,
      /%2e%2e/gi,
      /\.\./g
    ];

    // Command injection patterns
    this.commandPatterns = [
      /([;&|`]|\$\(|\${)/g,
      /(>|<|>>|<<|\|)/g,
      /(\bsh\b|\bbash\b|\bcmd\b|\bpowershell\b)/gi
    ];

    // Configure XSS sanitizer
    this.xssOptions = {
      whiteList: {
        a: ['href', 'title', 'target'],
        b: [],
        i: [],
        em: [],
        strong: [],
        p: [],
        br: [],
        ul: [],
        ol: [],
        li: [],
        blockquote: [],
        code: [],
        pre: []
      },
      stripIgnoreTag: true,
      stripIgnoreTagBody: ['script', 'style'],
      onTagAttr: (tag, name, value) => {
        // Block javascript: and data: URLs
        if (name === 'href' || name === 'src') {
          if (value.match(/^(javascript|data):/i)) {
            return '';
          }
        }
      }
    };
  }

  /**
   * Main validation method
   */
  validate(input, type, options = {}) {
    const validators = {
      email: this.validateEmail.bind(this),
      url: this.validateURL.bind(this),
      phone: this.validatePhone.bind(this),
      username: this.validateUsername.bind(this),
      password: this.validatePassword.bind(this),
      text: this.validateText.bind(this),
      html: this.validateHTML.bind(this),
      json: this.validateJSON.bind(this),
      number: this.validateNumber.bind(this),
      date: this.validateDate.bind(this),
      uuid: this.validateUUID.bind(this),
      filename: this.validateFilename.bind(this),
      path: this.validatePath.bind(this),
      sql: this.validateSQL.bind(this),
      creditCard: this.validateCreditCard.bind(this),
      ip: this.validateIP.bind(this),
      alphanumeric: this.validateAlphanumeric.bind(this)
    };

    const validatorFunc = validators[type];
    if (!validatorFunc) {
      throw new Error(`Unknown validation type: ${type}`);
    }

    return validatorFunc(input, options);
  }

  /**
   * Validate email address
   */
  validateEmail(email, options = {}) {
    const { required = true, allowDisposable = false } = options;

    if (!email && !required) return { valid: true, sanitized: '' };
    if (!email && required) return { valid: false, error: 'Email is required' };

    // Basic validation
    if (!validator.isEmail(email)) {
      return { valid: false, error: 'Invalid email format' };
    }

    // Check for disposable email domains
    if (!allowDisposable) {
      const disposableDomains = ['tempmail.com', 'guerrillamail.com', '10minutemail.com'];
      const domain = email.split('@')[1];
      if (disposableDomains.includes(domain)) {
        return { valid: false, error: 'Disposable email addresses not allowed' };
      }
    }

    // Normalize and sanitize
    const sanitized = validator.normalizeEmail(email, {
      all_lowercase: true,
      gmail_remove_dots: true,
      gmail_remove_subaddress: false
    });

    return { valid: true, sanitized };
  }

  /**
   * Validate URL
   */
  validateURL(url, options = {}) {
    const { 
      required = true, 
      protocols = ['http', 'https'],
      requireProtocol = true 
    } = options;

    if (!url && !required) return { valid: true, sanitized: '' };
    if (!url && required) return { valid: false, error: 'URL is required' };

    if (!validator.isURL(url, { 
      protocols, 
      require_protocol: requireProtocol,
      require_valid_protocol: true 
    })) {
      return { valid: false, error: 'Invalid URL format' };
    }

    // Check for malicious patterns
    if (url.match(/javascript:|data:|vbscript:/i)) {
      auditLogger.logViolation('XSS_ATTEMPT', { url });
      return { valid: false, error: 'Malicious URL detected' };
    }

    return { valid: true, sanitized: url };
  }

  /**
   * Validate phone number
   */
  validatePhone(phone, options = {}) {
    const { required = true, locale = 'any' } = options;

    if (!phone && !required) return { valid: true, sanitized: '' };
    if (!phone && required) return { valid: false, error: 'Phone number is required' };

    if (!validator.isMobilePhone(phone, locale)) {
      return { valid: false, error: 'Invalid phone number' };
    }

    // Remove non-numeric characters for storage
    const sanitized = phone.replace(/\D/g, '');

    return { valid: true, sanitized };
  }

  /**
   * Validate username
   */
  validateUsername(username, options = {}) {
    const { 
      minLength = 3, 
      maxLength = 30,
      allowSpecialChars = false 
    } = options;

    if (!username) {
      return { valid: false, error: 'Username is required' };
    }

    // Length check
    if (username.length < minLength || username.length > maxLength) {
      return { valid: false, error: `Username must be ${minLength}-${maxLength} characters` };
    }

    // Character validation
    const pattern = allowSpecialChars ? 
      /^[a-zA-Z0-9_.-]+$/ : 
      /^[a-zA-Z0-9_]+$/;

    if (!pattern.test(username)) {
      return { valid: false, error: 'Invalid username format' };
    }

    // Check for SQL injection
    if (this.detectSQLInjection(username)) {
      auditLogger.logViolation('INJECTION_ATTEMPT', { type: 'username', value: username });
      return { valid: false, error: 'Invalid characters detected' };
    }

    return { valid: true, sanitized: username.toLowerCase() };
  }

  /**
   * Validate password
   */
  validatePassword(password, options = {}) {
    const {
      minLength = 8,
      maxLength = 128,
      requireUppercase = true,
      requireLowercase = true,
      requireNumbers = true,
      requireSpecialChars = true,
      bannedPasswords = []
    } = options;

    if (!password) {
      return { valid: false, error: 'Password is required' };
    }

    // Length check
    if (password.length < minLength) {
      return { valid: false, error: `Password must be at least ${minLength} characters` };
    }

    if (password.length > maxLength) {
      return { valid: false, error: `Password must be less than ${maxLength} characters` };
    }

    // Complexity requirements
    const errors = [];

    if (requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('uppercase letter');
    }

    if (requireLowercase && !/[a-z]/.test(password)) {
      errors.push('lowercase letter');
    }

    if (requireNumbers && !/\d/.test(password)) {
      errors.push('number');
    }

    if (requireSpecialChars && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
      errors.push('special character');
    }

    if (errors.length > 0) {
      return { 
        valid: false, 
        error: `Password must contain at least one ${errors.join(', ')}` 
      };
    }

    // Check common passwords
    const commonPasswords = ['password', '12345678', 'qwerty', 'abc123'];
    if ([...commonPasswords, ...bannedPasswords].includes(password.toLowerCase())) {
      return { valid: false, error: 'Password is too common' };
    }

    // Check for sequential characters
    if (/(.)\1{2,}/.test(password)) {
      return { valid: false, error: 'Password contains too many repeated characters' };
    }

    return { valid: true, sanitized: password };
  }

  /**
   * Validate and sanitize text input
   */
  validateText(text, options = {}) {
    const { 
      minLength = 0, 
      maxLength = 1000,
      allowHTML = false,
      required = true 
    } = options;

    if (!text && !required) return { valid: true, sanitized: '' };
    if (!text && required) return { valid: false, error: 'Text is required' };

    // Length check
    if (text.length < minLength || text.length > maxLength) {
      return { 
        valid: false, 
        error: `Text must be ${minLength}-${maxLength} characters` 
      };
    }

    // Check for injection attempts
    if (this.detectSQLInjection(text) || this.detectNoSQLInjection(text)) {
      auditLogger.logViolation('INJECTION_ATTEMPT', { type: 'text' });
      return { valid: false, error: 'Invalid characters detected' };
    }

    // Sanitize
    let sanitized = text;

    if (!allowHTML) {
      // Strip all HTML
      sanitized = validator.escape(text);
    } else {
      // Sanitize HTML with XSS protection
      sanitized = xss(text, this.xssOptions);
    }

    // Remove null bytes
    sanitized = sanitized.replace(/\0/g, '');

    return { valid: true, sanitized };
  }

  /**
   * Validate HTML content
   */
  validateHTML(html, options = {}) {
    const { maxLength = 50000, required = true } = options;

    if (!html && !required) return { valid: true, sanitized: '' };
    if (!html && required) return { valid: false, error: 'HTML content is required' };

    if (html.length > maxLength) {
      return { valid: false, error: `HTML content too large (max ${maxLength} characters)` };
    }

    // Check for malicious patterns
    if (this.detectXSS(html)) {
      auditLogger.logViolation('XSS_ATTEMPT', { type: 'html' });
      return { valid: false, error: 'Malicious HTML detected' };
    }

    // Sanitize with DOMPurify
    const sanitized = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'u', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'],
      ALLOWED_ATTR: ['href', 'target'],
      ALLOW_DATA_ATTR: false
    });

    return { valid: true, sanitized };
  }

  /**
   * Validate JSON input
   */
  validateJSON(jsonString, options = {}) {
    const { schema = null, maxDepth = 10 } = options;

    try {
      const parsed = JSON.parse(jsonString);
      
      // Check depth
      if (this.getObjectDepth(parsed) > maxDepth) {
        return { valid: false, error: 'JSON structure too deep' };
      }

      // Validate against schema if provided
      if (schema) {
        // Schema validation would go here (using ajv or similar)
      }

      return { valid: true, sanitized: JSON.stringify(parsed) };
    } catch (error) {
      return { valid: false, error: 'Invalid JSON format' };
    }
  }

  /**
   * Validate number input
   */
  validateNumber(input, options = {}) {
    const { 
      min = -Infinity, 
      max = Infinity, 
      integer = false,
      positive = false 
    } = options;

    const num = Number(input);

    if (isNaN(num)) {
      return { valid: false, error: 'Invalid number' };
    }

    if (integer && !Number.isInteger(num)) {
      return { valid: false, error: 'Must be an integer' };
    }

    if (positive && num < 0) {
      return { valid: false, error: 'Must be positive' };
    }

    if (num < min || num > max) {
      return { valid: false, error: `Number must be between ${min} and ${max}` };
    }

    return { valid: true, sanitized: num };
  }

  /**
   * Validate date input
   */
  validateDate(date, options = {}) {
    const { 
      format = 'YYYY-MM-DD',
      minDate = null,
      maxDate = null 
    } = options;

    if (!validator.isISO8601(date)) {
      return { valid: false, error: 'Invalid date format' };
    }

    const dateObj = new Date(date);

    if (minDate && dateObj < new Date(minDate)) {
      return { valid: false, error: `Date must be after ${minDate}` };
    }

    if (maxDate && dateObj > new Date(maxDate)) {
      return { valid: false, error: `Date must be before ${maxDate}` };
    }

    return { valid: true, sanitized: dateObj.toISOString() };
  }

  /**
   * Validate UUID
   */
  validateUUID(uuid, options = {}) {
    const { version = 4 } = options;

    if (!validator.isUUID(uuid, version)) {
      return { valid: false, error: `Invalid UUID v${version}` };
    }

    return { valid: true, sanitized: uuid.toLowerCase() };
  }

  /**
   * Validate filename
   */
  validateFilename(filename, options = {}) {
    const { 
      maxLength = 255,
      allowedExtensions = null 
    } = options;

    if (!filename) {
      return { valid: false, error: 'Filename is required' };
    }

    if (filename.length > maxLength) {
      return { valid: false, error: `Filename too long (max ${maxLength} characters)` };
    }

    // Check for path traversal
    if (this.detectPathTraversal(filename)) {
      auditLogger.logViolation('PATH_TRAVERSAL', { filename });
      return { valid: false, error: 'Invalid filename' };
    }

    // Check for dangerous characters
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      return { valid: false, error: 'Filename contains invalid characters' };
    }

    // Check extension
    if (allowedExtensions) {
      const ext = filename.split('.').pop().toLowerCase();
      if (!allowedExtensions.includes(ext)) {
        return { valid: false, error: `File type .${ext} not allowed` };
      }
    }

    // Sanitize
    const sanitized = filename.replace(/[^a-zA-Z0-9._-]/g, '_');

    return { valid: true, sanitized };
  }

  /**
   * Validate file path
   */
  validatePath(path, options = {}) {
    const { basePath = null } = options;

    // Check for path traversal
    if (this.detectPathTraversal(path)) {
      auditLogger.logViolation('PATH_TRAVERSAL', { path });
      return { valid: false, error: 'Invalid path' };
    }

    // Check if path is within base path
    if (basePath) {
      const resolved = require('path').resolve(basePath, path);
      if (!resolved.startsWith(basePath)) {
        return { valid: false, error: 'Path outside allowed directory' };
      }
    }

    return { valid: true, sanitized: path };
  }

  /**
   * Validate SQL query/parameter
   */
  validateSQL(input, options = {}) {
    if (this.detectSQLInjection(input)) {
      auditLogger.logViolation('INJECTION_ATTEMPT', { type: 'sql', value: input });
      return { valid: false, error: 'SQL injection detected' };
    }

    // Escape SQL special characters
    const sanitized = input
      .replace(/'/g, "''")
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '""');

    return { valid: true, sanitized };
  }

  /**
   * Validate credit card number
   */
  validateCreditCard(cardNumber, options = {}) {
    const cleaned = cardNumber.replace(/\s/g, '');

    if (!validator.isCreditCard(cleaned)) {
      return { valid: false, error: 'Invalid credit card number' };
    }

    // Mask for storage (keep last 4 digits)
    const sanitized = '*'.repeat(cleaned.length - 4) + cleaned.slice(-4);

    return { valid: true, sanitized };
  }

  /**
   * Validate IP address
   */
  validateIP(ip, options = {}) {
    const { version = 4 } = options;

    if (version === 4 && !validator.isIP(ip, 4)) {
      return { valid: false, error: 'Invalid IPv4 address' };
    }

    if (version === 6 && !validator.isIP(ip, 6)) {
      return { valid: false, error: 'Invalid IPv6 address' };
    }

    return { valid: true, sanitized: ip };
  }

  /**
   * Validate alphanumeric string
   */
  validateAlphanumeric(input, options = {}) {
    const { allowSpaces = false, allowDashes = false } = options;

    let pattern = /^[a-zA-Z0-9]+$/;
    
    if (allowSpaces && allowDashes) {
      pattern = /^[a-zA-Z0-9\s-]+$/;
    } else if (allowSpaces) {
      pattern = /^[a-zA-Z0-9\s]+$/;
    } else if (allowDashes) {
      pattern = /^[a-zA-Z0-9-]+$/;
    }

    if (!pattern.test(input)) {
      return { valid: false, error: 'Invalid characters' };
    }

    return { valid: true, sanitized: input };
  }

  /**
   * Detect SQL injection attempts
   */
  detectSQLInjection(input) {
    const str = String(input).toLowerCase();
    return this.sqlPatterns.some(pattern => pattern.test(str));
  }

  /**
   * Detect NoSQL injection attempts
   */
  detectNoSQLInjection(input) {
    const str = String(input);
    return this.noSqlPatterns.some(pattern => pattern.test(str));
  }

  /**
   * Detect XSS attempts
   */
  detectXSS(input) {
    const str = String(input).toLowerCase();
    return this.xssPatterns.some(pattern => pattern.test(str));
  }

  /**
   * Detect path traversal attempts
   */
  detectPathTraversal(input) {
    const str = String(input);
    return this.pathTraversalPatterns.some(pattern => pattern.test(str));
  }

  /**
   * Detect command injection attempts
   */
  detectCommandInjection(input) {
    const str = String(input);
    return this.commandPatterns.some(pattern => pattern.test(str));
  }

  /**
   * Get object depth
   */
  getObjectDepth(obj) {
    if (typeof obj !== 'object' || obj === null) return 0;
    
    const depths = Object.values(obj).map(v => this.getObjectDepth(v));
    return 1 + (depths.length > 0 ? Math.max(...depths) : 0);
  }

  /**
   * Validate multiple fields
   */
  validateFields(data, rules) {
    const results = {};
    const errors = [];

    for (const [field, rule] of Object.entries(rules)) {
      const value = data[field];
      const result = this.validate(value, rule.type, rule.options);

      if (result.valid) {
        results[field] = result.sanitized;
      } else {
        errors.push({ field, error: result.error });
      }
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return { valid: true, sanitized: results };
  }
}

// Export singleton instance
module.exports = new InputValidator();