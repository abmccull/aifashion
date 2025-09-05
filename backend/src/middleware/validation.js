const { body, param, query, validationResult } = require('express-validator');
const { ValidationError } = require('./errorHandler');
const logger = require('../utils/logger');

class ValidationMiddleware {
  
  /**
   * Main validation middleware to handle express-validator results
   */
  static handleValidationResult(req, res, next) {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const errorDetails = errors.array()
        .filter(error => error !== null && error !== undefined)
        .map(error => ({
          field: error.param || error.path,
          message: error.msg,
          value: error.value,
          location: error.location
        }));

      logger.warn('Validation failed', {
        url: req.originalUrl,
        method: req.method,
        errors: errorDetails,
        ip: req.ip,
        userAgent: req.get('User-Agent')
      });

      return next(new ValidationError('Validation failed', errorDetails));
    }
    next();
  }

  /**
   * UUID validation
   */
  static validateUUID(field, message) {
    return param(field)
      .isUUID()
      .withMessage(message || `${field} must be a valid UUID`);
  }

  /**
   * Image file validation
   */
  static validateImageFile(req, res, next) {
    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const maxFileSize = 10 * 1024 * 1024; // 10MB

    if (req.file) {
      if (!allowedMimeTypes.includes(req.file.mimetype)) {
        return next(new ValidationError('Invalid file type. Only JPEG, PNG, and WebP are allowed.'));
      }

      if (req.file.size > maxFileSize) {
        return next(new ValidationError('File too large. Maximum size is 10MB.'));
      }
    }

    if (req.files && Array.isArray(req.files)) {
      for (const file of req.files) {
        if (!allowedMimeTypes.includes(file.mimetype)) {
          return next(new ValidationError('Invalid file type. Only JPEG, PNG, and WebP are allowed.'));
        }

        if (file.size > maxFileSize) {
          return next(new ValidationError('File too large. Maximum size is 10MB.'));
        }
      }
    }

    next();
  }

  /**
   * Pagination validation
   */
  static validatePagination() {
    return [
      query('page')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Page must be a positive integer')
        .toInt(),
      query('limit')
        .optional()
        .isInt({ min: 1, max: 100 })
        .withMessage('Limit must be between 1 and 100')
        .toInt()
    ];
  }

  /**
   * Common validations for looks endpoint
   */
  static validateLooksRequest() {
    return [
      body('style')
        .optional()
        .isIn(['casual', 'formal', 'streetwear', 'vintage', 'minimalist', 'bohemian'])
        .withMessage('Style must be one of: casual, formal, streetwear, vintage, minimalist, bohemian'),
      
      body('occasion')
        .optional()
        .isIn(['work', 'date', 'party', 'vacation', 'everyday', 'special_event'])
        .withMessage('Occasion must be one of: work, date, party, vacation, everyday, special_event'),
      
      body('colors')
        .optional()
        .isArray()
        .withMessage('Colors must be an array'),
      
      body('colors.*')
        .optional()
        .isHexColor()
        .withMessage('Each color must be a valid hex color'),
      
      body('budget_range')
        .optional()
        .isIn(['low', 'medium', 'high', 'luxury'])
        .withMessage('Budget range must be one of: low, medium, high, luxury'),
      
      body('body_type')
        .optional()
        .isString()
        .trim()
        .isLength({ min: 1, max: 50 })
        .withMessage('Body type must be a string between 1-50 characters'),
      
      body('gender')
        .optional()
        .isIn(['male', 'female', 'unisex'])
        .withMessage('Gender must be one of: male, female, unisex'),
      
      body('preferences')
        .optional()
        .isObject()
        .withMessage('Preferences must be an object')
    ];
  }

  /**
   * Wardrobe item validation
   */
  static validateWardrobeItem() {
    return [
      body('name')
        .trim()
        .isLength({ min: 1, max: 100 })
        .withMessage('Name must be between 1 and 100 characters'),
      
      body('category')
        .isIn(['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory'])
        .withMessage('Category must be one of: top, bottom, dress, outerwear, shoes, accessory'),
      
      body('subcategory')
        .optional()
        .trim()
        .isLength({ max: 50 })
        .withMessage('Subcategory must be less than 50 characters'),
      
      body('brand')
        .optional()
        .trim()
        .isLength({ max: 50 })
        .withMessage('Brand must be less than 50 characters'),
      
      body('color')
        .optional()
        .trim()
        .isLength({ max: 30 })
        .withMessage('Color must be less than 30 characters'),
      
      body('size')
        .optional()
        .trim()
        .isLength({ max: 20 })
        .withMessage('Size must be less than 20 characters'),
      
      body('season')
        .optional()
        .isIn(['spring', 'summer', 'fall', 'winter', 'all'])
        .withMessage('Season must be one of: spring, summer, fall, winter, all'),
      
      body('price')
        .optional()
        .isFloat({ min: 0 })
        .withMessage('Price must be a positive number')
        .toFloat(),
      
      body('purchase_date')
        .optional()
        .isISO8601()
        .withMessage('Purchase date must be a valid ISO 8601 date'),
      
      body('tags')
        .optional()
        .isArray()
        .withMessage('Tags must be an array'),
      
      body('tags.*')
        .optional()
        .trim()
        .isLength({ min: 1, max: 30 })
        .withMessage('Each tag must be between 1 and 30 characters'),
      
      body('notes')
        .optional()
        .trim()
        .isLength({ max: 500 })
        .withMessage('Notes must be less than 500 characters')
    ];
  }

  /**
   * Render request validation
   */
  static validateRenderRequest() {
    return [
      body('baseImageId')
        .isUUID()
        .withMessage('Valid base image ID is required'),
      
      body('garmentImageId')
        .isUUID()
        .withMessage('Valid garment image ID is required'),
      
      body('style')
        .optional()
        .isIn(['realistic', 'artistic', 'professional', 'casual'])
        .withMessage('Style must be: realistic, artistic, professional, or casual'),
      
      body('quality')
        .optional()
        .isIn(['standard', 'high', 'ultra'])
        .withMessage('Quality must be: standard, high, or ultra'),
      
      body('prompt')
        .optional()
        .trim()
        .isLength({ max: 1000 })
        .withMessage('Prompt must be less than 1000 characters'),
      
      body('negativePrompt')
        .optional()
        .trim()
        .isLength({ max: 500 })
        .withMessage('Negative prompt must be less than 500 characters')
    ];
  }

  /**
   * Receipt verification validation
   */
  static validateReceiptVerification() {
    return [
      body('receipt')
        .notEmpty()
        .withMessage('Receipt data is required'),
      
      body('platform')
        .isIn(['ios', 'android'])
        .withMessage('Platform must be either "ios" or "android"'),
      
      body('productId')
        .notEmpty()
        .trim()
        .withMessage('Product ID is required'),
      
      body('transactionId')
        .optional()
        .trim()
        .withMessage('Transaction ID must be a string'),
      
      body('userId')
        .optional()
        .isUUID()
        .withMessage('User ID must be a valid UUID'),
      
      body('isSubscription')
        .optional()
        .isBoolean()
        .withMessage('isSubscription must be a boolean')
        .toBoolean(),
      
      body('originalTransactionId')
        .optional()
        .trim()
        .withMessage('Original transaction ID must be a string'),
      
      body('environment')
        .optional()
        .isIn(['sandbox', 'production'])
        .withMessage('Environment must be either "sandbox" or "production"')
    ];
  }

  /**
   * Email validation
   */
  static validateEmail(field = 'email') {
    return body(field)
      .isEmail()
      .normalizeEmail()
      .withMessage('Must be a valid email address');
  }

  /**
   * Password validation
   */
  static validatePassword(field = 'password', options = {}) {
    const {
      minLength = 8,
      requireUppercase = true,
      requireLowercase = true,
      requireNumbers = true,
      requireSpecialChars = false
    } = options;

    let validation = body(field)
      .isLength({ min: minLength })
      .withMessage(`Password must be at least ${minLength} characters long`);

    if (requireUppercase) {
      validation = validation.matches(/[A-Z]/)
        .withMessage('Password must contain at least one uppercase letter');
    }

    if (requireLowercase) {
      validation = validation.matches(/[a-z]/)
        .withMessage('Password must contain at least one lowercase letter');
    }

    if (requireNumbers) {
      validation = validation.matches(/\d/)
        .withMessage('Password must contain at least one number');
    }

    if (requireSpecialChars) {
      validation = validation.matches(/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/)
        .withMessage('Password must contain at least one special character');
    }

    return validation;
  }

  /**
   * URL validation
   */
  static validateURL(field, message) {
    return body(field)
      .isURL({
        require_protocol: true,
        protocols: ['http', 'https']
      })
      .withMessage(message || `${field} must be a valid URL`);
  }

  /**
   * Phone number validation
   */
  static validatePhoneNumber(field = 'phone') {
    return body(field)
      .optional()
      .isMobilePhone('any', { strictMode: false })
      .withMessage('Must be a valid phone number');
  }

  /**
   * Date range validation
   */
  static validateDateRange(startField, endField) {
    return [
      body(startField)
        .isISO8601()
        .withMessage(`${startField} must be a valid ISO 8601 date`),
      
      body(endField)
        .isISO8601()
        .withMessage(`${endField} must be a valid ISO 8601 date`)
        .custom((endDate, { req }) => {
          const startDate = req.body[startField];
          if (startDate && new Date(endDate) <= new Date(startDate)) {
            throw new Error(`${endField} must be after ${startField}`);
          }
          return true;
        })
    ];
  }

  /**
   * Sanitize HTML content
   */
  static sanitizeHtml(field) {
    return body(field)
      .trim()
      .escape()
      .withMessage(`${field} contains invalid characters`);
  }

  /**
   * Array validation with size limits
   */
  static validateArray(field, options = {}) {
    const {
      minLength = 0,
      maxLength = 100,
      itemValidator = null
    } = options;

    let validation = body(field)
      .isArray({ min: minLength, max: maxLength })
      .withMessage(`${field} must be an array with ${minLength}-${maxLength} items`);

    if (itemValidator) {
      validation = validation.custom((arr) => {
        return arr.every(itemValidator);
      }).withMessage(`${field} contains invalid items`);
    }

    return validation;
  }

  /**
   * Custom validation wrapper
   */
  static customValidation(field, validator, message) {
    return body(field)
      .custom(validator)
      .withMessage(message);
  }

  /**
   * Rate limiting validation (check for suspicious patterns)
   */
  static validateRequestPattern(req, res, next) {
    const ip = req.ip;
    const userAgent = req.get('User-Agent');
    
    // Check for suspicious patterns
    if (!userAgent || userAgent.length < 10) {
      logger.warn('Suspicious request - short user agent', { ip, userAgent, url: req.originalUrl });
    }
    
    // Check for common bot patterns
    const botPatterns = [/bot/i, /crawler/i, /spider/i, /scraper/i];
    const isBot = botPatterns.some(pattern => pattern.test(userAgent));
    
    if (isBot) {
      logger.info('Bot request detected', { ip, userAgent, url: req.originalUrl });
      req.isBot = true;
    }
    
    next();
  }

  /**
   * Content type validation
   */
  static validateContentType(allowedTypes) {
    return (req, res, next) => {
      const contentType = req.get('Content-Type');
      
      if (!contentType || !allowedTypes.some(type => contentType.includes(type))) {
        return next(new ValidationError(`Content-Type must be one of: ${allowedTypes.join(', ')}`));
      }
      
      next();
    };
  }

  /**
   * Request size validation
   */
  static validateRequestSize(maxSizeBytes) {
    return (req, res, next) => {
      const contentLength = parseInt(req.get('Content-Length') || '0');
      
      if (contentLength > maxSizeBytes) {
        return next(new ValidationError(`Request too large. Maximum size is ${Math.round(maxSizeBytes / 1024 / 1024)}MB`));
      }
      
      next();
    };
  }
}

module.exports = ValidationMiddleware;