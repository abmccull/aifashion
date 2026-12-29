import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast, { BaseToast, ToastConfig } from 'react-native-toast-message';
import { COLORS } from '@/constants';
import * as Haptics from 'expo-haptics';

export interface ErrorToastData {
  title: string;
  message: string;
  action?: {
    label: string;
    onPress: () => void;
  };
  duration?: number;
}

// Custom error toast component
const ErrorToast = ({ text1, text2, props, hide }: any) => {
  const { action, onRetry } = props || {};

  const handleActionPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (action?.onPress) {
      action.onPress();
    } else if (onRetry) {
      onRetry();
    }
    hide();
  };

  return (
    <View style={styles.errorContainer}>
      <View style={styles.iconContainer}>
        <Ionicons name="alert-circle" size={24} color={COLORS.error} />
      </View>
      
      <View style={styles.textContainer}>
        <Text style={styles.title} numberOfLines={1}>
          {text1}
        </Text>
        <Text style={styles.message} numberOfLines={2}>
          {text2}
        </Text>
      </View>

      <View style={styles.actionContainer}>
        {(action || onRetry) && (
          <TouchableOpacity 
            style={styles.actionButton} 
            onPress={handleActionPress}
            activeOpacity={0.7}
          >
            <Text style={styles.actionText}>
              {action?.label || 'Retry'}
            </Text>
          </TouchableOpacity>
        )}
        
        <TouchableOpacity 
          style={styles.closeButton} 
          onPress={hide}
          activeOpacity={0.7}
        >
          <Ionicons name="close" size={18} color={COLORS.neutral[500]} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

// Warning toast component
const WarningToast = ({ text1, text2, hide }: any) => (
  <View style={styles.warningContainer}>
    <View style={styles.iconContainer}>
      <Ionicons name="warning" size={24} color={COLORS.neutral[900]} />
    </View>
    
    <View style={styles.textContainer}>
      <Text style={[styles.title, { color: COLORS.neutral[900] }]} numberOfLines={1}>
        {text1}
      </Text>
      <Text style={[styles.message, { color: COLORS.neutral[800] }]} numberOfLines={2}>
        {text2}
      </Text>
    </View>

    <TouchableOpacity 
      style={styles.closeButton} 
      onPress={hide}
      activeOpacity={0.7}
    >
      <Ionicons name="close" size={18} color={COLORS.neutral[500]} />
    </TouchableOpacity>
  </View>
);

// Network error toast component
const NetworkErrorToast = ({ text1, text2, props, hide }: any) => {
  const { onRetry } = props || {};

  const handleRetry = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onRetry?.();
    hide();
  };

  return (
    <View style={styles.networkContainer}>
      <View style={styles.iconContainer}>
        <Ionicons name="cloud-offline" size={24} color={COLORS.neutral[100]} />
      </View>
      
      <View style={styles.textContainer}>
        <Text style={[styles.title, { color: COLORS.neutral[100] }]} numberOfLines={1}>
          {text1}
        </Text>
        <Text style={[styles.message, { color: COLORS.neutral[200] }]} numberOfLines={2}>
          {text2}
        </Text>
      </View>

      <View style={styles.actionContainer}>
        {onRetry && (
          <TouchableOpacity 
            style={[styles.actionButton, styles.networkActionButton]} 
            onPress={handleRetry}
            activeOpacity={0.7}
          >
            <Ionicons name="refresh" size={16} color={COLORS.neutral[800]} />
          </TouchableOpacity>
        )}
        
        <TouchableOpacity 
          style={styles.closeButton} 
          onPress={hide}
          activeOpacity={0.7}
        >
          <Ionicons name="close" size={18} color={COLORS.neutral[300]} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

// Toast configuration for different error types
export const errorToastConfig: ToastConfig = {
  error: ErrorToast,
  warning: WarningToast,
  networkError: NetworkErrorToast,
  
  success: (props) => (
    <BaseToast
      {...props}
      style={styles.successToast}
      contentContainerStyle={styles.successContent}
      text1Style={styles.successTitle}
      text2Style={styles.successMessage}
      renderLeadingIcon={() => (
        <View style={styles.successIconContainer}>
          <Ionicons name="checkmark-circle" size={24} color={COLORS.success} />
        </View>
      )}
    />
  ),
  
  info: (props) => (
    <BaseToast
      {...props}
      style={styles.infoToast}
      contentContainerStyle={styles.infoContent}
      text1Style={styles.infoTitle}
      text2Style={styles.infoMessage}
      renderLeadingIcon={() => (
        <View style={styles.infoIconContainer}>
          <Ionicons name="information-circle" size={24} color={COLORS.primary[500]} />
        </View>
      )}
    />
  ),
};

// Utility functions for showing different types of error toasts
export const showErrorToast = (data: ErrorToastData) => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  
  Toast.show({
    type: 'error',
    text1: data.title,
    text2: data.message,
    visibilityTime: data.duration || 4000,
    position: 'top',
    topOffset: 60,
    props: {
      action: data.action,
    },
  });
};

export const showNetworkErrorToast = (onRetry?: () => void) => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  
  Toast.show({
    type: 'networkError',
    text1: 'No Internet Connection',
    text2: 'Please check your network and try again',
    visibilityTime: 6000,
    position: 'top',
    topOffset: 60,
    props: {
      onRetry,
    },
  });
};

export const showWarningToast = (title: string, message: string, duration: number = 3000) => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  
  Toast.show({
    type: 'warning',
    text1: title,
    text2: message,
    visibilityTime: duration,
    position: 'top',
    topOffset: 60,
  });
};

export const showSuccessToast = (title: string, message: string, duration: number = 2000) => {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  
  Toast.show({
    type: 'success',
    text1: title,
    text2: message,
    visibilityTime: duration,
    position: 'top',
    topOffset: 60,
  });
};

export const showInfoToast = (title: string, message: string, duration: number = 3000) => {
  Toast.show({
    type: 'info',
    text1: title,
    text2: message,
    visibilityTime: duration,
    position: 'top',
    topOffset: 60,
  });
};

const styles = StyleSheet.create({
  actionButton: {
    backgroundColor: COLORS.error,
    borderRadius: 4,
    marginRight: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    marginLeft: 8,
  },
  actionText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  closeButton: {
    padding: 4,
  },
  errorContainer: {
    alignItems: 'center',
    backgroundColor: '#FDECEE',
    borderLeftColor: COLORS.error,
    borderLeftWidth: 4,
    borderRadius: 8,
    elevation: 3,
    flexDirection: 'row',
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  iconContainer: {
    marginRight: 12,
  },
  infoContent: {
    paddingHorizontal: 16,
  },
  infoIconContainer: {
    justifyContent: 'center',
    paddingLeft: 16,
  },
  infoMessage: {
    color: COLORS.primary[600],
    fontSize: 12,
  },
  infoTitle: {
    color: COLORS.primary[700],
    fontSize: 14,
    fontWeight: '600',
  },
  infoToast: {
    backgroundColor: COLORS.primary[50],
    borderLeftColor: COLORS.primary[500],
  },
  message: {
    color: COLORS.error,
    fontSize: 12,
    lineHeight: 16,
  },
  networkActionButton: {
    backgroundColor: COLORS.neutral[100],
  },
  networkContainer: {
    alignItems: 'center',
    backgroundColor: COLORS.neutral[800],
    borderRadius: 8,
    elevation: 3,
    flexDirection: 'row',
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  successContent: {
    paddingHorizontal: 16,
  },
  successIconContainer: {
    justifyContent: 'center',
    paddingLeft: 16,
  },
  successMessage: {
    color: COLORS.success,
    fontSize: 12,
  },
  successTitle: {
    color: COLORS.success,
    fontSize: 14,
    fontWeight: '600',
  },
  successToast: {
    backgroundColor: COLORS.neutral[50],
    borderLeftColor: COLORS.success,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    color: COLORS.error,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  warningContainer: {
    alignItems: 'center',
    backgroundColor: '#FFF6D8',
    borderLeftColor: COLORS.warning,
    borderLeftWidth: 4,
    borderRadius: 8,
    elevation: 3,
    flexDirection: 'row',
    marginHorizontal: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
});

export default ErrorToast;