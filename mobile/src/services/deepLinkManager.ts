import * as Linking from 'expo-linking';
import { NavigationContainerRef } from '@react-navigation/native';
import { MMKV } from 'react-native-mmkv';
import { useAppStore } from '../store';

// Storage for deep link analytics
const deepLinkStorage = new MMKV({
  id: 'deep-links',
  encryptionKey: 'deep-link-key'
});

// Deep link configuration
export const deepLinkConfig = {
  prefixes: [
    'nanobananatryonai://',
    'https://tryon.nanobanana.app',
    'https://app.nanobanana.com'
  ],
  config: {
    screens: {
      // Main navigation screens
      Home: '',
      Wardrobe: 'wardrobe',
      Camera: 'camera',
      MyLooks: 'my-looks',
      Settings: 'settings',
      
      // Try-On flow screens
      TryOnResult: {
        path: 'try-on/:resultId',
        parse: {
          resultId: (resultId: string) => resultId
        }
      },
      OutfitCapture: 'capture',
      Preview: 'preview',
      
      // Wardrobe screens
      WardrobeItem: {
        path: 'wardrobe/item/:itemId',
        parse: {
          itemId: (itemId: string) => itemId
        }
      },
      
      // Social and sharing screens
      SharedLook: {
        path: 'shared/:lookId',
        parse: {
          lookId: (lookId: string) => lookId
        }
      },
      Profile: {
        path: 'profile/:userId?',
        parse: {
          userId: (userId: string) => userId || null
        }
      },
      
      // Authentication screens
      SignIn: 'auth/signin',
      SignUp: 'auth/signup',
      ForgotPassword: 'auth/forgot-password',
      ResetPassword: {
        path: 'auth/reset-password/:token',
        parse: {
          token: (token: string) => token
        }
      },
      
      // Onboarding and help
      Onboarding: 'onboarding',
      Help: 'help',
      Support: 'support',
      
      // E-commerce integration
      Product: {
        path: 'product/:productId',
        parse: {
          productId: (productId: string) => productId
        }
      },
      ShopLook: {
        path: 'shop/:lookId',
        parse: {
          lookId: (lookId: string) => lookId
        }
      },
      
      // Special features
      AIStyleAnalysis: {
        path: 'ai/style-analysis/:imageId',
        parse: {
          imageId: (imageId: string) => imageId
        }
      },
      Recommendations: {
        path: 'recommendations/:category?',
        parse: {
          category: (category: string) => category || 'all'
        }
      }
    }
  }
};

export interface DeepLinkEvent {
  url: string;
  timestamp: number;
  source: 'app' | 'web' | 'notification' | 'share' | 'unknown';
  userId?: string;
  sessionId?: string;
  metadata?: Record<string, any>;
}

export interface ParsedDeepLink {
  screen: string;
  params: Record<string, any>;
  queryParams: Record<string, any>;
  isValid: boolean;
  requiresAuth: boolean;
  metadata: {
    campaign?: string;
    source?: string;
    medium?: string;
    content?: string;
  };
}

class DeepLinkManager {
  private navigationRef: NavigationContainerRef<any> | null = null;
  private pendingLink: string | null = null;
  private isInitialized = false;
  private linkingSubscription: any = null;

  async initialize(navigationRef: NavigationContainerRef<any>): Promise<void> {
    this.navigationRef = navigationRef;
    
    try {
      // Handle initial URL (app launched via deep link)
      const initialUrl = await Linking.getInitialURL();
      if (initialUrl) {
        console.log('App launched with deep link:', initialUrl);
        await this.handleDeepLink(initialUrl, 'app');
      }

      // Listen for incoming URLs
      this.linkingSubscription = Linking.addEventListener('url', (event) => {
        console.log('Deep link received:', event.url);
        this.handleDeepLink(event.url, 'app');
      });

      this.isInitialized = true;
      console.log('Deep Link Manager initialized');
    } catch (error) {
      console.error('Failed to initialize Deep Link Manager:', error);
      throw error;
    }
  }

  async handleDeepLink(url: string, source: DeepLinkEvent['source'] = 'unknown'): Promise<void> {
    try {
      // Log deep link event for analytics
      this.logDeepLinkEvent(url, source);

      // Parse the deep link
      const parsed = this.parseDeepLink(url);
      
      if (!parsed.isValid) {
        console.warn('Invalid deep link:', url);
        this.handleInvalidLink(url);
        return;
      }

      // Check if user is authenticated for protected routes
      const { isAuthenticated, user } = useAppStore.getState();
      
      if (parsed.requiresAuth && !isAuthenticated) {
        console.log('Deep link requires authentication, storing for later');
        this.pendingLink = url;
        this.navigateToAuth();
        return;
      }

      // Navigate to the target screen
      await this.navigateToScreen(parsed);
      
      // Handle special deep link actions
      this.handleSpecialActions(parsed);

    } catch (error) {
      console.error('Error handling deep link:', error);
      this.handleLinkError(url, error);
    }
  }

  parseDeepLink(url: string): ParsedDeepLink {
    try {
      // Parse URL using Expo Linking
      const parsed = Linking.parse(url);
      const { path = '', queryParams = {} } = parsed;

      // Extract campaign tracking parameters
      const metadata = {
        campaign: queryParams.utm_campaign as string,
        source: queryParams.utm_source as string,
        medium: queryParams.utm_medium as string,
        content: queryParams.utm_content as string
      };

      // Clean query params of UTM parameters
      const cleanParams = { ...queryParams };
      Object.keys(cleanParams).forEach(key => {
        if (key.startsWith('utm_')) {
          delete cleanParams[key];
        }
      });

      // Determine screen and params based on path
      const routeInfo = this.matchRoute(path);
      
      return {
        screen: routeInfo.screen,
        params: routeInfo.params,
        queryParams: cleanParams,
        isValid: routeInfo.isValid,
        requiresAuth: this.requiresAuthentication(routeInfo.screen),
        metadata
      };
    } catch (error) {
      console.error('Error parsing deep link:', error);
      return {
        screen: 'Home',
        params: {},
        queryParams: {},
        isValid: false,
        requiresAuth: false,
        metadata: {}
      };
    }
  }

  private matchRoute(path: string): { screen: string; params: Record<string, any>; isValid: boolean } {
    // Remove leading slash
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    
    // Define route patterns
    const routes = [
      { pattern: /^$/, screen: 'Home' },
      { pattern: /^wardrobe$/, screen: 'Wardrobe' },
      { pattern: /^camera$/, screen: 'Camera' },
      { pattern: /^my-looks$/, screen: 'MyLooks' },
      { pattern: /^settings$/, screen: 'Settings' },
      { pattern: /^try-on\/([^/]+)$/, screen: 'TryOnResult', params: ['resultId'] },
      { pattern: /^capture$/, screen: 'OutfitCapture' },
      { pattern: /^preview$/, screen: 'Preview' },
      { pattern: /^wardrobe\/item\/([^/]+)$/, screen: 'WardrobeItem', params: ['itemId'] },
      { pattern: /^shared\/([^/]+)$/, screen: 'SharedLook', params: ['lookId'] },
      { pattern: /^profile(?:\/([^/]+))?$/, screen: 'Profile', params: ['userId'] },
      { pattern: /^auth\/signin$/, screen: 'SignIn' },
      { pattern: /^auth\/signup$/, screen: 'SignUp' },
      { pattern: /^auth\/forgot-password$/, screen: 'ForgotPassword' },
      { pattern: /^auth\/reset-password\/([^/]+)$/, screen: 'ResetPassword', params: ['token'] },
      { pattern: /^onboarding$/, screen: 'Onboarding' },
      { pattern: /^help$/, screen: 'Help' },
      { pattern: /^support$/, screen: 'Support' },
      { pattern: /^product\/([^/]+)$/, screen: 'Product', params: ['productId'] },
      { pattern: /^shop\/([^/]+)$/, screen: 'ShopLook', params: ['lookId'] },
      { pattern: /^ai\/style-analysis\/([^/]+)$/, screen: 'AIStyleAnalysis', params: ['imageId'] },
      { pattern: /^recommendations(?:\/([^/]+))?$/, screen: 'Recommendations', params: ['category'] }
    ];

    for (const route of routes) {
      const match = cleanPath.match(route.pattern);
      if (match) {
        const params: Record<string, any> = {};
        
        if (route.params && match.length > 1) {
          route.params.forEach((paramName, index) => {
            params[paramName] = match[index + 1];
          });
        }

        return {
          screen: route.screen,
          params,
          isValid: true
        };
      }
    }

    // No match found
    return {
      screen: 'Home',
      params: {},
      isValid: false
    };
  }

  private requiresAuthentication(screen: string): boolean {
    const authRequiredScreens = [
      'Wardrobe',
      'WardrobeItem',
      'MyLooks',
      'TryOnResult',
      'Profile',
      'Settings',
      'AIStyleAnalysis',
      'Recommendations'
    ];

    return authRequiredScreens.includes(screen);
  }

  private async navigateToScreen(parsed: ParsedDeepLink): Promise<void> {
    if (!this.navigationRef?.isReady()) {
      console.warn('Navigation not ready, storing pending link');
      this.pendingLink = Linking.createURL(parsed.screen, parsed.params);
      return;
    }

    try {
      // Use navigation ref to navigate
      this.navigationRef.navigate(parsed.screen as never, parsed.params as never);
      
      // Update app state with current screen
      useAppStore.getState().setActiveScreen(parsed.screen);
      
      console.log(`Navigated to: ${parsed.screen}`, parsed.params);
    } catch (error) {
      console.error('Navigation error:', error);
      // Fallback to home screen
      this.navigationRef.navigate('Home' as never);
    }
  }

  private navigateToAuth(): void {
    if (this.navigationRef?.isReady()) {
      this.navigationRef.navigate('SignIn' as never);
    }
  }

  private handleSpecialActions(parsed: ParsedDeepLink): void {
    const { screen, params, metadata } = parsed;

    // Handle campaign tracking
    if (metadata.campaign) {
      this.trackCampaign(metadata);
    }

    // Handle screen-specific actions
    switch (screen) {
      case 'SharedLook':
        this.handleSharedLook(params.lookId);
        break;
      case 'Product':
        this.handleProductView(params.productId);
        break;
      case 'TryOnResult':
        this.handleTryOnResult(params.resultId);
        break;
      case 'ResetPassword':
        this.handlePasswordReset(params.token);
        break;
    }
  }

  private handleSharedLook(lookId: string): void {
    console.log('Handling shared look:', lookId);
    // Implement shared look handling logic
  }

  private handleProductView(productId: string): void {
    console.log('Handling product view:', productId);
    // Implement product view tracking logic
  }

  private handleTryOnResult(resultId: string): void {
    console.log('Handling try-on result:', resultId);
    // Implement try-on result handling logic
  }

  private handlePasswordReset(token: string): void {
    console.log('Handling password reset:', token);
    // Implement password reset logic
  }

  private trackCampaign(metadata: ParsedDeepLink['metadata']): void {
    console.log('Tracking campaign:', metadata);
    // Implement campaign tracking logic
    
    // Store campaign data for analytics
    try {
      const campaigns = this.getCampaignHistory();
      campaigns.unshift({
        ...metadata,
        timestamp: Date.now()
      });
      
      // Keep only last 50 campaigns
      const trimmed = campaigns.slice(0, 50);
      deepLinkStorage.set('campaigns', JSON.stringify(trimmed));
    } catch (error) {
      console.error('Error tracking campaign:', error);
    }
  }

  private logDeepLinkEvent(url: string, source: DeepLinkEvent['source']): void {
    try {
      const { user } = useAppStore.getState();
      const event: DeepLinkEvent = {
        url,
        timestamp: Date.now(),
        source,
        userId: user?.id,
        sessionId: this.generateSessionId()
      };

      // Store event for analytics
      const events = this.getDeepLinkEvents();
      events.unshift(event);
      
      // Keep only last 100 events
      const trimmed = events.slice(0, 100);
      deepLinkStorage.set('events', JSON.stringify(trimmed));
      
      console.log('Deep link event logged:', event);
    } catch (error) {
      console.error('Error logging deep link event:', error);
    }
  }

  private handleInvalidLink(url: string): void {
    console.warn('Invalid deep link, navigating to home');
    if (this.navigationRef?.isReady()) {
      this.navigationRef.navigate('Home' as never);
    }
  }

  private handleLinkError(url: string, error: any): void {
    console.error('Deep link error:', error);
    
    // Log error for debugging
    useAppStore.getState().addError({
      message: `Deep link error: ${error.message}`,
      severity: 'medium'
    });

    // Navigate to home as fallback
    if (this.navigationRef?.isReady()) {
      this.navigationRef.navigate('Home' as never);
    }
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Public API methods

  async processPendingLink(): Promise<void> {
    if (this.pendingLink && this.navigationRef?.isReady()) {
      const link = this.pendingLink;
      this.pendingLink = null;
      await this.handleDeepLink(link, 'app');
    }
  }

  createShareLink(screen: string, params: Record<string, any> = {}, options?: {
    campaign?: string;
    source?: string;
    medium?: string;
    content?: string;
  }): string {
    try {
      const queryParams: Record<string, string> = {};
      
      // Add campaign tracking parameters
      if (options) {
        if (options.campaign) queryParams.utm_campaign = options.campaign;
        if (options.source) queryParams.utm_source = options.source;
        if (options.medium) queryParams.utm_medium = options.medium;
        if (options.content) queryParams.utm_content = options.content;
      }

      const url = Linking.createURL(screen, { ...params, ...queryParams });
      console.log('Created share link:', url);
      return url;
    } catch (error) {
      console.error('Error creating share link:', error);
      return Linking.createURL('');
    }
  }

  getDeepLinkEvents(): DeepLinkEvent[] {
    try {
      const events = deepLinkStorage.getString('events');
      return events ? JSON.parse(events) : [];
    } catch (error) {
      console.error('Error getting deep link events:', error);
      return [];
    }
  }

  getCampaignHistory(): any[] {
    try {
      const campaigns = deepLinkStorage.getString('campaigns');
      return campaigns ? JSON.parse(campaigns) : [];
    } catch (error) {
      console.error('Error getting campaign history:', error);
      return [];
    }
  }

  clearAnalytics(): void {
    try {
      deepLinkStorage.delete('events');
      deepLinkStorage.delete('campaigns');
      console.log('Deep link analytics cleared');
    } catch (error) {
      console.error('Error clearing analytics:', error);
    }
  }

  async canOpenURL(url: string): Promise<boolean> {
    try {
      return await Linking.canOpenURL(url);
    } catch (error) {
      console.error('Error checking URL:', error);
      return false;
    }
  }

  async openURL(url: string): Promise<void> {
    try {
      const canOpen = await this.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
        console.log('Opened external URL:', url);
      } else {
        throw new Error('Cannot open URL');
      }
    } catch (error) {
      console.error('Error opening URL:', error);
      throw error;
    }
  }

  destroy(): void {
    if (this.linkingSubscription) {
      this.linkingSubscription.remove();
      this.linkingSubscription = null;
    }
    
    this.navigationRef = null;
    this.pendingLink = null;
    this.isInitialized = false;
    
    console.log('Deep Link Manager destroyed');
  }
}

// Export singleton instance
export const deepLinkManager = new DeepLinkManager();

// React hook for deep linking functionality
export const useDeepLinks = () => {
  return {
    createShareLink: deepLinkManager.createShareLink.bind(deepLinkManager),
    getEvents: deepLinkManager.getDeepLinkEvents.bind(deepLinkManager),
    getCampaignHistory: deepLinkManager.getCampaignHistory.bind(deepLinkManager),
    clearAnalytics: deepLinkManager.clearAnalytics.bind(deepLinkManager),
    canOpenURL: deepLinkManager.canOpenURL.bind(deepLinkManager),
    openURL: deepLinkManager.openURL.bind(deepLinkManager),
    processPendingLink: deepLinkManager.processPendingLink.bind(deepLinkManager)
  };
};

export default deepLinkManager;