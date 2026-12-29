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
  Modal,
} from 'react-native';
import type { TextInputProps } from 'react-native';
import * as Haptics from 'expo-haptics';

// Accessibility utilities for fashion try-on app
export class AccessibilityHelper {
  // Screen reader announcements
  static announce(message: string, _options?: { priority?: 'low' | 'high' }) {
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(message);
    } else {
      // Android
      AccessibilityInfo.announceForAccessibility(message);
    }
  }

  // Haptic feedback patterns for different UI elements
  static hapticFeedback = {
    button: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
    success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
    error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
    warning: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
    selection: () => Haptics.selectionAsync(),
    heavy: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
    medium: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  };

  // Generate accessibility labels for fashion items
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

  // Generate accessibility hints for actions
  static actionHint(action: 'tryOn' | 'favorite' | 'share' | 'save' | 'delete' | 'edit'): string {
    const hints = {
      tryOn: 'Double tap to try on this outfit',
      favorite: 'Double tap to add to favorites',
      share: 'Double tap to share this look',
      save: 'Double tap to save to your wardrobe',
      delete: 'Double tap to delete this item',
      edit: 'Double tap to edit this item',
    };
    return hints[action];
  }

  // Focus management for screen transitions
  static focusElement(ref: React.RefObject<any>) {
    if (ref.current) {
      const nodeHandle = findNodeHandle(ref.current);
      if (nodeHandle) {
        AccessibilityInfo.setAccessibilityFocus(nodeHandle);
      }
    }
  }

  // Check if screen reader is enabled
  static async isScreenReaderEnabled(): Promise<boolean> {
    return AccessibilityInfo.isScreenReaderEnabled();
  }

  // Check if reduce motion is enabled
  static async isReduceMotionEnabled(): Promise<boolean> {
    return AccessibilityInfo.isReduceMotionEnabled?.() || Promise.resolve(false);
  }

  // Generate semantic labels for UI states
  static stateLabel(state: {
    loading?: boolean;
    processing?: boolean;
    error?: boolean;
    success?: boolean;
    empty?: boolean;
  }): string {
    if (state.loading) return 'Loading content';
    if (state.processing) return 'Processing your request';
    if (state.error) return 'Error occurred';
    if (state.success) return 'Action completed successfully';
    if (state.empty) return 'No items available';
    return '';
  }
}

// Accessible button component with proper touch targets
interface AccessibleButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'link' | 'imagebutton';
  disabled?: boolean;
  children: React.ReactNode;
  style?: any;
  hapticType?: keyof typeof AccessibilityHelper.hapticFeedback;
  minTouchTarget?: boolean;
}

export const AccessibleButton: React.FC<AccessibleButtonProps> = ({
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  disabled = false,
  children,
  style,
  hapticType = 'button',
  minTouchTarget = true,
}) => {
  const handlePress = async () => {
    if (disabled) return;
    
    // Provide haptic feedback
    await AccessibilityHelper.hapticFeedback[hapticType]();
    onPress();
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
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

// Accessible text input for search and forms
interface AccessibleTextInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel: string;
  accessibilityHint?: string;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad';
  autoComplete?: TextInputProps['autoComplete'];
  secureTextEntry?: boolean;
  style?: any;
  error?: string;
}

export const AccessibleTextInput: React.FC<AccessibleTextInputProps> = ({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  accessibilityHint,
  keyboardType = 'default',
  autoComplete,
  secureTextEntry = false,
  style,
  error,
}) => {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor="#999"
      accessibilityLabel={accessibilityLabel}
      keyboardType={keyboardType}
      autoComplete={autoComplete}
      secureTextEntry={secureTextEntry}
      style={[
        {
          minHeight: 48,
          paddingHorizontal: 16,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: error ? '#EF4444' : '#E0E0E0',
        },
        style,
      ]}
      accessibilityHint={error ? `${accessibilityHint || ''} ${error}`.trim() : accessibilityHint}
    />
  );
};

// Accessible slider component
interface AccessibleSliderProps {
  value: number;
  onValueChange: (value: number) => void;
  minimumValue: number;
  maximumValue: number;
  step?: number;
  accessibilityLabel: string;
  accessibilityHint?: string;
  formatValue?: (value: number) => string;
  style?: any;
}

export const AccessibleSlider: React.FC<AccessibleSliderProps> = ({
  value,
  onValueChange,
  minimumValue,
  maximumValue,
  step = 1,
  accessibilityLabel,
  accessibilityHint,
  formatValue = (val) => val.toString(),
  style,
}) => {
  const adjust = (direction: 1 | -1) => {
    const next = Math.min(maximumValue, Math.max(minimumValue, value + direction * step));
    onValueChange(next);
  };

  return (
    <View
      style={[{ height: 48, justifyContent: 'center' }, style]}
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityValue={{
        min: minimumValue,
        max: maximumValue,
        now: value,
        text: formatValue(value),
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') {
          adjust(1);
        } else if (event.nativeEvent.actionName === 'decrement') {
          adjust(-1);
        }
      }}
    >
      <Text>{formatValue(value)}</Text>
    </View>
  );
};

// Screen reader optimized lists
interface AccessibleListProps {
  data: any[];
  renderItem: ({ item, index }: { item: any; index: number }) => React.ReactNode;
  keyExtractor: (item: any, index: number) => string;
  accessibilityLabel: string;
  emptyStateMessage?: string;
  style?: any;
}

export const AccessibleList: React.FC<AccessibleListProps> = ({
  data,
  renderItem,
  keyExtractor,
  accessibilityLabel,
  emptyStateMessage = 'No items available',
  style,
}) => {
  if (data.length === 0) {
    return (
      <View
        style={[{ padding: 16, alignItems: 'center' }, style]}
        accessibilityLabel={emptyStateMessage}
        accessibilityRole="text"
      >
        <Text style={{ textAlign: 'center', color: '#666' }}>
          {emptyStateMessage}
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={style}
      accessibilityLabel={`${accessibilityLabel}, ${data.length} items`}
    >
      {data.map((item, index) => (
        <View key={keyExtractor(item, index)}>
          {renderItem({ item, index })}
        </View>
      ))}
    </ScrollView>
  );
};

// Accessible modal with proper focus management
interface AccessibleModalProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  accessibilityLabel: string;
  closeButtonLabel?: string;
}

export const AccessibleModal: React.FC<AccessibleModalProps> = ({
  visible,
  onClose,
  children,
  accessibilityLabel,
  closeButtonLabel = 'Close modal',
}) => {
  const modalRef = React.useRef<View>(null);

  React.useEffect(() => {
    if (visible && modalRef.current) {
      // Focus the modal when it opens
      setTimeout(() => {
        AccessibilityHelper.focusElement(modalRef);
      }, 100);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      onRequestClose={onClose}
      animationType="fade"
      accessibilityViewIsModal
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <View
          ref={modalRef}
          style={{
            backgroundColor: 'white',
            borderRadius: 12,
            padding: 20,
            margin: 20,
            maxWidth: '90%',
            maxHeight: '80%',
          }}
          accessibilityLabel={accessibilityLabel}
          accessibilityViewIsModal
        >
          {children}
          
          <AccessibleButton
            onPress={onClose}
            accessibilityLabel={closeButtonLabel}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 44,
              height: 44,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontSize: 24 }}>×</Text>
          </AccessibleButton>
        </View>
      </View>
    </Modal>
  );
};

export default AccessibilityHelper;