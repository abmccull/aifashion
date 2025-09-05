import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  AccessibilityInfo,
  AccessibilityRole,
  AccessibilityState,
  AccessibilityValue,
  findNodeHandle,
  Platform,
  Alert,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';

import { theme } from '@/theme/theme';
import HapticManager from '@/utils/hapticPatterns';

// High Contrast Mode Component
interface HighContrastProviderProps {
  children: React.ReactNode;
}

export const HighContrastProvider: React.FC<HighContrastProviderProps> = ({
  children,
}) => {
  const [highContrastEnabled, setHighContrastEnabled] = useState(false);

  useEffect(() => {
    // Check if high contrast is enabled at system level
    const checkHighContrast = async () => {
      try {
        const isHighContrastEnabled = await AccessibilityInfo.isHighTextContrastEnabled();
        setHighContrastEnabled(isHighContrastEnabled);
      } catch (error) {
        console.warn('Could not check high contrast setting:', error);
      }
    };

    checkHighContrast();

    // Listen for changes
    const subscription = AccessibilityInfo.addEventListener(
      'highTextContrastDidChange',
      setHighContrastEnabled
    );

    return () => subscription?.remove();
  }, []);

  const highContrastStyles = highContrastEnabled ? styles.highContrast : {};

  return (
    <View style={[styles.container, highContrastStyles]}>
      {children}
    </View>
  );
};

// Accessible Button Component
interface AccessibleButtonProps {
  title: string;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: 'primary' | 'secondary';
  testID?: string;
}

export const AccessibleButton: React.FC<AccessibleButtonProps> = ({
  title,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  accessibilityState,
  disabled = false,
  icon,
  variant = 'primary',
  testID,
}) => {
  const scale = useSharedValue(1);
  const [isPressed, setIsPressed] = useState(false);

  const handlePressIn = () => {
    setIsPressed(true);
    scale.value = withSpring(0.95);
    HapticManager.buttonPress();
  };

  const handlePressOut = () => {
    setIsPressed(false);
    scale.value = withSpring(1);
  };

  const handlePress = () => {
    // Announce action for screen readers
    AccessibilityInfo.announceForAccessibility(
      accessibilityHint || `${title} activated`
    );
    onPress();
  };

  const buttonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={buttonStyle}>
      <TouchableOpacity
        style={[
          styles.accessibleButton,
          variant === 'primary' ? styles.primaryButton : styles.secondaryButton,
          disabled && styles.disabledButton,
        ]}
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        accessible={true}
        accessibilityRole={accessibilityRole}
        accessibilityLabel={accessibilityLabel || title}
        accessibilityHint={accessibilityHint}
        accessibilityState={{
          disabled,
          ...accessibilityState,
        }}
        testID={testID}
      >
        {icon && (
          <Ionicons
            name={icon}
            size={20}
            color={
              variant === 'primary'
                ? theme.colors.neutral.white
                : theme.colors.primary[500]
            }
            style={styles.buttonIcon}
          />
        )}
        <Text
          style={[
            styles.buttonText,
            variant === 'primary' ? styles.primaryText : styles.secondaryText,
            disabled && styles.disabledText,
          ]}
        >
          {title}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
};

// Screen Reader Optimized Image Component
interface AccessibleImageProps {
  source: any;
  accessibilityLabel: string;
  accessibilityHint?: string;
  decorative?: boolean;
  style?: any;
  onPress?: () => void;
}

export const AccessibleImage: React.FC<AccessibleImageProps> = ({
  source,
  accessibilityLabel,
  accessibilityHint,
  decorative = false,
  style,
  onPress,
}) => {
  const ImageComponent = onPress ? TouchableOpacity : View;

  return (
    <ImageComponent
      style={style}
      onPress={onPress}
      accessible={!decorative}
      accessibilityRole={onPress ? 'imagebutton' : 'image'}
      accessibilityLabel={decorative ? undefined : accessibilityLabel}
      accessibilityHint={accessibilityHint}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
    >
      {/* Image implementation would go here */}
      <View style={[styles.imagePlaceholder, style]}>
        <Text style={styles.imageLabel}>IMG</Text>
      </View>
    </ImageComponent>
  );
};

// Focus Management Component
interface FocusManagerProps {
  children: React.ReactNode;
  autoFocus?: boolean;
  focusOnMount?: boolean;
}

export const FocusManager: React.FC<FocusManagerProps> = ({
  children,
  autoFocus = false,
  focusOnMount = false,
}) => {
  const viewRef = useRef<View>(null);

  useEffect(() => {
    if (focusOnMount && viewRef.current) {
      // Focus this element when component mounts
      const nodeHandle = findNodeHandle(viewRef.current);
      if (nodeHandle) {
        AccessibilityInfo.setAccessibilityFocus(nodeHandle);
      }
    }
  }, [focusOnMount]);

  return (
    <View ref={viewRef} accessible={autoFocus}>
      {children}
    </View>
  );
};

// Voice Control Component
interface VoiceControlProps {
  onCommand: (command: string) => void;
  enabled?: boolean;
}

export const VoiceControl: React.FC<VoiceControlProps> = ({
  onCommand,
  enabled = false,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [hasPermission, setHasPermission] = useState(false);

  useEffect(() => {
    checkAudioPermissions();
  }, []);

  const checkAudioPermissions = async () => {
    try {
      const { status } = await Audio.requestPermissionsAsync();
      setHasPermission(status === 'granted');
    } catch (error) {
      console.warn('Audio permission error:', error);
    }
  };

  const startListening = async () => {
    if (!hasPermission || !enabled) return;

    try {
      setIsListening(true);
      HapticManager.light();
      
      // Voice recognition implementation would go here
      // For now, we'll simulate with a timeout
      setTimeout(() => {
        setIsListening(false);
        onCommand('simulate voice command');
      }, 3000);
      
    } catch (error) {
      console.warn('Voice recognition error:', error);
      setIsListening(false);
    }
  };

  const stopListening = () => {
    setIsListening(false);
    HapticManager.light();
  };

  return (
    <TouchableOpacity
      style={[
        styles.voiceButton,
        isListening && styles.voiceButtonActive,
      ]}
      onPress={isListening ? stopListening : startListening}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={isListening ? 'Stop listening' : 'Start voice control'}
      accessibilityHint="Use voice commands to control the app"
      disabled={!hasPermission}
    >
      <Ionicons
        name={isListening ? 'mic' : 'mic-outline'}
        size={24}
        color={
          isListening
            ? theme.colors.error
            : hasPermission
            ? theme.colors.primary[500]
            : theme.colors.neutral[400]
        }
      />
    </TouchableOpacity>
  );
};

// Text-to-Speech Component
interface TextToSpeechProps {
  text: string;
  enabled?: boolean;
  rate?: number;
  pitch?: number;
}

export const TextToSpeech: React.FC<TextToSpeechProps> = ({
  text,
  enabled = true,
  rate = 1.0,
  pitch = 1.0,
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);

  const speak = async () => {
    if (!enabled || !text) return;

    try {
      setIsSpeaking(true);
      HapticManager.light();
      
      await Speech.speak(text, {
        language: 'en',
        pitch,
        rate,
        onStart: () => setIsSpeaking(true),
        onDone: () => setIsSpeaking(false),
        onStopped: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    } catch (error) {
      console.warn('Text-to-speech error:', error);
      setIsSpeaking(false);
    }
  };

  const stop = () => {
    Speech.stop();
    setIsSpeaking(false);
  };

  return (
    <TouchableOpacity
      style={styles.ttsButton}
      onPress={isSpeaking ? stop : speak}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={isSpeaking ? 'Stop speaking' : 'Read aloud'}
      accessibilityHint="Reads the content using text-to-speech"
    >
      <Ionicons
        name={isSpeaking ? 'volume-high' : 'volume-medium-outline'}
        size={20}
        color={theme.colors.primary[500]}
      />
    </TouchableOpacity>
  );
};

// Accessibility Settings Component
export const AccessibilitySettings: React.FC = () => {
  const [settings, setSettings] = useState({
    reduceMotion: false,
    highContrast: false,
    largeTouchTargets: false,
    voiceOver: false,
    hapticFeedback: true,
  });

  useEffect(() => {
    loadAccessibilitySettings();
  }, []);

  const loadAccessibilitySettings = async () => {
    try {
      const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
      const highContrast = await AccessibilityInfo.isHighTextContrastEnabled();
      const voiceOver = await AccessibilityInfo.isScreenReaderEnabled();

      setSettings(prev => ({
        ...prev,
        reduceMotion,
        highContrast,
        voiceOver,
      }));
    } catch (error) {
      console.warn('Error loading accessibility settings:', error);
    }
  };

  const toggleSetting = (key: keyof typeof settings) => {
    setSettings(prev => ({
      ...prev,
      [key]: !prev[key],
    }));

    // Apply setting changes
    switch (key) {
      case 'hapticFeedback':
        HapticManager.setEnabled(!settings.hapticFeedback);
        break;
      case 'largeTouchTargets':
        // This would affect global touch target sizes
        break;
    }
  };

  return (
    <View style={styles.settingsContainer}>
      <Text style={styles.settingsTitle}>Accessibility Settings</Text>
      
      <View style={styles.settingItem}>
        <Text style={styles.settingLabel}>Reduce Motion</Text>
        <TouchableOpacity
          style={[
            styles.toggle,
            settings.reduceMotion && styles.toggleActive,
          ]}
          onPress={() => toggleSetting('reduceMotion')}
          accessible={true}
          accessibilityRole="switch"
          accessibilityState={{ checked: settings.reduceMotion }}
          accessibilityLabel="Reduce motion animations"
        >
          <Animated.View
            style={[
              styles.toggleIndicator,
              settings.reduceMotion && styles.toggleIndicatorActive,
            ]}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.settingItem}>
        <Text style={styles.settingLabel}>Large Touch Targets</Text>
        <TouchableOpacity
          style={[
            styles.toggle,
            settings.largeTouchTargets && styles.toggleActive,
          ]}
          onPress={() => toggleSetting('largeTouchTargets')}
          accessible={true}
          accessibilityRole="switch"
          accessibilityState={{ checked: settings.largeTouchTargets }}
          accessibilityLabel="Use larger touch targets"
        >
          <Animated.View
            style={[
              styles.toggleIndicator,
              settings.largeTouchTargets && styles.toggleIndicatorActive,
            ]}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.settingItem}>
        <Text style={styles.settingLabel}>Haptic Feedback</Text>
        <TouchableOpacity
          style={[
            styles.toggle,
            settings.hapticFeedback && styles.toggleActive,
          ]}
          onPress={() => toggleSetting('hapticFeedback')}
          accessible={true}
          accessibilityRole="switch"
          accessibilityState={{ checked: settings.hapticFeedback }}
          accessibilityLabel="Enable haptic feedback"
        >
          <Animated.View
            style={[
              styles.toggleIndicator,
              settings.hapticFeedback && styles.toggleIndicatorActive,
            ]}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
};

// Accessibility Announcement Component
interface AccessibilityAnnouncementProps {
  message: string;
  priority?: 'low' | 'high';
  polite?: boolean;
}

export const AccessibilityAnnouncement: React.FC<AccessibilityAnnouncementProps> = ({
  message,
  priority = 'low',
  polite = true,
}) => {
  useEffect(() => {
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message]);

  // This component doesn't render anything visible
  return null;
};

// Skip Link Component for keyboard navigation
interface SkipLinkProps {
  targetId: string;
  label: string;
}

export const SkipLink: React.FC<SkipLinkProps> = ({ targetId, label }) => {
  const [isFocused, setIsFocused] = useState(false);

  const handlePress = () => {
    // Focus the target element
    const targetElement = document.getElementById?.(targetId);
    if (targetElement) {
      targetElement.focus();
    }
  };

  return (
    <TouchableOpacity
      style={[
        styles.skipLink,
        isFocused && styles.skipLinkFocused,
      ]}
      onPress={handlePress}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      accessible={true}
      accessibilityRole="link"
      accessibilityLabel={label}
    >
      <Text style={styles.skipLinkText}>{label}</Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  highContrast: {
    backgroundColor: theme.colors.neutral.black,
  },

  // Accessible Button styles
  accessibleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    borderRadius: theme.radius.lg,
    minHeight: 48, // WCAG minimum touch target
    gap: theme.spacing.sm,
  },
  primaryButton: {
    backgroundColor: theme.colors.primary[500],
    ...theme.shadows.md,
  },
  secondaryButton: {
    backgroundColor: theme.colors.neutral.white,
    borderWidth: 2,
    borderColor: theme.colors.primary[500],
  },
  disabledButton: {
    backgroundColor: theme.colors.neutral[300],
    borderColor: theme.colors.neutral[300],
  },
  buttonIcon: {
    marginRight: theme.spacing.xs,
  },
  buttonText: {
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  primaryText: {
    color: theme.colors.neutral.white,
  },
  secondaryText: {
    color: theme.colors.primary[500],
  },
  disabledText: {
    color: theme.colors.neutral[500],
  },

  // Image styles
  imagePlaceholder: {
    backgroundColor: theme.colors.neutral[200],
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 100,
  },
  imageLabel: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral[600],
  },

  // Voice Control styles
  voiceButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.neutral.white,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.md,
  },
  voiceButtonActive: {
    backgroundColor: theme.colors.error + '20',
  },

  // Text-to-Speech styles
  ttsButton: {
    padding: theme.spacing.sm,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.neutral[100],
  },

  // Settings styles
  settingsContainer: {
    padding: theme.spacing.lg,
  },
  settingsTitle: {
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.lg,
  },
  settingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral[200],
  },
  settingLabel: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[700],
  },
  toggle: {
    width: 48,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.neutral[300],
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  toggleActive: {
    backgroundColor: theme.colors.primary[500],
  },
  toggleIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.colors.neutral.white,
    ...theme.shadows.sm,
  },
  toggleIndicatorActive: {
    alignSelf: 'flex-end',
  },

  // Skip Link styles
  skipLink: {
    position: 'absolute',
    top: -100,
    left: theme.spacing.base,
    backgroundColor: theme.colors.primary[500],
    color: theme.colors.neutral.white,
    padding: theme.spacing.sm,
    borderRadius: theme.radius.sm,
    zIndex: 1000,
  },
  skipLinkFocused: {
    top: theme.spacing.base,
  },
  skipLinkText: {
    color: theme.colors.neutral.white,
    fontWeight: theme.typography.fontWeights.semibold,
  },
});

export default {
  HighContrastProvider,
  AccessibleButton,
  AccessibleImage,
  FocusManager,
  VoiceControl,
  TextToSpeech,
  AccessibilitySettings,
  AccessibilityAnnouncement,
  SkipLink,
};