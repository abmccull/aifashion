const logger = require('../utils/logger');
const config = require('../config/environment');

// Custom error classes
class AppError extends Error {
  constructor(message, statusCode, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, errors = []) {
    super(message, 400, 'VALIDATION_ERROR');
    this.errors = errors;
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 401, 'AUTHENTICATION_ERROR');
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Insufficient permissions') {
    super(message, 403, 'AUTHORIZATION_ERROR');
  }
}

class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, 404, 'NOT_FOUND');
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, 409, 'CONFLICT_ERROR');
  }
}

class RateLimitError extends AppError {
  constructor(message = 'Too many requests') {
    super(message, 429, 'RATE_LIMIT_ERROR');
  }
}

class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable') {
    super(message, 503, 'SERVICE_UNAVAILABLE');
  }
}

// Error handler middleware
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Log error details
  logger.logError(err, {
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: req.user?.id,
    body: req.body,
    params: req.params,
    query: req.query
  });

  // Mongoose bad ObjectId
  if (err.name === 'CastError') {
    const message = 'Invalid resource ID format';
    error = new ValidationError(message);
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue)[0];
    const message = `Duplicate value for field: ${field}`;
    error = new ConflictError(message);
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(val => ({
      field: val.path,
      message: val.message
    }));
    error = new ValidationError('Validation failed', errors);
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    error = new AuthenticationError('Invalid authentication token');
  }

  if (err.name === 'TokenExpiredError') {
    error = new AuthenticationError('Authentication token expired');
  }

  // Multer errors (file upload)
  if (err.code === 'LIMIT_FILE_SIZE') {
    error = new ValidationError('File size too large');
  }

  if (err.code === 'LIMIT_FILE_COUNT') {
    error = new ValidationError('Too many files');
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    error = new ValidationError('Unexpected file field');
  }

  // Supabase errors
  if (err.code === 'PGRST116') {
    error = new NotFoundError();
  }

  if (err.code === '23505') { // Unique violation
    error = new ConflictError('Resource already exists');
  }

  if (err.code === '23503') { // Foreign key violation
    error = new ValidationError('Invalid reference to related resource');
  }

  if (err.code === '23514') { // Check violation
    error = new ValidationError('Data validation failed');
  }

  // Redis errors
  if (err.code === 'ECONNREFUSED' && err.address) {
    error = new ServiceUnavailableError('Queue service unavailable');
  }

  // Axios errors (external API calls)
  if (err.isAxiosError) {
    if (err.response?.status >= 500) {
      error = new ServiceUnavailableError('External service error');
    } else if (err.response?.status === 429) {
      error = new RateLimitError('External API rate limit exceeded');
    } else if (err.response?.status >= 400) {
      error = new ValidationError('Invalid request to external service');
    } else {
      error = new ServiceUnavailableError('Network error');
    }
  }

  // Default to 500 server error
  if (!error.isOperational) {
    error = new AppError('Internal server error', 500, 'INTERNAL_ERROR');
  }

  // Prepare error response
  const errorResponse = {
    error: error.message,
    code: error.code,
    statusCode: error.statusCode
  };

  // Add validation errors if present
  if (error.errors) {
    errorResponse.details = error.errors;
  }

  // Add stack trace in development
  if (config.NODE_ENV === 'development') {
    errorResponse.stack = error.stack;
  }

  // Add request ID for tracking
  errorResponse.requestId = req.id || Date.now();

  res.status(error.statusCode || 500).json(errorResponse);
};

// Async error wrapper
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// 404 handler
const notFoundHandler = (req, res, next) => {
  const error = new NotFoundError(`Route ${req.originalUrl} not found`);
  next(error);
};

module.exports = {
  errorHandler,
  asyncHandler,
  notFoundHandler,
  // Error classes
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  RateLimitError,
  ServiceUnavailableError
};