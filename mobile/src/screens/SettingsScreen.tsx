import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Switch,
  Alert,
} from 'react-native';
import { StackScreenProps } from '@react-navigation/stack';

import { RootStackParamList, UserPreferences } from '@/types';
import { COLORS, SPACING, TYPOGRAPHY, RADIUS } from '@/constants';

type Props = StackScreenProps<RootStackParamList, 'Settings'>;

interface SettingsSection {
  title: string;
  items: SettingsItem[];
}

interface SettingsItem {
  id: string;
  title: string;
  subtitle?: string;
  type: 'toggle' | 'action' | 'navigation';
  value?: boolean;
  onPress?: () => void;
  destructive?: boolean;
}

export default function SettingsScreen({ navigation }: Props) {
  const [preferences, setPreferences] = useState<UserPreferences>({
    notifications: true,
    cameraFlash: false,
    autoSave: true,
    ripenessAlerts: true,
    theme: 'system',
  });

  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Load user preferences
    loadPreferences();
  }, []);

  const loadPreferences = async () => {
    try {
      // TODO: Load from storage or API
      console.log('Loading preferences...');
    } catch (error) {
      console.error('Failed to load preferences:', error);
    }
  };

  const updatePreference = async (key: keyof UserPreferences, value: any) => {
    try {
      const newPreferences = { ...preferences, [key]: value };
      setPreferences(newPreferences);
      
      // TODO: Save to storage or API
      console.log('Saving preferences:', newPreferences);
    } catch (error) {
      console.error('Failed to save preferences:', error);
      Alert.alert('Error', 'Failed to save settings. Please try again.');
    }
  };

  const handleUpgradeToPremium = () => {
    navigation.navigate('Paywall');
  };

  const handleViewAnalysisHistory = () => {
    // TODO: Navigate to analysis history screen
    Alert.alert('Coming Soon', 'Analysis history feature is coming soon!');
  };

  const handleExportData = () => {
    Alert.alert('Export Data', 'Your analysis data will be exported and shared.');
  };

  const handleContactSupport = () => {
    Alert.alert(
      'Contact Support',
      'Would you like to send us an email?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send Email', onPress: () => console.log('Opening email...') },
      ]
    );
  };

  const handleRateApp = () => {
    Alert.alert('Rate Nano-Banana', 'Thanks for considering rating our app!');
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Sign Out', 
          style: 'destructive',
          onPress: () => {
            // TODO: Implement sign out
            console.log('Signing out...');
          }
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete Account',
      'Are you sure you want to permanently delete your account? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete Account', 
          style: 'destructive',
          onPress: () => {
            // TODO: Implement account deletion
            console.log('Deleting account...');
          }
        },
      ]
    );
  };

  const settingsSections: SettingsSection[] = [
    {
      title: 'Preferences',
      items: [
        {
          id: 'notifications',
          title: 'Push Notifications',
          subtitle: 'Receive alerts about ripeness updates',
          type: 'toggle',
          value: preferences.notifications,
          onPress: () => updatePreference('notifications', !preferences.notifications),
        },
        {
          id: 'cameraFlash',
          title: 'Camera Flash',
          subtitle: 'Use flash when scanning bananas',
          type: 'toggle',
          value: preferences.cameraFlash,
          onPress: () => updatePreference('cameraFlash', !preferences.cameraFlash),
        },
        {
          id: 'autoSave',
          title: 'Auto-Save Analysis',
          subtitle: 'Automatically save scan results',
          type: 'toggle',
          value: preferences.autoSave,
          onPress: () => updatePreference('autoSave', !preferences.autoSave),
        },
        {
          id: 'ripenessAlerts',
          title: 'Ripeness Alerts',
          subtitle: 'Get notified when bananas reach optimal ripeness',
          type: 'toggle',
          value: preferences.ripenessAlerts,
          onPress: () => updatePreference('ripenessAlerts', !preferences.ripenessAlerts),
        },
      ],
    },
    {
      title: 'Premium',
      items: [
        {
          id: 'upgrade',
          title: 'Upgrade to Premium',
          subtitle: 'Unlock unlimited scans and advanced features',
          type: 'navigation',
          onPress: handleUpgradeToPremium,
        },
      ],
    },
    {
      title: 'Data',
      items: [
        {
          id: 'analysisHistory',
          title: 'Analysis History',
          subtitle: 'View your past banana scans',
          type: 'navigation',
          onPress: handleViewAnalysisHistory,
        },
        {
          id: 'exportData',
          title: 'Export Data',
          subtitle: 'Download your analysis data',
          type: 'action',
          onPress: handleExportData,
        },
      ],
    },
    {
      title: 'Support',
      items: [
        {
          id: 'contactSupport',
          title: 'Contact Support',
          subtitle: 'Get help with the app',
          type: 'action',
          onPress: handleContactSupport,
        },
        {
          id: 'rateApp',
          title: 'Rate Nano-Banana',
          subtitle: 'Leave a review in the App Store',
          type: 'action',
          onPress: handleRateApp,
        },
      ],
    },
    {
      title: 'Account',
      items: [
        {
          id: 'signOut',
          title: 'Sign Out',
          type: 'action',
          onPress: handleSignOut,
          destructive: true,
        },
        {
          id: 'deleteAccount',
          title: 'Delete Account',
          subtitle: 'Permanently delete your account and data',
          type: 'action',
          onPress: handleDeleteAccount,
          destructive: true,
        },
      ],
    },
  ];

  const renderSettingsItem = (item: SettingsItem) => {
    return (
      <TouchableOpacity
        key={item.id}
        style={[
          styles.settingsItem,
          item.type === 'toggle' && styles.toggleItem,
        ]}
        onPress={item.onPress}
        disabled={isLoading}
      >
        <View style={styles.itemContent}>
          <Text style={[
            styles.itemTitle,
            item.destructive && styles.destructiveText,
          ]}>
            {item.title}
          </Text>
          {item.subtitle && (
            <Text style={styles.itemSubtitle}>{item.subtitle}</Text>
          )}
        </View>
        
        {item.type === 'toggle' && (
          <Switch
            value={item.value}
            onValueChange={() => item.onPress?.()}
            trackColor={{ 
              false: COLORS.neutral[300], 
              true: COLORS.primary[200] 
            }}
            thumbColor={item.value ? COLORS.primary[500] : COLORS.neutral[50]}
            ios_backgroundColor={COLORS.neutral[300]}
          />
        )}
        
        {item.type === 'navigation' && (
          <Text style={styles.chevron}>›</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* App Info */}
        <View style={styles.appInfo}>
          <Text style={styles.appName}>Nano-Banana</Text>
          <Text style={styles.appVersion}>Version 1.0.0</Text>
        </View>

        {/* Settings Sections */}
        {settingsSections.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.sectionContent}>
              {section.items.map(renderSettingsItem)}
            </View>
          </View>
        ))}

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Made with 🍌 for banana lovers everywhere
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.neutral[100],
  },
  scrollView: {
    flex: 1,
  },
  appInfo: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
    backgroundColor: COLORS.neutral[50],
    borderBottomWidth: 1,
    borderBottomColor: COLORS.neutral[200],
  },
  appName: {
    fontSize: TYPOGRAPHY.fontSizes['2xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    color: COLORS.neutral[900],
    marginBottom: SPACING.xs,
  },
  appVersion: {
    fontSize: TYPOGRAPHY.fontSizes.sm,
    color: COLORS.neutral[600],
  },
  section: {
    marginTop: SPACING.lg,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    color: COLORS.neutral[500],
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  sectionContent: {
    backgroundColor: COLORS.neutral[50],
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: COLORS.neutral[200],
  },
  settingsItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.neutral[200],
    backgroundColor: COLORS.neutral[50],
  },
  toggleItem: {
    justifyContent: 'space-between',
  },
  itemContent: {
    flex: 1,
  },
  itemTitle: {
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
    color: COLORS.neutral[900],
    marginBottom: 2,
  },
  itemSubtitle: {
    fontSize: TYPOGRAPHY.fontSizes.sm,
    color: COLORS.neutral[600],
    lineHeight: TYPOGRAPHY.lineHeights.snug * TYPOGRAPHY.fontSizes.sm,
  },
  destructiveText: {
    color: COLORS.error,
  },
  chevron: {
    fontSize: 20,
    color: COLORS.neutral[400],
    fontWeight: TYPOGRAPHY.fontWeights.light,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
  },
  footerText: {
    fontSize: TYPOGRAPHY.fontSizes.sm,
    color: COLORS.neutral[500],
    textAlign: 'center',
  },
});