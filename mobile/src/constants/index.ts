// App configuration
export const APP_CONFIG = {
  name: 'StyleTryOn',
  version: '1.0.0',
  apiTimeout: 30000,
  maxTryOnHistory: 50,
  freeTryOnLimit: 3, // Conversion optimized: 3 free tries
  cacheExpiration: 24 * 60 * 60 * 1000, // 24 hours
  socialProof: {
    userCount: '50,000+',
    rating: 4.8,
    reviewCount: '2,500+',
  },
};

// Re-export theme elements for backward compatibility
export { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOWS, ANIMATIONS } from '../theme/theme';

// Screen dimensions (typical phone sizes)
export const SCREEN = {
  maxWidth: 428, // iPhone 12/13 Pro Max width
  minWidth: 320, // iPhone SE width
  headerHeight: 64,
  tabBarHeight: 82,
};

// API endpoints (relative to base URL)
export const API_ENDPOINTS = {
  auth: {
    login: '/auth/login',
    register: '/auth/register',
    logout: '/auth/logout',
    refresh: '/auth/refresh',
  },
  tryOn: {
    process: '/try-on/process',
    history: '/try-on/history',
    delete: '/try-on/:id',
    share: '/try-on/share/:id',
  },
  wardrobe: {
    items: '/wardrobe/items',
    add: '/wardrobe/add',
    delete: '/wardrobe/:id',
    categories: '/wardrobe/categories',
  },
  subscription: {
    plans: '/subscription/plans',
    subscribe: '/subscription/subscribe',
    cancel: '/subscription/cancel',
    status: '/subscription/status',
  },
  user: {
    profile: '/user/profile',
    preferences: '/user/preferences',
    looks: '/user/looks',
  },
};

// Subscription plans - Conversion optimized
export const SUBSCRIPTION_PLANS = {
  free: {
    id: 'free',
    name: 'Free Trial',
    price: 0,
    tryOnLimit: 3,
    features: ['3 free try-ons', 'Basic outfit matching', 'Save favorites'],
    cta: 'Start Free Trial',
  },
  weekly: {
    id: 'premium_weekly',
    name: 'Weekly Pro',
    price: 1.99,
    period: 'weekly',
    originalPrice: 4.99,
    discount: '60% OFF',
    tryOnLimit: -1, // unlimited
    features: [
      'Unlimited try-ons',
      'AI styling suggestions',
      'HD quality results',
      'Advanced body fitting',
      'Share & save looks',
      'Priority support',
    ],
    popular: false,
    cta: 'Try 7 Days Free',
  },
  monthly: {
    id: 'premium_monthly',
    name: 'Monthly Pro',
    price: 5.99,
    period: 'monthly',
    originalPrice: 9.99,
    discount: '40% OFF',
    tryOnLimit: -1,
    features: [
      'Everything in Weekly',
      'Personal stylist chat',
      'Wardrobe organization',
      'Shopping recommendations',
      'Early access to features',
    ],
    popular: true,
    cta: 'Start Free Trial',
    badge: 'Most Popular',
  },
};

// Error messages - Fashion focused
export const ERROR_MESSAGES = {
  network: 'Check your connection and try again.',
  camera: 'Camera access needed for try-on. Please allow in settings.',
  tryOn: 'Try-on failed. Please try with better lighting.',
  subscription: 'Payment issue. Please try again or contact support.',
  auth: 'Sign in required. Please log in to continue.',
  upload: 'Photo upload failed. Please try again.',
  processing: 'Processing failed. Please try with a clearer photo.',
  generic: 'Something went wrong. Our team has been notified.',
  offline: 'You\'re offline. Some features may not work.',
  boundary: 'This screen encountered an unexpected error.',
  recovery: 'Don\'t worry, your data is safe. Try again or go back.',
};

// Success messages - Fashion focused
export const SUCCESS_MESSAGES = {
  tryOn: 'Looking amazing! Try-on complete.',
  subscription: 'Welcome to StyleTryOn Pro! Unlimited tries await.',
  settings: 'Preferences saved!',
  auth: 'Welcome to StyleTryOn!',
  share: 'Look shared successfully!',
  save: 'Added to your wardrobe!',
};

// Onboarding content
export const ONBOARDING_STEPS = [
  {
    id: 1,
    title: 'Try On Any Outfit',
    subtitle: 'See how clothes look on you before buying',
    animation: 'try-on-demo',
    cta: 'Continue',
  },
  {
    id: 2,
    title: 'AI-Powered Styling',
    subtitle: 'Get personalized outfit recommendations',
    animation: 'ai-styling',
    cta: 'Continue',
  },
  {
    id: 3,
    title: 'Build Your Wardrobe',
    subtitle: 'Save, organize, and share your favorite looks',
    animation: 'wardrobe-build',
    cta: 'Get Started',
  },
];

// Conversion optimization constants
export const CONVERSION = {
  freeTriesRemaining: {
    high: 3,
    medium: 2, 
    low: 1,
    none: 0,
  },
  urgencyMessages: [
    'Limited time: 60% off first week!',
    'Join 50,000+ fashion lovers',
    'Only 2 days left for this price',
  ],
  socialProof: [
    '"This app changed how I shop!" - Sarah M.',
    '"Saved me so much time and money" - Alex K.',
    '"Love seeing outfits before buying" - Maria L.',
  ],
};