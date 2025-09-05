import React from 'react';
import { 
  AccessibilityInfo, 
  findNodeHandle, 
  Platform, 
  TouchableOpacity, 
  TextInput, 
  View, 
  Text, 
  ScrollView, 
  Modal
} from 'react-native';
import * as Haptics from 'expo-haptics';

// Enhanced accessibility utilities for WCAG 2.1 AA compliance
export class EnhancedAccessibilityHelper {
  // Screen reader announcements with priority support
  static announce(message: string, options?: { priority?: 'low' | 'high'; delay?: number }) {
    const { priority = 'low', delay = 0 } = options || {};
    
    const announceMessage = () => {
      if (Platform.OS === 'ios') {
        AccessibilityInfo.announceForAccessibility(message);
      } else {
        AccessibilityInfo.announceForAccessibility(message);
      }
    };

    if (delay > 0) {
      setTimeout(announceMessage, delay);
    } else {
      announceMessage();
    }
  }

  // Voice control commands and labels
  static voiceControlLabel(action: string, item?: string): string {
    const commands = {
      'tryOn': `Voice command: say "try on${item ? ` ${item}` : ''}" to activate`,
      'favorite': `Voice command: say "favorite${item ? ` ${item}` : ''}" to toggle favorite`,
      'share': `Voice command: say "share${item ? ` ${item}` : ''}" to share`,
      'back': 'Voice command: say "go back" to return',
      'home': 'Voice command: say "home" to go to home screen',
      'settings': 'Voice command: say "settings" to open settings',
      'camera': 'Voice command: say "camera" or "take photo" to open camera'
    };
    return commands[action as keyof typeof commands] || '';
  }

  // Generate comprehensive accessibility labels for complex elements
  static complexElementLabel(element: {
    type: 'image' | 'button' | 'card' | 'list-item';
    content?: string;
    state?: string;
    position?: { current: number; total: number };
    actions?: string[];
  }): string {
    const parts: string[] = [];
    
    // Add element type
    if (element.type === 'image') parts.push('Image:');
    if (element.type === 'button') parts.push('Button:');
    if (element.type === 'card') parts.push('Card:');
    if (element.type === 'list-item') parts.push('Item:');
    
    // Add content
    if (element.content) parts.push(element.content);
    
    // Add state
    if (element.state) parts.push(element.state);
    
    // Add position in list
    if (element.position) {
      parts.push(`${element.position.current} of ${element.position.total}`);
    }
    
    // Add available actions
    if (element.actions?.length) {
      parts.push(`Actions: ${element.actions.join(', ')}`);
    }
    
    return parts.join('. ');
  }

  // Enhanced focus management with proper announcements
  static focusElementWithAnnouncement(ref: React.RefObject<any>, message?: string) {
    if (ref.current) {
      const nodeHandle = findNodeHandle(ref.current);
      if (nodeHandle) {
        AccessibilityInfo.setAccessibilityFocus(nodeHandle);
        if (message) {
          this.announce(message, { delay: 100 });
        }
      }
    }
  }

  // Check accessibility settings
  static async getAccessibilitySettings() {
    const [screenReader, reduceMotion] = await Promise.all([
      AccessibilityInfo.isScreenReaderEnabled(),
      AccessibilityInfo.isReduceMotionEnabled?.() || Promise.resolve(false)
    ]);
    
    return {
      screenReaderEnabled: screenReader,
      reduceMotionEnabled: reduceMotion
    };
  }

  // Fashion-specific accessibility labels
  static fashionItemLabel(item: {
    category?: string;
    brand?: string;
    color?: string;
    favorite?: boolean;
    tags?: string[];
  }): string {
    const parts: string[] = [];
    
    if (item.category) parts.push(item.category);
    if (item.brand) parts.push(`by ${item.brand}`);
    if (item.color) parts.push(`in ${item.color}`);
    if (item.favorite) parts.push('favorited');
    if (item.tags?.length) parts.push(`tagged as ${item.tags.join(', ')}`);
    
    return parts.join(', ');
  }

  // Haptic feedback with accessibility consideration
  static hapticFeedback = {
    button: async () => {
      const settings = await EnhancedAccessibilityHelper.getAccessibilitySettings();
      if (!settings.reduceMotionEnabled) {
        return Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    },
    success: async () => {
      const settings = await EnhancedAccessibilityHelper.getAccessibilitySettings();
      if (!settings.reduceMotionEnabled) {
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    },
    error: async () => {
      const settings = await EnhancedAccessibilityHelper.getAccessibilitySettings();
      if (!settings.reduceMotionEnabled) {
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    },
    warning: async () => {
      const settings = await EnhancedAccessibilityHelper.getAccessibilitySettings();
      if (!settings.reduceMotionEnabled) {
        return Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    }
  };
}

// Accessible heading component for semantic structure
export const AccessibleHeading: React.FC<{
  level: 1 | 2 | 3 | 4 | 5 | 6;
  children: React.ReactNode;
  style?: any;
}> = ({ level, children, style }) => {
  return (
    <Text 
      style={style}
      accessibilityRole="header"
      accessibilityLevel={level}
    >
      {children}
    </Text>
  );
};

// Accessible image with proper alt text
export const AccessibleImage: React.FC<{
  source?: any;
  alt: string;
  decorative?: boolean;
  style?: any;
  children?: React.ReactNode;
}> = ({ source, alt, decorative = false, style, children }) => {
  return (
    <View
      style={style}
      accessibilityLabel={decorative ? undefined : alt}
      accessibilityRole={decorative ? "none" : "image"}
      accessible={!decorative}
    >
      {children || (
        <View style={{
          backgroundColor: '#f0f0f0',
          justifyContent: 'center',
          alignItems: 'center',
          width: '100%',
          height: '100%'
        }}>
          <Text style={{ color: '#999' }}>{alt}</Text>
        </View>
      )}
    </View>
  );
};

// Enhanced accessible button with comprehensive features
export const EnhancedAccessibleButton: React.FC<{
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'link' | 'imagebutton';
  disabled?: boolean;
  children: React.ReactNode;
  style?: any;
  hapticType?: keyof typeof EnhancedAccessibilityHelper.hapticFeedback;
  minTouchTarget?: boolean;
  voiceControlAction?: string;
}> = ({
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  disabled = false,
  children,
  style,
  hapticType = 'button',
  minTouchTarget = true,
  voiceControlAction
}) => {
  const handlePress = async () => {
    if (disabled) return;
    
    // Provide haptic feedback
    await EnhancedAccessibilityHelper.hapticFeedback[hapticType]();
    onPress();
  };

  const fullAccessibilityHint = [
    accessibilityHint,
    voiceControlAction ? EnhancedAccessibilityHelper.voiceControlLabel(voiceControlAction) : undefined
  ].filter(Boolean).join('. ');

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={fullAccessibilityHint}
      accessibilityRole={accessibilityRole}
      accessibilityState={{ disabled }}
      style={[
        style,
        minTouchTarget && {
          minWidth: 48,
          minHeight: 48,
        },
      ]}
      activeOpacity={0.7}
    >
      {children}
    </TouchableOpacity>
  );
};

// Accessible list with proper semantics and navigation
export const EnhancedAccessibleList: React.FC<{
  data: any[];
  renderItem: ({ item, index }: { item: any; index: number }) => React.ReactNode;
  keyExtractor: (item: any, index: number) => string;
  accessibilityLabel: string;
  emptyStateMessage?: string;
  style?: any;
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  title?: string;
}> = ({
  data,
  renderItem,
  keyExtractor,
  accessibilityLabel,
  emptyStateMessage = 'No items available',
  style,
  headingLevel = 2,
  title
}) => {
  if (data.length === 0) {
    return (
      <View style={[{ padding: 16 }, style]}>
        {title && (
          <AccessibleHeading level={headingLevel} style={{ marginBottom: 16, fontSize: 18, fontWeight: 'bold' }}>
            {title}
          </AccessibleHeading>
        )}
        <View
          accessibilityLabel={emptyStateMessage}
          accessibilityRole="text"
        >
          <Text style={{ textAlign: 'center', color: '#666' }}>
            {emptyStateMessage}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={style}>
      {title && (
        <AccessibleHeading level={headingLevel} style={{ marginBottom: 16, fontSize: 18, fontWeight: 'bold' }}>
          {title}
        </AccessibleHeading>
      )}
      <ScrollView
        accessibilityLabel={`${accessibilityLabel}, ${data.length} items`}
        accessibilityRole="list"
      >
        {data.map((item, index) => (
          <View 
            key={keyExtractor(item, index)}
            accessibilityRole="listitem"
          >
            {renderItem({ item, index })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

export default EnhancedAccessibilityHelper;