const express = require('express');
const { body, validationResult } = require('express-validator');
const { v4: uuidv4 } = require('uuid');
const { createClient } = require('@supabase/supabase-js');
const config = require('../config/environment');
const logger = require('../utils/logger');
const { asyncHandler, ValidationError, UnauthorizedError } = require('../middleware/errorHandler');
const authMiddleware = require('../middleware/auth');
const paymentValidator = require('../services/paymentValidator');

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(config.SUPABASE.URL, config.SUPABASE.SERVICE_KEY);

/**
 * POST /v1/receipt/verify
 * Verify in-app purchase receipts (iOS App Store & Google Play Store)
 */
router.post('/verify',
  authMiddleware.optional, // Allow both authenticated and anonymous receipt validation
  [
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
      .withMessage('isSubscription must be a boolean'),
    body('originalTransactionId')
      .optional()
      .trim()
      .withMessage('Original transaction ID must be a string'),
    body('environment')
      .optional()
      .isIn(['sandbox', 'production'])
      .withMessage('Environment must be either "sandbox" or "production"')
  ],
  asyncHandler(async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }

    const {
      receipt,
      platform,
      productId,
      transactionId,
      userId: bodyUserId,
      isSubscription = false,
      originalTransactionId,
      environment = config.NODE_ENV === 'production' ? 'production' : 'sandbox'
    } = req.body;

    // Determine user ID (from auth or body for anonymous validation)
    const userId = req.user?.id || bodyUserId;
    const receiptVerificationId = uuidv4();

    // Log receipt verification attempt
    logger.info('Receipt verification started', {
      receiptVerificationId,
      platform,
      productId,
      userId,
      isSubscription,
      environment,
      ip: req.ip
    });

    try {
      // Validate receipt based on platform
      let validationResult;
      
      if (platform === 'ios') {
        validationResult = await paymentValidator.validateAppleReceipt(receipt, environment);
      } else if (platform === 'android') {
        validationResult = await paymentValidator.validateGooglePlayReceipt(
          receipt,
          productId,
          isSubscription
        );
      }

      if (!validationResult.valid) {
        logger.warn('Receipt validation failed', {
          receiptVerificationId,
          platform,
          productId,
          userId,
          error: validationResult.error,
          details: validationResult.details
        });

        // Store failed verification
        await supabase.from('receipt_verifications').insert([{
          id: receiptVerificationId,
          user_id: userId,
          platform,
          product_id: productId,
          transaction_id: transactionId,
          original_transaction_id: originalTransactionId,
          status: 'failed',
          error_message: validationResult.error,
          receipt_data: {
            platform,
            productId,
            environment,
            validationResponse: validationResult.details
          },
          created_at: new Date().toISOString()
        }]);

        return res.status(400).json({
          valid: false,
          error: validationResult.error || 'Receipt validation failed',
          code: 'RECEIPT_VALIDATION_FAILED',
          receiptVerificationId
        });
      }

      // Check for duplicate transactions
      const { data: existingReceipt, error: duplicateError } = await supabase
        .from('receipt_verifications')
        .select('id, status, user_id')
        .eq('transaction_id', validationResult.transactionId)
        .eq('status', 'verified')
        .single();

      if (!duplicateError && existingReceipt) {
        logger.warn('Duplicate receipt detected', {
          receiptVerificationId,
          existingReceiptId: existingReceipt.id,
          transactionId: validationResult.transactionId,
          platform,
          productId
        });

        return res.status(409).json({
          valid: false,
          error: 'This receipt has already been verified',
          code: 'DUPLICATE_RECEIPT',
          receiptVerificationId,
          existingVerification: existingReceipt.id
        });
      }

      // Store successful verification
      const verificationRecord = {
        id: receiptVerificationId,
        user_id: userId,
        platform,
        product_id: productId,
        transaction_id: validationResult.transactionId,
        original_transaction_id: validationResult.originalTransactionId || originalTransactionId,
        status: 'verified',
        is_subscription: isSubscription,
        purchase_date: validationResult.purchaseDate,
        expiration_date: validationResult.expirationDate,
        receipt_data: {
          platform,
          productId,
          environment,
          validationResponse: validationResult.receiptData
        },
        metadata: {
          ip: req.ip,
          userAgent: req.get('User-Agent'),
          verificationTime: new Date().toISOString()
        },
        created_at: new Date().toISOString()
      };

      const { data: storedReceipt, error: storeError } = await supabase
        .from('receipt_verifications')
        .insert([verificationRecord])
        .select()
        .single();

      if (storeError) {
        logger.error('Failed to store receipt verification:', storeError);
        throw new Error('Failed to store receipt verification');
      }

      // Update user subscription status if applicable
      if (userId && isSubscription && validationResult.valid) {
        const subscriptionData = {
          status: validationResult.subscriptionStatus || 'active',
          platform,
          product_id: productId,
          transaction_id: validationResult.transactionId,
          original_transaction_id: validationResult.originalTransactionId,
          purchase_date: validationResult.purchaseDate,
          expiration_date: validationResult.expirationDate,
          auto_renew: validationResult.autoRenew,
          updated_at: new Date().toISOString()
        };

        const { error: subscriptionError } = await supabase
          .from('user_subscriptions')
          .upsert([{
            user_id: userId,
            ...subscriptionData
          }], {
            onConflict: 'user_id',
            ignoreDuplicates: false
          });

        if (subscriptionError) {
          logger.error('Failed to update subscription status:', subscriptionError);
          // Don't fail the entire request, just log the error
        } else {
          // Update user profile subscription status
          await supabase
            .from('profiles')
            .update({ 
              subscription_status: subscriptionData.status,
              subscription_expires_at: subscriptionData.expiration_date
            })
            .eq('id', userId);
        }
      }

      logger.info('Receipt verification successful', {
        receiptVerificationId,
        platform,
        productId,
        userId,
        transactionId: validationResult.transactionId,
        isSubscription,
        subscriptionStatus: validationResult.subscriptionStatus
      });

      res.status(200).json({
        valid: true,
        receiptVerificationId,
        verification: {
          transactionId: validationResult.transactionId,
          originalTransactionId: validationResult.originalTransactionId,
          productId,
          platform,
          purchaseDate: validationResult.purchaseDate,
          isSubscription,
          subscriptionStatus: validationResult.subscriptionStatus,
          expirationDate: validationResult.expirationDate,
          autoRenew: validationResult.autoRenew
        },
        user: userId ? {
          id: userId,
          subscriptionActive: validationResult.subscriptionStatus === 'active'
        } : null
      });

    } catch (error) {
      logger.error('Receipt verification failed:', {
        receiptVerificationId,
        error: error.message,
        platform,
        productId,
        userId,
        stack: error.stack
      });

      // Store failed verification with error details
      try {
        await supabase.from('receipt_verifications').insert([{
          id: receiptVerificationId,
          user_id: userId,
          platform,
          product_id: productId,
          transaction_id: transactionId,
          original_transaction_id: originalTransactionId,
          status: 'error',
          error_message: error.message,
          receipt_data: {
            platform,
            productId,
            environment,
            error: error.message
          },
          created_at: new Date().toISOString()
        }]);
      } catch (storeError) {
        logger.error('Failed to store error receipt verification:', storeError);
      }

      throw error;
    }
  })
);

/**
 * GET /v1/receipt/verify/:id
 * Get receipt verification details by ID
 */
router.get('/verify/:id',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const verificationId = req.params.id;
    const userId = req.user.id;

    const { data: verification, error } = await supabase
      .from('receipt_verifications')
      .select('*')
      .eq('id', verificationId)
      .eq('user_id', userId)
      .single();

    if (error || !verification) {
      return res.status(404).json({
        error: 'Receipt verification not found',
        code: 'VERIFICATION_NOT_FOUND'
      });
    }

    res.json({
      verification: {
        id: verification.id,
        platform: verification.platform,
        productId: verification.product_id,
        transactionId: verification.transaction_id,
        originalTransactionId: verification.original_transaction_id,
        status: verification.status,
        isSubscription: verification.is_subscription,
        purchaseDate: verification.purchase_date,
        expirationDate: verification.expiration_date,
        errorMessage: verification.error_message,
        createdAt: verification.created_at
      }
    });
  })
);

/**
 * GET /v1/receipt/history
 * Get user's receipt verification history
 */
router.get('/history',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const status = req.query.status;
    const platform = req.query.platform;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('receipt_verifications')
      .select('id, platform, product_id, transaction_id, status, is_subscription, purchase_date, expiration_date, created_at', { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (status) {
      query = query.eq('status', status);
    }

    if (platform) {
      query = query.eq('platform', platform);
    }

    const { data: verifications, error, count } = await query;

    if (error) {
      logger.error('Failed to fetch verification history:', error);
      throw new Error('Failed to fetch verification history');
    }

    res.json({
      verifications: verifications || [],
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
        hasNext: page < Math.ceil(count / limit),
        hasPrevious: page > 1
      }
    });
  })
);

/**
 * POST /v1/receipt/refresh
 * Refresh subscription status for a user
 */
router.post('/refresh',
  authMiddleware.required,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;

    // Get user's latest subscription receipt
    const { data: latestReceipt, error } = await supabase
      .from('receipt_verifications')
      .select('*')
      .eq('user_id', userId)
      .eq('is_subscription', true)
      .eq('status', 'verified')
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !latestReceipt) {
      return res.status(404).json({
        error: 'No subscription found to refresh',
        code: 'NO_SUBSCRIPTION_FOUND'
      });
    }

    try {
      // Re-validate the latest receipt to check current status
      let validationResult;
      
      if (latestReceipt.platform === 'ios') {
        validationResult = await paymentValidator.validateAppleReceipt(
          latestReceipt.receipt_data.originalReceipt || latestReceipt.receipt_data,
          latestReceipt.receipt_data.environment || 'production'
        );
      } else if (latestReceipt.platform === 'android') {
        validationResult = await paymentValidator.validateGooglePlayReceipt(
          latestReceipt.receipt_data.originalReceipt || latestReceipt.receipt_data,
          latestReceipt.product_id,
          true
        );
      }

      if (validationResult.valid) {
        // Update subscription status
        const subscriptionData = {
          status: validationResult.subscriptionStatus || 'active',
          expiration_date: validationResult.expirationDate,
          auto_renew: validationResult.autoRenew,
          updated_at: new Date().toISOString()
        };

        await supabase
          .from('user_subscriptions')
          .update(subscriptionData)
          .eq('user_id', userId);

        await supabase
          .from('profiles')
          .update({
            subscription_status: subscriptionData.status,
            subscription_expires_at: subscriptionData.expiration_date
          })
          .eq('id', userId);

        logger.info('Subscription status refreshed', {
          userId,
          status: subscriptionData.status,
          expirationDate: subscriptionData.expiration_date
        });

        res.json({
          success: true,
          subscription: {
            status: subscriptionData.status,
            expirationDate: subscriptionData.expiration_date,
            autoRenew: subscriptionData.auto_renew
          }
        });
      } else {
        res.json({
          success: false,
          error: 'Subscription is no longer valid',
          code: 'SUBSCRIPTION_EXPIRED'
        });
      }

    } catch (error) {
      logger.error('Subscription refresh failed:', {
        userId,
        error: error.message
      });
      throw error;
    }
  })
);

module.exports = router;