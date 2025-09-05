const express = require('express');
const { body, validationResult } = require('express-validator');
const bcrypt = require('bcrypt');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, NotFoundError } = require('../middleware/errorHandler');
const { requireOwnership } = require('../middleware/auth');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

// Get user profile
router.get('/profile', asyncHandler(async (req, res) => {
  const userId = req.user.id;
  
  const { data: user, error } = await supabase
    .from('users')
    .select(`
      id,
      email,
      first_name,
      last_name,
      subscription_status,
      subscription_plan,
      subscription_expires_at,
      created_at,
      updated_at,
      last_login_at,
      preferences,
      usage_stats
    `)
    .eq('id', userId)
    .single();
  
  if (error || !user) {
    throw new NotFoundError('User profile not found');
  }
  
  res.json({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      subscription: {
        status: user.subscription_status,
        plan: user.subscription_plan,
        expiresAt: user.subscription_expires_at
      },
      preferences: user.preferences || {},
      usageStats: user.usage_stats || {
        totalRenders: 0,
        monthlyRenders: 0,
        lastRenderAt: null
      },
      createdAt: user.created_at,
      updatedAt: user.updated_at,
      lastLoginAt: user.last_login_at
    }
  });
}));

// Update user profile
router.patch('/profile', [
  body('firstName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('First name must be between 1-50 characters'),
  body('lastName')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Last name must be between 1-50 characters'),
  body('preferences')
    .optional()
    .isObject()
    .withMessage('Preferences must be an object')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new ValidationError('Validation failed', errors.array());
  }
  
  const userId = req.user.id;
  const { firstName, lastName, preferences } = req.body;
  
  const updateData = {
    updated_at: new Date().toISOString()
  };
  
  if (firstName !== undefined) updateData.first_name = firstName;
  if (lastName !== undefined) updateData.last_name = lastName;
  if (preferences !== undefined) updateData.preferences = preferences;
  
  const { data: user, error } = await supabase
    .from('users')
    .update(updateData)
    .eq('id', userId)
    .select()
    .single();
  
  if (error) {
    logger.error('Profile update failed:', error);
    throw new Error('Failed to update profile');
  }
  
  logger.info('Profile updated', { userId });
  
  res.json({
    message: 'Profile updated successfully',
    user: {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      preferences: user.preferences,
      updatedAt: user.updated_at
    }
  });
}));

// Change password
router.patch('/password', [
  body('currentPassword')
    .notEmpty()
    .withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters')
    .matches(/(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage('New password must contain lowercase, uppercase, and number')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new ValidationError('Validation failed', errors.array());
  }
  
  const userId = req.user.id;
  const { currentPassword, newPassword } = req.body;
  
  // Get user with password hash
  const { data: user, error: getUserError } = await supabase
    .from('users')
    .select('password_hash')
    .eq('id', userId)
    .single();
  
  if (getUserError || !user) {
    throw new NotFoundError('User not found');
  }
  
  // Verify current password
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isCurrentPasswordValid) {
    logger.logSecurity('Failed password change attempt', {
      userId,
      ip: req.ip
    });
    throw new ValidationError('Current password is incorrect');
  }
  
  // Hash new password
  const newPasswordHash = await bcrypt.hash(newPassword, config.SECURITY.BCRYPT_ROUNDS);
  
  // Update password
  const { error: updateError } = await supabase
    .from('users')
    .update({
      password_hash: newPasswordHash,
      updated_at: new Date().toISOString()
    })
    .eq('id', userId);
  
  if (updateError) {
    logger.error('Password update failed:', updateError);
    throw new Error('Failed to update password');
  }
  
  // Invalidate all refresh tokens to force re-login
  await supabase
    .from('refresh_tokens')
    .delete()
    .eq('user_id', userId);
  
  logger.info('Password changed successfully', { userId });
  
  res.json({
    message: 'Password updated successfully. Please log in again.'
  });
}));

// Get user usage statistics
router.get('/usage', asyncHandler(async (req, res) => {
  const userId = req.user.id;
  
  // Get render statistics
  const { data: renders, error: renderError } = await supabase
    .from('renders')
    .select('created_at, status')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  
  if (renderError) {
    logger.error('Failed to fetch render statistics:', renderError);
    throw new Error('Failed to fetch usage statistics');
  }
  
  // Calculate statistics
  const now = new Date();
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thisWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  
  const stats = {
    totalRenders: renders.length,
    monthlyRenders: renders.filter(r => new Date(r.created_at) >= thisMonth).length,
    weeklyRenders: renders.filter(r => new Date(r.created_at) >= thisWeek).length,
    successfulRenders: renders.filter(r => r.status === 'completed').length,
    failedRenders: renders.filter(r => r.status === 'failed').length,
    pendingRenders: renders.filter(r => r.status === 'processing').length,
    lastRenderAt: renders.length > 0 ? renders[0].created_at : null
  };
  
  // Get subscription limits
  const subscriptionLimits = {
    free: { monthlyRenders: 3, dailyRenders: 1 },
    premium: { monthlyRenders: -1, dailyRenders: -1 } // unlimited
  };
  
  const userPlan = req.user.subscription_status === 'active' ? 'premium' : 'free';
  const limits = subscriptionLimits[userPlan];
  
  res.json({
    usage: stats,
    limits: limits,
    subscription: {
      status: req.user.subscription_status,
      plan: req.user.subscription_plan
    }
  });
}));

// Get user render history
router.get('/renders', asyncHandler(async (req, res) => {
  const userId = req.user.id;
  const page = parseInt(req.query.page) || 1;
  const limit = Math.min(parseInt(req.query.limit) || 10, 50);
  const offset = (page - 1) * limit;
  
  const { data: renders, error, count } = await supabase
    .from('renders')
    .select(`
      id,
      status,
      created_at,
      completed_at,
      error_message,
      result_url,
      thumbnail_url,
      metadata
    `, { count: 'exact' })
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);
  
  if (error) {
    logger.error('Failed to fetch user renders:', error);
    throw new Error('Failed to fetch render history');
  }
  
  res.json({
    renders: renders.map(render => ({
      id: render.id,
      status: render.status,
      createdAt: render.created_at,
      completedAt: render.completed_at,
      errorMessage: render.error_message,
      resultUrl: render.result_url,
      thumbnailUrl: render.thumbnail_url,
      metadata: render.metadata
    })),
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
      hasNext: page < Math.ceil(count / limit),
      hasPrevious: page > 1
    }
  });
}));

// Delete user account
router.delete('/account', [
  body('password')
    .notEmpty()
    .withMessage('Password confirmation is required')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new ValidationError('Validation failed', errors.array());
  }
  
  const userId = req.user.id;
  const { password } = req.body;
  
  // Verify password
  const { data: user, error: getUserError } = await supabase
    .from('users')
    .select('password_hash')
    .eq('id', userId)
    .single();
  
  if (getUserError || !user) {
    throw new NotFoundError('User not found');
  }
  
  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    logger.logSecurity('Failed account deletion attempt', {
      userId,
      ip: req.ip
    });
    throw new ValidationError('Password is incorrect');
  }
  
  // Start transaction to delete user data
  try {
    // Delete user's renders
    await supabase.from('renders').delete().eq('user_id', userId);
    
    // Delete user's images
    await supabase.from('images').delete().eq('user_id', userId);
    
    // Delete refresh tokens
    await supabase.from('refresh_tokens').delete().eq('user_id', userId);
    
    // Delete subscription records
    await supabase.from('subscriptions').delete().eq('user_id', userId);
    
    // Finally delete user
    const { error: deleteError } = await supabase
      .from('users')
      .delete()
      .eq('id', userId);
    
    if (deleteError) {
      throw deleteError;
    }
    
    logger.info('User account deleted', { userId });
    
    res.json({
      message: 'Account deleted successfully'
    });
    
  } catch (error) {
    logger.error('Account deletion failed:', error);
    throw new Error('Failed to delete account. Please try again.');
  }
}));

// Get user preferences
router.get('/preferences', asyncHandler(async (req, res) => {
  const userId = req.user.id;
  
  const { data: user, error } = await supabase
    .from('users')
    .select('preferences')
    .eq('id', userId)
    .single();
  
  if (error) {
    throw new NotFoundError('User preferences not found');
  }
  
  const defaultPreferences = {
    notifications: {
      email: true,
      push: true,
      renderComplete: true,
      weeklyDigest: false
    },
    privacy: {
      dataCollection: true,
      analytics: true
    },
    rendering: {
      quality: 'high',
      autoSave: true,
      defaultStyle: 'realistic'
    }
  };
  
  res.json({
    preferences: { ...defaultPreferences, ...user.preferences }
  });
}));

// Update user preferences
router.patch('/preferences', [
  body('preferences')
    .isObject()
    .withMessage('Preferences must be an object')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new ValidationError('Validation failed', errors.array());
  }
  
  const userId = req.user.id;
  const { preferences } = req.body;
  
  const { data: user, error } = await supabase
    .from('users')
    .update({
      preferences,
      updated_at: new Date().toISOString()
    })
    .eq('id', userId)
    .select('preferences')
    .single();
  
  if (error) {
    logger.error('Preferences update failed:', error);
    throw new Error('Failed to update preferences');
  }
  
  logger.info('Preferences updated', { userId });
  
  res.json({
    message: 'Preferences updated successfully',
    preferences: user.preferences
  });
}));

module.exports = router;