import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { MMKV } from 'react-native-mmkv';
import { useAppStore } from '../store';

// Storage for notification data
const notificationStorage = new MMKV({
  id: 'notifications',
  encryptionKey: 'notifications-key'
});

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    const { settings } = useAppStore.getState();
    
    return {
      shouldShowAlert: settings.notifications,
      shouldPlaySound: settings.notifications,
      shouldSetBadge: settings.notifications,
      priority: Notifications.AndroidNotificationPriority.HIGH,
    };
  },
  handleSuccess: (notificationId) => {
    console.log('Notification handled successfully:', notificationId);
  },
  handleError: (error) => {
    console.error('Notification handling error:', error);
  }
});

export interface NotificationData {
  title: string;
  body: string;
  data?: Record<string, any>;
  sound?: string;
  badge?: number;
  categoryId?: string;
  priority?: 'min' | 'low' | 'default' | 'high' | 'max';
  sticky?: boolean;
  autoDismiss?: boolean;
  vibrate?: boolean | number[];
  color?: string;
  icon?: string;
  image?: string;
  actions?: NotificationAction[];
}

export interface NotificationAction {
  id: string;
  title: string;
  icon?: string;
  destructive?: boolean;
  authenticationRequired?: boolean;
  foreground?: boolean;
}

export interface ScheduledNotification {
  id: string;
  content: NotificationData;
  trigger: {
    type: 'time' | 'interval' | 'calendar' | 'location';
    date?: Date;
    seconds?: number;
    hour?: number;
    minute?: number;
    repeats?: boolean;
    weekday?: number;
    day?: number;
    month?: number;
  };
}

export interface NotificationCategory {
  id: string;
  actions: NotificationAction[];
  options?: {
    customDismissAction?: boolean;
    allowInCarPlay?: boolean;
    showTitle?: boolean;
    showSubtitle?: boolean;
    allowAnnouncement?: boolean;
  };
}

// Predefined notification categories
const notificationCategories: NotificationCategory[] = [
  {
    id: 'try_on_complete',
    actions: [
      {
        id: 'view_result',
        title: 'View Result',
        foreground: true,
        icon: 'visibility'
      },
      {
        id: 'share_result',
        title: 'Share',
        foreground: false,
        icon: 'share'
      },
      {
        id: 'save_to_wardrobe',
        title: 'Save to Wardrobe',
        foreground: false,
        icon: 'favorite'
      }
    ]
  },
  {
    id: 'wardrobe_reminder',
    actions: [
      {
        id: 'open_wardrobe',
        title: 'Open Wardrobe',
        foreground: true,
        icon: 'wardrobe'
      },
      {
        id: 'snooze',
        title: 'Remind Later',
        foreground: false,
        icon: 'snooze'
      }
    ]
  },
  {
    id: 'style_recommendation',
    actions: [
      {
        id: 'view_recommendations',
        title: 'View Suggestions',
        foreground: true,
        icon: 'lightbulb'
      },
      {
        id: 'dismiss',
        title: 'Not Interested',
        foreground: false,
        icon: 'close',
        destructive: true
      }
    ]
  },
  {
    id: 'social_activity',
    actions: [
      {
        id: 'view_activity',
        title: 'View',
        foreground: true,
        icon: 'people'
      },
      {
        id: 'respond',
        title: 'Respond',
        foreground: true,
        icon: 'reply',
        authenticationRequired: true
      }
    ]
  }
];

class NotificationManager {
  private isInitialized = false;
  private expoPushToken: string | null = null;
  private devicePushToken: Notifications.DevicePushToken | null = null;
  private notificationListeners: (() => void)[] = [];

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Set notification categories
      await this.setNotificationCategories();
      
      // Request permissions and get push token
      await this.registerForPushNotifications();
      
      // Set up notification listeners
      this.setupNotificationListeners();
      
      // Sync notification settings
      await this.syncNotificationSettings();
      
      this.isInitialized = true;
      console.log('Notification Manager initialized successfully');
    } catch (error) {
      console.error('Failed to initialize Notification Manager:', error);
      throw error;
    }
  }

  private async setNotificationCategories(): Promise<void> {
    try {
      for (const category of notificationCategories) {
        await Notifications.setNotificationCategoryAsync(
          category.id,
          category.actions.map(action => ({
            identifier: action.id,
            buttonTitle: action.title,
            options: {
              isDestructive: action.destructive || false,
              isAuthenticationRequired: action.authenticationRequired || false,
              opensAppToForeground: action.foreground || false
            }
          })),
          category.options
        );
      }
      console.log('Notification categories set successfully');
    } catch (error) {
      console.error('Failed to set notification categories:', error);
    }
  }

  private async registerForPushNotifications(): Promise<void> {
    if (!Device.isDevice) {
      console.warn('Must use physical device for push notifications');
      return;
    }

    try {
      // Check existing permissions
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      // Request permissions if not granted
      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync({
          ios: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
            allowAnnouncements: true,
            allowCriticalAlerts: false,
            provideAppNotificationSettings: true,
            allowProvisional: false
          },
          android: {
            allowAlert: true,
            allowBadge: true,
            allowSound: true,
            allowAnnouncements: true
          }
        });
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        console.warn('Push notification permissions not granted');
        return;
      }

      // Get device push token
      this.devicePushToken = await Notifications.getDevicePushTokenAsync();
      
      // Get Expo push token
      if (Constants.expoConfig?.extra?.eas?.projectId) {
        const expoPushToken = await Notifications.getExpoPushTokenAsync({
          projectId: Constants.expoConfig.extra.eas.projectId
        });
        this.expoPushToken = expoPushToken.data;
        
        // Store push token
        notificationStorage.set('expoPushToken', this.expoPushToken);
        notificationStorage.set('devicePushToken', JSON.stringify(this.devicePushToken));
        
        console.log('Push tokens registered:', {
          expo: this.expoPushToken.substring(0, 20) + '...',
          device: this.devicePushToken.type
        });
      }
    } catch (error) {
      console.error('Failed to register for push notifications:', error);
      throw error;
    }
  }

  private setupNotificationListeners(): void {
    // Handle notification received while app is foregrounded
    const receivedListener = Notifications.addNotificationReceivedListener(notification => {
      console.log('Notification received:', notification);
      
      // Store notification for history
      this.storeNotificationHistory(notification);
      
      // Handle specific notification types
      this.handleNotificationReceived(notification);
    });

    // Handle notification response (user tapped notification)
    const responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      console.log('Notification response:', response);
      this.handleNotificationResponse(response);
    });

    // Store listeners for cleanup
    this.notificationListeners.push(
      () => receivedListener.remove(),
      () => responseListener.remove()
    );
  }

  private handleNotificationReceived(notification: Notifications.Notification): void {
    const { data, categoryId } = notification.request.content;
    
    // Update app state based on notification type
    const { addError } = useAppStore.getState();
    
    try {
      // Handle different notification types
      switch (categoryId) {
        case 'try_on_complete':
          // Update try-on results in store
          if (data?.resultId) {
            // Fetch and update try-on result
            console.log('Try-on completed:', data.resultId);
          }
          break;
          
        case 'wardrobe_reminder':
          // Show wardrobe reminder
          console.log('Wardrobe reminder');
          break;
          
        case 'style_recommendation':
          // Handle style recommendations
          if (data?.recommendations) {
            console.log('New style recommendations received');
          }
          break;
          
        case 'social_activity':
          // Handle social notifications
          if (data?.activityType) {
            console.log('Social activity:', data.activityType);
          }
          break;
          
        default:
          console.log('Generic notification received');
      }
    } catch (error) {
      console.error('Error handling notification:', error);
      addError({
        message: 'Failed to process notification',
        severity: 'low'
      });
    }
  }

  private handleNotificationResponse(response: Notifications.NotificationResponse): void {
    const { actionIdentifier, userText, notification } = response;
    const { data } = notification.request.content;
    
    console.log('Notification action:', actionIdentifier, data);
    
    // Handle notification actions
    switch (actionIdentifier) {
      case 'view_result':
        // Navigate to result screen
        this.navigateToScreen('TryOnResult', { resultId: data?.resultId });
        break;
        
      case 'share_result':
        // Share result
        this.shareResult(data?.resultId);
        break;
        
      case 'save_to_wardrobe':
        // Save to wardrobe
        this.saveToWardrobe(data?.resultId);
        break;
        
      case 'open_wardrobe':
        // Navigate to wardrobe
        this.navigateToScreen('Wardrobe');
        break;
        
      case 'view_recommendations':
        // Navigate to recommendations
        this.navigateToScreen('Recommendations', { type: data?.recommendationType });
        break;
        
      case 'view_activity':
        // Navigate to social activity
        this.navigateToScreen('Social', { activityId: data?.activityId });
        break;
        
      case 'respond':
        // Handle social response
        if (userText) {
          this.handleSocialResponse(data?.activityId, userText);
        }
        break;
        
      default:
        // Default action - open app
        console.log('Default notification action');
    }
  }

  private storeNotificationHistory(notification: Notifications.Notification): void {
    try {
      const history = this.getNotificationHistory();
      const newNotification = {
        id: notification.request.identifier,
        title: notification.request.content.title || 'Notification',
        body: notification.request.content.body || '',
        data: notification.request.content.data || {},
        timestamp: Date.now(),
        read: false
      };
      
      history.unshift(newNotification);
      
      // Keep only last 50 notifications
      const trimmedHistory = history.slice(0, 50);
      
      notificationStorage.set('history', JSON.stringify(trimmedHistory));
    } catch (error) {
      console.error('Failed to store notification history:', error);
    }
  }

  private navigateToScreen(screenName: string, params?: any): void {
    // This would integrate with your navigation system
    console.log(`Navigate to: ${screenName}`, params);
    // Implementation depends on your navigation setup
  }

  private shareResult(resultId: string): void {
    console.log('Share result:', resultId);
    // Implementation for sharing
  }

  private saveToWardrobe(resultId: string): void {
    console.log('Save to wardrobe:', resultId);
    // Implementation for saving to wardrobe
  }

  private handleSocialResponse(activityId: string, response: string): void {
    console.log('Social response:', activityId, response);
    // Implementation for social response
  }

  // Public API methods

  async sendLocalNotification(notification: NotificationData): Promise<string> {
    try {
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: notification.title,
          body: notification.body,
          data: notification.data || {},
          sound: notification.sound || 'default',
          badge: notification.badge,
          categoryIdentifier: notification.categoryId,
          priority: this.mapPriority(notification.priority),
          sticky: notification.sticky,
          autoDismiss: notification.autoDismiss !== false,
          vibrate: notification.vibrate,
          color: notification.color,
          icon: notification.icon,
          // Note: image requires additional setup for rich notifications
        },
        trigger: null // Send immediately
      });

      console.log('Local notification scheduled:', notificationId);
      return notificationId;
    } catch (error) {
      console.error('Failed to send local notification:', error);
      throw error;
    }
  }

  async scheduleNotification(scheduledNotification: ScheduledNotification): Promise<string> {
    try {
      const trigger = this.createNotificationTrigger(scheduledNotification.trigger);
      
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: scheduledNotification.content.title,
          body: scheduledNotification.content.body,
          data: scheduledNotification.content.data || {},
          sound: scheduledNotification.content.sound || 'default',
          categoryIdentifier: scheduledNotification.content.categoryId,
        },
        trigger
      });

      console.log('Notification scheduled:', notificationId);
      return notificationId;
    } catch (error) {
      console.error('Failed to schedule notification:', error);
      throw error;
    }
  }

  async cancelNotification(notificationId: string): Promise<void> {
    try {
      await Notifications.cancelScheduledNotificationAsync(notificationId);
      console.log('Notification cancelled:', notificationId);
    } catch (error) {
      console.error('Failed to cancel notification:', error);
      throw error;
    }
  }

  async cancelAllNotifications(): Promise<void> {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      console.log('All notifications cancelled');
    } catch (error) {
      console.error('Failed to cancel all notifications:', error);
      throw error;
    }
  }

  async setBadgeCount(count: number): Promise<void> {
    try {
      await Notifications.setBadgeCountAsync(count);
      console.log('Badge count set to:', count);
    } catch (error) {
      console.error('Failed to set badge count:', error);
      throw error;
    }
  }

  async getBadgeCount(): Promise<number> {
    try {
      return await Notifications.getBadgeCountAsync();
    } catch (error) {
      console.error('Failed to get badge count:', error);
      return 0;
    }
  }

  getExpoPushToken(): string | null {
    return this.expoPushToken || notificationStorage.getString('expoPushToken') || null;
  }

  getDevicePushToken(): Notifications.DevicePushToken | null {
    if (this.devicePushToken) return this.devicePushToken;
    
    try {
      const stored = notificationStorage.getString('devicePushToken');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }

  getNotificationHistory(): any[] {
    try {
      const history = notificationStorage.getString('history');
      return history ? JSON.parse(history) : [];
    } catch (error) {
      console.error('Failed to get notification history:', error);
      return [];
    }
  }

  markNotificationAsRead(notificationId: string): void {
    try {
      const history = this.getNotificationHistory();
      const updated = history.map(notif => 
        notif.id === notificationId ? { ...notif, read: true } : notif
      );
      notificationStorage.set('history', JSON.stringify(updated));
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  }

  clearNotificationHistory(): void {
    try {
      notificationStorage.delete('history');
      console.log('Notification history cleared');
    } catch (error) {
      console.error('Failed to clear notification history:', error);
    }
  }

  // Private helper methods

  private mapPriority(priority?: NotificationData['priority']): Notifications.AndroidNotificationPriority {
    switch (priority) {
      case 'min': return Notifications.AndroidNotificationPriority.MIN;
      case 'low': return Notifications.AndroidNotificationPriority.LOW;
      case 'high': return Notifications.AndroidNotificationPriority.HIGH;
      case 'max': return Notifications.AndroidNotificationPriority.MAX;
      default: return Notifications.AndroidNotificationPriority.DEFAULT;
    }
  }

  private createNotificationTrigger(trigger: ScheduledNotification['trigger']): Notifications.NotificationTriggerInput {
    switch (trigger.type) {
      case 'time':
        return trigger.date ? { date: trigger.date } : null;
        
      case 'interval':
        return {
          seconds: trigger.seconds || 60,
          repeats: trigger.repeats || false
        };
        
      case 'calendar':
        return {
          hour: trigger.hour,
          minute: trigger.minute,
          weekday: trigger.weekday,
          day: trigger.day,
          month: trigger.month,
          repeats: trigger.repeats || false
        };
        
      default:
        return null;
    }
  }

  private async syncNotificationSettings(): Promise<void> {
    try {
      const { settings } = useAppStore.getState();
      
      // Update notification categories based on user settings
      if (!settings.notifications) {
        // Disable all notification categories if notifications are off
        console.log('Notifications disabled in settings');
      }
      
      // Additional settings sync logic here
    } catch (error) {
      console.error('Failed to sync notification settings:', error);
    }
  }

  destroy(): void {
    // Clean up listeners
    this.notificationListeners.forEach(cleanup => cleanup());
    this.notificationListeners = [];
    
    this.isInitialized = false;
    console.log('Notification Manager destroyed');
  }
}

// Export singleton instance
export const notificationManager = new NotificationManager();

// React hook for notification functionality
export const useNotifications = () => {
  const { settings } = useAppStore();
  
  return {
    isEnabled: settings.notifications,
    sendLocalNotification: notificationManager.sendLocalNotification.bind(notificationManager),
    scheduleNotification: notificationManager.scheduleNotification.bind(notificationManager),
    cancelNotification: notificationManager.cancelNotification.bind(notificationManager),
    cancelAllNotifications: notificationManager.cancelAllNotifications.bind(notificationManager),
    setBadgeCount: notificationManager.setBadgeCount.bind(notificationManager),
    getBadgeCount: notificationManager.getBadgeCount.bind(notificationManager),
    getHistory: notificationManager.getNotificationHistory.bind(notificationManager),
    markAsRead: notificationManager.markNotificationAsRead.bind(notificationManager),
    clearHistory: notificationManager.clearNotificationHistory.bind(notificationManager),
    getExpoPushToken: notificationManager.getExpoPushToken.bind(notificationManager),
    getDevicePushToken: notificationManager.getDevicePushToken.bind(notificationManager)
  };
};

export default notificationManager;