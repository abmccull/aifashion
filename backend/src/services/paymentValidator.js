const axios = require('axios');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/environment');
const logger = require('../utils/logger');

class PaymentValidator {
  constructor() {
    this.appleReceiptVerifyUrls = {
      production: 'https://buy.itunes.apple.com/verifyReceipt',
      sandbox: 'https://sandbox.itunes.apple.com/verifyReceipt'
    };
    
    this.googlePlayServiceAccount = null;
    this.googlePlayAccessToken = null;
    this.googlePlayTokenExpiry = null;
  }

  /**
   * Validate Apple App Store receipt
   * @param {string} receiptData - Base64 encoded receipt data
   * @param {string} environment - 'production' or 'sandbox'
   * @returns {Object} Validation result
   */
  async validateAppleReceipt(receiptData, environment = 'production') {
    logger.info('Validating Apple receipt', { environment });

    try {
      // First try the specified environment
      let result = await this.callAppleAPI(receiptData, environment);
      
      // If production returns sandbox receipt error, try sandbox
      if (environment === 'production' && result.status === 21007) {
        logger.info('Production receipt validation returned sandbox error, trying sandbox');
        result = await this.callAppleAPI(receiptData, 'sandbox');
      }

      // Check if validation was successful
      if (result.status !== 0) {
        return {
          valid: false,
          error: this.getAppleErrorMessage(result.status),
          details: result
        };
      }

      const receipt = result.receipt;
      const latestReceiptInfo = result.latest_receipt_info || [];
      const pendingRenewalInfo = result.pending_renewal_info || [];

      // For subscription products
      if (latestReceiptInfo.length > 0) {
        const latestTransaction = latestReceiptInfo[latestReceiptInfo.length - 1];
        const expirationDate = latestTransaction.expires_date_ms ? 
          new Date(parseInt(latestTransaction.expires_date_ms)) : null;
        
        const isExpired = expirationDate && expirationDate < new Date();
        const autoRenewStatus = pendingRenewalInfo[0]?.auto_renew_status === '1';

        return {
          valid: true,
          transactionId: latestTransaction.transaction_id,
          originalTransactionId: latestTransaction.original_transaction_id,
          productId: latestTransaction.product_id,
          purchaseDate: new Date(parseInt(latestTransaction.purchase_date_ms)),
          expirationDate,
          subscriptionStatus: isExpired ? 'expired' : 'active',
          autoRenew: autoRenewStatus,
          receiptData: result,
          environment: result.environment || environment
        };
      }

      // For non-subscription products
      const inAppPurchases = receipt.in_app || [];
      if (inAppPurchases.length > 0) {
        const purchase = inAppPurchases[inAppPurchases.length - 1];
        
        return {
          valid: true,
          transactionId: purchase.transaction_id,
          originalTransactionId: purchase.original_transaction_id,
          productId: purchase.product_id,
          purchaseDate: new Date(parseInt(purchase.purchase_date_ms)),
          receiptData: result,
          environment: result.environment || environment
        };
      }

      return {
        valid: false,
        error: 'No valid purchases found in receipt',
        details: result
      };

    } catch (error) {
      logger.error('Apple receipt validation failed:', error);
      return {
        valid: false,
        error: 'Receipt validation service error',
        details: { error: error.message }
      };
    }
  }

  /**
   * Call Apple's receipt verification API
   */
  async callAppleAPI(receiptData, environment) {
    const url = this.appleReceiptVerifyUrls[environment];
    const requestBody = {
      'receipt-data': receiptData,
      'password': config.APPLE_SHARED_SECRET, // Required for auto-renewable subscriptions
      'exclude-old-transactions': true
    };

    const response = await axios.post(url, requestBody, {
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json'
      }
    });

    return response.data;
  }

  /**
   * Get human-readable Apple error message
   */
  getAppleErrorMessage(status) {
    const errorMessages = {
      21000: 'The request to the App Store was not made using the HTTP POST request method.',
      21001: 'This status code is no longer sent by the App Store.',
      21002: 'The data in the receipt-data property was malformed or the service experienced a temporary issue.',
      21003: 'The receipt could not be authenticated.',
      21004: 'The shared secret you provided does not match the shared secret on file for your account.',
      21005: 'The receipt server was temporarily unable to provide the receipt.',
      21006: 'This receipt is valid but the subscription has expired.',
      21007: 'This receipt is from the sandbox but it was sent to the production environment for verification.',
      21008: 'This receipt is from the production environment but it was sent to the sandbox environment for verification.',
      21009: 'Internal data access error.',
      21010: 'The user account cannot be found or has been deleted.'
    };

    return errorMessages[status] || `Unknown error (status: ${status})`;
  }

  /**
   * Validate Google Play Store receipt
   * @param {string} purchaseToken - Purchase token from Google Play
   * @param {string} productId - Product ID being verified
   * @param {boolean} isSubscription - Whether this is a subscription product
   * @returns {Object} Validation result
   */
  async validateGooglePlayReceipt(purchaseToken, productId, isSubscription = false) {
    logger.info('Validating Google Play receipt', { productId, isSubscription });

    try {
      // Get access token for Google Play API
      const accessToken = await this.getGooglePlayAccessToken();
      
      if (!accessToken) {
        throw new Error('Unable to obtain Google Play API access token');
      }

      const packageName = config.GOOGLE_PLAY_PACKAGE_NAME;
      let apiUrl;
      
      if (isSubscription) {
        apiUrl = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/subscriptions/${productId}/tokens/${purchaseToken}`;
      } else {
        apiUrl = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/purchases/products/${productId}/tokens/${purchaseToken}`;
      }

      const response = await axios.get(apiUrl, {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      });

      const purchaseData = response.data;

      // Validate purchase state
      if (isSubscription) {
        return this.validateGoogleSubscription(purchaseData, productId, purchaseToken);
      } else {
        return this.validateGoogleProduct(purchaseData, productId, purchaseToken);
      }

    } catch (error) {
      logger.error('Google Play receipt validation failed:', error);
      
      if (error.response?.status === 404) {
        return {
          valid: false,
          error: 'Purchase not found',
          details: { error: 'Invalid purchase token or product ID' }
        };
      }

      return {
        valid: false,
        error: 'Receipt validation service error',
        details: { error: error.message }
      };
    }
  }

  /**
   * Validate Google Play subscription
   */
  validateGoogleSubscription(purchaseData, productId, purchaseToken) {
    const {
      startTimeMillis,
      expiryTimeMillis,
      autoRenewing,
      orderId,
      purchaseState,
      paymentState
    } = purchaseData;

    // Check if subscription is valid
    const isValid = purchaseState === 0 && paymentState === 1; // purchased and payment received
    const expirationDate = new Date(parseInt(expiryTimeMillis));
    const isExpired = expirationDate < new Date();
    
    let subscriptionStatus = 'unknown';
    if (isValid) {
      subscriptionStatus = isExpired ? 'expired' : 'active';
    } else {
      subscriptionStatus = 'invalid';
    }

    return {
      valid: isValid,
      transactionId: orderId,
      originalTransactionId: orderId,
      productId,
      purchaseDate: new Date(parseInt(startTimeMillis)),
      expirationDate,
      subscriptionStatus,
      autoRenew: autoRenewing,
      receiptData: purchaseData
    };
  }

  /**
   * Validate Google Play one-time product
   */
  validateGoogleProduct(purchaseData, productId, purchaseToken) {
    const {
      orderId,
      purchaseTimeMillis,
      purchaseState,
      consumptionState
    } = purchaseData;

    // Check if purchase is valid (purchased = 0)
    const isValid = purchaseState === 0;

    return {
      valid: isValid,
      transactionId: orderId,
      originalTransactionId: orderId,
      productId,
      purchaseDate: new Date(parseInt(purchaseTimeMillis)),
      consumptionState,
      receiptData: purchaseData
    };
  }

  /**
   * Get Google Play API access token using service account
   */
  async getGooglePlayAccessToken() {
    // Check if we have a valid cached token
    if (this.googlePlayAccessToken && this.googlePlayTokenExpiry && 
        new Date() < this.googlePlayTokenExpiry) {
      return this.googlePlayAccessToken;
    }

    try {
      if (!config.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY) {
        throw new Error('Google Play service account key not configured');
      }

      const serviceAccount = JSON.parse(config.GOOGLE_PLAY_SERVICE_ACCOUNT_KEY);
      
      // Create JWT for authentication
      const now = Math.floor(Date.now() / 1000);
      const payload = {
        iss: serviceAccount.client_email,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600 // 1 hour
      };

      const jwtToken = jwt.sign(payload, serviceAccount.private_key, {
        algorithm: 'RS256'
      });

      // Exchange JWT for access token
      const response = await axios.post('https://oauth2.googleapis.com/token', {
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwtToken
      }, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        timeout: 30000
      });

      const { access_token, expires_in } = response.data;
      
      // Cache the token
      this.googlePlayAccessToken = access_token;
      this.googlePlayTokenExpiry = new Date(Date.now() + (expires_in * 1000) - 60000); // Expire 1 minute early

      logger.info('Google Play access token obtained successfully');
      return access_token;

    } catch (error) {
      logger.error('Failed to obtain Google Play access token:', error);
      return null;
    }
  }

  /**
   * Verify webhook signature from Apple
   */
  verifyAppleWebhookSignature(payload, signature) {
    if (!config.APPLE_WEBHOOK_SECRET) {
      logger.warn('Apple webhook secret not configured');
      return false;
    }

    try {
      const expectedSignature = crypto
        .createHmac('sha256', config.APPLE_WEBHOOK_SECRET)
        .update(payload)
        .digest('hex');

      return crypto.timingSafeEqual(
        Buffer.from(signature, 'hex'),
        Buffer.from(expectedSignature, 'hex')
      );
    } catch (error) {
      logger.error('Apple webhook signature verification failed:', error);
      return false;
    }
  }

  /**
   * Verify webhook signature from Google Play
   */
  verifyGooglePlayWebhookSignature(payload, signature) {
    if (!config.GOOGLE_PLAY_WEBHOOK_SECRET) {
      logger.warn('Google Play webhook secret not configured');
      return false;
    }

    try {
      const expectedSignature = crypto
        .createHmac('sha256', config.GOOGLE_PLAY_WEBHOOK_SECRET)
        .update(payload)
        .digest('base64');

      return signature === expectedSignature;
    } catch (error) {
      logger.error('Google Play webhook signature verification failed:', error);
      return false;
    }
  }

  /**
   * Parse Apple Server-to-Server notification
   */
  parseAppleNotification(payload) {
    try {
      const data = JSON.parse(payload);
      const { notification_type, unified_receipt } = data;
      
      return {
        notificationType: notification_type,
        receipt: unified_receipt,
        environment: data.environment,
        autoRenewProductId: data.auto_renew_product_id,
        autoRenewStatus: data.auto_renew_status
      };
    } catch (error) {
      logger.error('Failed to parse Apple notification:', error);
      return null;
    }
  }

  /**
   * Parse Google Play Real-time Developer Notification
   */
  parseGooglePlayNotification(payload) {
    try {
      const data = JSON.parse(payload);
      const { message } = data;
      
      if (!message?.data) {
        return null;
      }

      // Decode base64 message data
      const notificationData = JSON.parse(Buffer.from(message.data, 'base64').toString());
      
      return {
        version: notificationData.version,
        packageName: notificationData.packageName,
        eventTimeMillis: notificationData.eventTimeMillis,
        subscriptionNotification: notificationData.subscriptionNotification,
        oneTimeProductNotification: notificationData.oneTimeProductNotification
      };
    } catch (error) {
      logger.error('Failed to parse Google Play notification:', error);
      return null;
    }
  }

  /**
   * Health check for payment validation services
   */
  async healthCheck() {
    const health = {
      status: 'healthy',
      services: {},
      timestamp: new Date().toISOString()
    };

    try {
      // Check Apple receipt validation
      try {
        await axios.get(this.appleReceiptVerifyUrls.production, { timeout: 5000 });
        health.services.apple = 'reachable';
      } catch (error) {
        // Expected to fail with 405 Method Not Allowed, which means service is up
        if (error.response?.status === 405) {
          health.services.apple = 'reachable';
        } else {
          health.services.apple = 'unreachable';
          health.status = 'degraded';
        }
      }

      // Check Google Play API access
      try {
        const token = await this.getGooglePlayAccessToken();
        health.services.googlePlay = token ? 'available' : 'unavailable';
        if (!token) {
          health.status = 'degraded';
        }
      } catch (error) {
        health.services.googlePlay = 'unavailable';
        health.status = 'degraded';
      }

      return health;

    } catch (error) {
      logger.error('Payment validator health check failed:', error);
      return {
        status: 'unhealthy',
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Validate receipt format and basic structure
   */
  validateReceiptFormat(receipt, platform) {
    if (!receipt || typeof receipt !== 'string') {
      return { valid: false, error: 'Receipt must be a non-empty string' };
    }

    if (platform === 'ios') {
      // iOS receipts should be base64 encoded
      try {
        Buffer.from(receipt, 'base64');
        return { valid: true };
      } catch (error) {
        return { valid: false, error: 'iOS receipt must be valid base64 encoded data' };
      }
    }

    if (platform === 'android') {
      // Android purchase tokens are typically long strings
      if (receipt.length < 50) {
        return { valid: false, error: 'Android purchase token appears to be too short' };
      }
      return { valid: true };
    }

    return { valid: false, error: 'Unsupported platform' };
  }
}

// Export singleton instance
module.exports = new PaymentValidator();