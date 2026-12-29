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
import { COLORS, SPACING, TYPOGRAPHY } from '@/constants';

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
    styleAlerts: true,
    favoriteCategories: [],
    theme: 'system',
  });

  const [isLoading] = useState(false);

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
          id: 'styleAlerts',
          title: 'Style alerts',
          subtitle: 'Get notified about saved looks and wardrobe updates',
          type: 'toggle',
          value: preferences.styleAlerts,
          onPress: () => updatePreference('styleAlerts', !preferences.styleAlerts),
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
  appInfo: {
    alignItems: 'center',
    backgroundColor: COLORS.neutral[50],
    borderBottomColor: COLORS.neutral[200],
    borderBottomWidth: 1,
    paddingVertical: SPACING.xl,
  },
  appName: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes['2xl'],
    fontWeight: TYPOGRAPHY.fontWeights.bold,
    marginBottom: SPACING.xs,
  },
  appVersion: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.sm,
  },
  chevron: {
    color: COLORS.neutral[400],
    fontSize: 20,
    fontWeight: TYPOGRAPHY.fontWeights.light,
  },
  container: {
    backgroundColor: COLORS.neutral[100],
    flex: 1,
  },
  destructiveText: {
    color: COLORS.error,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: SPACING.xl,
  },
  footerText: {
    color: COLORS.neutral[500],
    fontSize: TYPOGRAPHY.fontSizes.sm,
    textAlign: 'center',
  },
  itemContent: {
    flex: 1,
  },
  itemSubtitle: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.sm,
    lineHeight: TYPOGRAPHY.lineHeights.snug * TYPOGRAPHY.fontSizes.sm,
  },
  itemTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
    marginBottom: 2,
  },
  scrollView: {
    flex: 1,
  },
  section: {
    marginTop: SPACING.lg,
  },
  sectionContent: {
    backgroundColor: COLORS.neutral[50],
    borderBottomWidth: 1,
    borderColor: COLORS.neutral[200],
    borderTopWidth: 1,
  },
  sectionTitle: {
    color: COLORS.neutral[500],
    fontSize: TYPOGRAPHY.fontSizes.sm,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    letterSpacing: 0.5,
    paddingBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    textTransform: 'uppercase',
  },
  settingsItem: {
    alignItems: 'center',
    backgroundColor: COLORS.neutral[50],
    borderBottomColor: COLORS.neutral[200],
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  toggleItem: {
    justifyContent: 'space-between',
  },
});