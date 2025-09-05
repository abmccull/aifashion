const express = require('express');
const { body, validationResult } = require('express-validator');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, AuthenticationError } = require('../middleware/errorHandler');
const { optionalAuth, authenticateToken } = require('../middleware/auth');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

// Generate JWT tokens
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { userId, type: 'access' },
    config.JWT.SECRET,
    { expiresIn: config.JWT.EXPIRES_IN }
  );
  
  const refreshToken = jwt.sign(
    { userId, type: 'refresh' },
    config.JWT.SECRET,
    { expiresIn: config.JWT.REFRESH_EXPIRES_IN }
  );
  
  return { accessToken, refreshToken };
};

// Validation rules
const registerValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, and one number'),
  body('firstName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name is required and must be less than 50 characters'),
  body('lastName')
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name is required and must be less than 50 characters')
];

const loginValidation = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email is required'),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
];

// Register endpoint
router.post('/register', registerValidation, asyncHandler(async (req, res) => {
  // Check validation results
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new ValidationError('Validation failed', errors.array());
  }
  
  const { email, password, firstName, lastName } = req.body;
  
  // Check if user already exists
  const { data: existingUser, error: checkError } = await supabase
    .from('users')
    .select('id')
    .eq('email', email)
    .single();
  
  if (existingUser) {
    throw new ValidationError('User with this email already exists');
  }
  
  // Hash password
  const hashedPassword = await bcrypt.hash(password, config.SECURITY.BCRYPT_ROUNDS);
  
  // Create user in Supabase
  const { data: user, error: createError } = await supabase
    .from('users')
    .insert([{
      email,
      password_hash: hashedPassword,
      first_name: firstName,
      last_name: lastName,
      is_active: true,
      subscription_status: 'free',
      created_at: new Date().toISOString()
    }])
    .select()
    .single();
  
  if (createError) {
    logger.error('User creation failed:', createError);
    throw new Error('Failed to create user account');
  }
  
  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user.id);
  
  // Store refresh token in database
  await supabase
    .from('refresh_tokens')
    .insert([{
      user_id: user.id,
      token: refreshToken,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    }]);
  
  logger.info('User registered successfully', {
    userId: user.id,
    email: user.email
  });
  
  res.status(201).json({
    message: 'Registration successful',
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      subscriptionStatus: user.subscription_status
    },
    tokens: {
      accessToken,
      refreshToken
    }
  });
}));

// Login endpoint
router.post('/login', loginValidation, asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new ValidationError('Validation failed', errors.array());
  }
  
  const { email, password } = req.body;
  
  // Find user
  const { data: user, error: findError } = await supabase
    .from('users')
    .select('*')
    .eq('email', email)
    .single();
  
  if (findError || !user) {
    throw new AuthenticationError('Invalid email or password');
  }
  
  if (!user.is_active) {
    throw new AuthenticationError('Account is deactivated');
  }
  
  // Verify password
  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    logger.logSecurity('Failed login attempt', {
      email,
      ip: req.ip,
      userAgent: req.get('User-Agent')
    });
    throw new AuthenticationError('Invalid email or password');
  }
  
  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(user.id);
  
  // Store refresh token
  await supabase
    .from('refresh_tokens')
    .insert([{
      user_id: user.id,
      token: refreshToken,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    }]);
  
  // Update last login
  await supabase
    .from('users')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', user.id);
  
  logger.info('User logged in successfully', {
    userId: user.id,
    email: user.email,
    ip: req.ip
  });
  
  res.json({
    message: 'Login successful',
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      subscriptionStatus: user.subscription_status
    },
    tokens: {
      accessToken,
      refreshToken
    }
  });
}));

// Refresh token endpoint
router.post('/refresh', asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  
  if (!refreshToken) {
    throw new AuthenticationError('Refresh token is required');
  }
  
  // Verify refresh token
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, config.JWT.SECRET);
  } catch (error) {
    throw new AuthenticationError('Invalid refresh token');
  }
  
  if (decoded.type !== 'refresh') {
    throw new AuthenticationError('Invalid token type');
  }
  
  // Check if refresh token exists in database
  const { data: tokenData, error: tokenError } = await supabase
    .from('refresh_tokens')
    .select('*')
    .eq('token', refreshToken)
    .eq('user_id', decoded.userId)
    .single();
  
  if (tokenError || !tokenData) {
    throw new AuthenticationError('Invalid refresh token');
  }
  
  // Check if token is expired
  if (new Date(tokenData.expires_at) < new Date()) {
    // Clean up expired token
    await supabase
      .from('refresh_tokens')
      .delete()
      .eq('id', tokenData.id);
    
    throw new AuthenticationError('Refresh token expired');
  }
  
  // Generate new tokens
  const { accessToken, refreshToken: newRefreshToken } = generateTokens(decoded.userId);
  
  // Replace refresh token in database
  await supabase
    .from('refresh_tokens')
    .update({
      token: newRefreshToken,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    })
    .eq('id', tokenData.id);
  
  res.json({
    message: 'Tokens refreshed successfully',
    tokens: {
      accessToken,
      refreshToken: newRefreshToken
    }
  });
}));

// Logout endpoint
router.post('/logout', authenticateToken, asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  
  // Remove refresh token from database if provided
  if (refreshToken) {
    await supabase
      .from('refresh_tokens')
      .delete()
      .eq('token', refreshToken)
      .eq('user_id', req.user.id);
  }
  
  logger.info('User logged out', {
    userId: req.user.id,
    email: req.user.email
  });
  
  res.json({
    message: 'Logout successful'
  });
}));

// Logout from all devices
router.post('/logout-all', authenticateToken, asyncHandler(async (req, res) => {
  // Remove all refresh tokens for user
  await supabase
    .from('refresh_tokens')
    .delete()
    .eq('user_id', req.user.id);
  
  logger.info('User logged out from all devices', {
    userId: req.user.id,
    email: req.user.email
  });
  
  res.json({
    message: 'Logged out from all devices successfully'
  });
}));

// Get current user endpoint
router.get('/me', authenticateToken, asyncHandler(async (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      email: req.user.email,
      firstName: req.user.first_name,
      lastName: req.user.last_name,
      subscriptionStatus: req.user.subscription_status,
      subscriptionPlan: req.user.subscription_plan,
      createdAt: req.user.created_at,
      lastLoginAt: req.user.last_login_at
    }
  });
}));

// Verify token endpoint (for other services)
router.post('/verify', asyncHandler(async (req, res) => {
  const { token } = req.body;
  
  if (!token) {
    throw new AuthenticationError('Token is required');
  }
  
  try {
    const decoded = jwt.verify(token, config.JWT.SECRET);
    
    // Get user from database
    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, is_active, subscription_status')
      .eq('id', decoded.userId)
      .single();
    
    if (error || !user || !user.is_active) {
      throw new AuthenticationError('Invalid token');
    }
    
    res.json({
      valid: true,
      user: {
        id: user.id,
        email: user.email,
        subscriptionStatus: user.subscription_status
      }
    });
  } catch (error) {
    throw new AuthenticationError('Invalid token');
  }
}));

module.exports = router;