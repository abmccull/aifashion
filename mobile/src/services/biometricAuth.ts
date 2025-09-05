import * as LocalAuthentication from 'expo-local-authentication';
import * as Keychain from 'react-native-keychain';
import { Platform, Alert } from 'react-native';
import { MMKV } from 'react-native-mmkv';
import { useAppStore } from '../store';

// Secure storage for biometric settings
const biometricStorage = new MMKV({
  id: 'biometric-auth',
  encryptionKey: 'biometric-key'
});

export enum BiometricType {
  NONE = 0,
  TOUCH_ID = 1,
  FACE_ID = 2,
  FINGERPRINT = 3,
  FACE = 4,
  IRIS = 5,
  UNKNOWN = 6
}

export enum BiometricAuthResult {
  SUCCESS = 'success',
  USER_CANCEL = 'user_cancel',
  USER_FALLBACK = 'user_fallback',
  SYSTEM_CANCEL = 'system_cancel',
  PASSCODE_NOT_SET = 'passcode_not_set',
  BIOMETRIC_NOT_AVAILABLE = 'biometric_not_available',
  BIOMETRIC_NOT_ENROLLED = 'biometric_not_enrolled',
  BIOMETRIC_ERROR = 'biometric_error',
  LOCKOUT = 'lockout',
  LOCKOUT_PERMANENT = 'lockout_permanent',
  UNKNOWN_ERROR = 'unknown_error'
}

export interface BiometricCapabilities {
  isAvailable: boolean;
  hasHardware: boolean;
  isEnrolled: boolean;
  supportedTypes: BiometricType[];
  securityLevel: 'weak' | 'strong';
}

export interface BiometricAuthOptions {
  promptMessage?: string;
  subPrompt?: string;
  description?: string;
  fallbackLabel?: string;
  negativeButtonLabel?: string;
  disableDeviceFallback?: boolean;
  requireConfirmation?: boolean;
  allowDeviceCredentials?: boolean;
}

export interface SecureCredentials {
  username: string;
  password: string;
  timestamp: number;
  version: number;
}

class BiometricAuthManager {
  private isInitialized = false;
  private capabilities: BiometricCapabilities | null = null;
  private lastAuthTime = 0;
  private authCooldown = 30000; // 30 seconds cooldown between failed attempts

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Check biometric capabilities
      this.capabilities = await this.checkBiometricCapabilities();
      
      // Initialize keychain security level
      await this.initializeKeychain();
      
      this.isInitialized = true;
      console.log('Biometric Auth Manager initialized:', this.capabilities);
    } catch (error) {
      console.error('Failed to initialize Biometric Auth Manager:', error);
      throw error;
    }
  }

  private async checkBiometricCapabilities(): Promise<BiometricCapabilities> {
    try {
      // Check if device has biometric hardware
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      
      // Check if biometric records are enrolled
      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      
      // Get supported authentication types
      const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync();
      
      // Get security level
      const securityLevel = await LocalAuthentication.getEnrolledLevelAsync();
      
      // Map Expo types to our enum
      const mappedTypes = supportedTypes.map(type => {
        switch (type) {
          case LocalAuthentication.AuthenticationType.FINGERPRINT:
            return BiometricType.FINGERPRINT;
          case LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION:
            return BiometricType.FACE;
          case LocalAuthentication.AuthenticationType.IRIS:
            return BiometricType.IRIS;
          default:
            return BiometricType.UNKNOWN;
        }
      });

      return {
        isAvailable: hasHardware && isEnrolled,
        hasHardware,
        isEnrolled,
        supportedTypes: mappedTypes,
        securityLevel: securityLevel === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG ? 'strong' : 'weak'
      };
    } catch (error) {
      console.error('Error checking biometric capabilities:', error);
      return {
        isAvailable: false,
        hasHardware: false,
        isEnrolled: false,
        supportedTypes: [],
        securityLevel: 'weak'
      };
    }
  }

  private async initializeKeychain(): Promise<void> {
    try {
      // Set keychain security options
      const options: Keychain.Options = {
        accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY,
        accessGroup: Platform.select({
          ios: 'group.com.nanobanana.tryonai',
          android: undefined
        }),
        authenticatePrompt: 'Authenticate to access your secure data',
        storage: Keychain.STORAGE_TYPE.AES,
        rules: Keychain.SECURITY_RULES.NONE,
        touchID: true,
        showModal: true
      };

      // Test keychain access
      const canAccess = await Keychain.canImplyAuthentication(options);
      console.log('Keychain access available:', canAccess);
    } catch (error) {
      console.warn('Keychain initialization warning:', error);
    }
  }

  // Public API methods

  /**
   * Check if biometric authentication is available
   */
  async isAvailable(): Promise<boolean> {
    if (!this.isInitialized) {
      await this.initialize();
    }
    return this.capabilities?.isAvailable || false;
  }

  /**
   * Get biometric capabilities
   */
  async getCapabilities(): Promise<BiometricCapabilities> {
    if (!this.isInitialized) {
      await this.initialize();
    }
    return this.capabilities || {
      isAvailable: false,
      hasHardware: false,
      isEnrolled: false,
      supportedTypes: [],
      securityLevel: 'weak'
    };
  }

  /**
   * Authenticate using biometrics
   */
  async authenticate(options?: BiometricAuthOptions): Promise<{
    success: boolean;
    result: BiometricAuthResult;
    error?: string;
  }> {
    try {
      // Check cooldown period
      if (Date.now() - this.lastAuthTime < this.authCooldown) {
        return {
          success: false,
          result: BiometricAuthResult.LOCKOUT,
          error: 'Authentication rate limited'
        };
      }

      // Check if biometrics are available
      if (!await this.isAvailable()) {
        return {
          success: false,
          result: BiometricAuthResult.BIOMETRIC_NOT_AVAILABLE,
          error: 'Biometric authentication not available'
        };
      }

      // Prepare authentication options
      const authOptions = {
        promptMessage: options?.promptMessage || 'Authenticate with biometrics',
        subPrompt: options?.subPrompt || 'Place your finger on the sensor or look at the camera',
        description: options?.description || 'Use your biometric to access the app',
        fallbackLabel: options?.fallbackLabel || 'Use Passcode',
        negativeButtonLabel: options?.negativeButtonLabel || 'Cancel',
        disableDeviceFallback: options?.disableDeviceFallback || false,
        requireConfirmation: options?.requireConfirmation !== false,
        allowDeviceCredentials: options?.allowDeviceCredentials || false
      };

      // Attempt authentication
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: authOptions.promptMessage,
        fallbackLabel: authOptions.fallbackLabel,
        disableDeviceFallback: authOptions.disableDeviceFallback,
        requireConfirmation: authOptions.requireConfirmation,
        cancelLabel: authOptions.negativeButtonLabel
      });

      // Update last auth time
      this.lastAuthTime = Date.now();

      if (result.success) {
        // Store successful auth timestamp
        biometricStorage.set('lastSuccessfulAuth', Date.now().toString());
        
        console.log('Biometric authentication successful');
        return {
          success: true,
          result: BiometricAuthResult.SUCCESS
        };
      } else {
        // Handle different error types
        let authResult: BiometricAuthResult;
        let errorMessage: string;

        switch (result.error) {
          case 'UserCancel':
            authResult = BiometricAuthResult.USER_CANCEL;
            errorMessage = 'Authentication cancelled by user';
            break;
          case 'UserFallback':
            authResult = BiometricAuthResult.USER_FALLBACK;
            errorMessage = 'User chose to use fallback authentication';
            break;
          case 'SystemCancel':
            authResult = BiometricAuthResult.SYSTEM_CANCEL;
            errorMessage = 'Authentication cancelled by system';
            break;
          case 'BiometricUnavailable':
            authResult = BiometricAuthResult.BIOMETRIC_NOT_AVAILABLE;
            errorMessage = 'Biometric authentication not available';
            break;
          case 'PasscodeNotSet':
            authResult = BiometricAuthResult.PASSCODE_NOT_SET;
            errorMessage = 'Device passcode not set';
            break;
          case 'NotEnrolled':
            authResult = BiometricAuthResult.BIOMETRIC_NOT_ENROLLED;
            errorMessage = 'No biometric data enrolled';
            break;
          case 'Lockout':
            authResult = BiometricAuthResult.LOCKOUT;
            errorMessage = 'Biometric authentication locked out';
            break;
          case 'LockoutPermanent':
            authResult = BiometricAuthResult.LOCKOUT_PERMANENT;
            errorMessage = 'Biometric authentication permanently locked out';
            break;
          default:
            authResult = BiometricAuthResult.UNKNOWN_ERROR;
            errorMessage = result.error || 'Unknown authentication error';
        }

        console.warn('Biometric authentication failed:', errorMessage);
        return {
          success: false,
          result: authResult,
          error: errorMessage
        };
      }
    } catch (error: any) {
      console.error('Biometric authentication error:', error);
      return {
        success: false,
        result: BiometricAuthResult.BIOMETRIC_ERROR,
        error: error.message || 'Authentication error'
      };
    }
  }

  /**
   * Store credentials securely with biometric protection
   */
  async storeCredentials(
    username: string,
    password: string,
    service: string = 'nanobananatryonai'
  ): Promise<boolean> {
    try {
      const credentials: SecureCredentials = {
        username,
        password,
        timestamp: Date.now(),
        version: 1
      };

      const options: Keychain.Options = {
        accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY,
        authenticatePrompt: 'Authenticate to save your credentials',
        storage: Keychain.STORAGE_TYPE.AES,
        touchID: true,
        showModal: true
      };

      const result = await Keychain.setInternetCredentials(
        service,
        credentials.username,
        JSON.stringify(credentials),
        options
      );

      if (result) {
        console.log('Credentials stored securely');
        biometricStorage.set('hasStoredCredentials', 'true');
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error storing credentials:', error);
      return false;
    }
  }

  /**
   * Retrieve stored credentials with biometric authentication
   */
  async retrieveCredentials(
    service: string = 'nanobananatryonai'
  ): Promise<SecureCredentials | null> {
    try {
      const options: Keychain.Options = {
        authenticatePrompt: 'Authenticate to access your credentials',
        storage: Keychain.STORAGE_TYPE.AES,
        touchID: true,
        showModal: true
      };

      const result = await Keychain.getInternetCredentials(service, options);
      
      if (result && !result.password) {
        console.log('No stored credentials found');
        return null;
      }

      if (result) {
        try {
          const credentials: SecureCredentials = JSON.parse(result.password);
          console.log('Credentials retrieved successfully');
          return credentials;
        } catch (parseError) {
          console.error('Error parsing stored credentials:', parseError);
          return null;
        }
      }

      return null;
    } catch (error: any) {
      console.error('Error retrieving credentials:', error);
      
      // Handle biometric authentication errors
      if (error.message.includes('UserCancel')) {
        console.log('User cancelled credential access');
      } else if (error.message.includes('BiometricUnavailable')) {
        console.warn('Biometric authentication not available for credential access');
      }
      
      return null;
    }
  }

  /**
   * Delete stored credentials
   */
  async deleteCredentials(service: string = 'nanobananatryonai'): Promise<boolean> {
    try {
      const result = await Keychain.resetInternetCredentials(service);
      
      if (result) {
        console.log('Credentials deleted successfully');
        biometricStorage.set('hasStoredCredentials', 'false');
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error deleting credentials:', error);
      return false;
    }
  }

  /**
   * Check if credentials are stored
   */
  async hasStoredCredentials(service: string = 'nanobananatryonai'): Promise<boolean> {
    try {
      const result = await Keychain.hasInternetCredentials(service);
      return result;
    } catch (error) {
      console.error('Error checking stored credentials:', error);
      return false;
    }
  }

  /**
   * Enable biometric authentication for the app
   */
  async enableBiometricAuth(): Promise<boolean> {
    try {
      // Check if biometrics are available
      if (!await this.isAvailable()) {
        Alert.alert(
          'Biometric Authentication',
          'Biometric authentication is not available on this device or no biometric data is enrolled.',
          [{ text: 'OK' }]
        );
        return false;
      }

      // Test authentication
      const authResult = await this.authenticate({
        promptMessage: 'Enable biometric authentication',
        description: 'Authenticate to enable biometric login for the app'
      });

      if (authResult.success) {
        // Update app settings
        useAppStore.getState().updateSettings({ biometricAuth: true });
        biometricStorage.set('biometricEnabled', 'true');
        
        Alert.alert(
          'Success',
          'Biometric authentication has been enabled for the app.',
          [{ text: 'OK' }]
        );
        
        return true;
      } else {
        Alert.alert(
          'Authentication Failed',
          authResult.error || 'Failed to enable biometric authentication.',
          [{ text: 'OK' }]
        );
        
        return false;
      }
    } catch (error) {
      console.error('Error enabling biometric auth:', error);
      Alert.alert(
        'Error',
        'An error occurred while enabling biometric authentication.',
        [{ text: 'OK' }]
      );
      return false;
    }
  }

  /**
   * Disable biometric authentication for the app
   */
  disableBiometricAuth(): void {
    try {
      // Update app settings
      useAppStore.getState().updateSettings({ biometricAuth: false });
      biometricStorage.set('biometricEnabled', 'false');
      
      console.log('Biometric authentication disabled');
      
      Alert.alert(
        'Disabled',
        'Biometric authentication has been disabled. You can re-enable it in settings.',
        [{ text: 'OK' }]
      );
    } catch (error) {
      console.error('Error disabling biometric auth:', error);
    }
  }

  /**
   * Check if biometric authentication is enabled in app settings
   */
  isBiometricAuthEnabled(): boolean {
    const { settings } = useAppStore.getState();
    return settings.biometricAuth;
  }

  /**
   * Get biometric type name for UI display
   */
  getBiometricTypeName(): string {
    if (!this.capabilities) return 'Biometric';

    const types = this.capabilities.supportedTypes;
    
    if (types.includes(BiometricType.FACE_ID)) return 'Face ID';
    if (types.includes(BiometricType.TOUCH_ID)) return 'Touch ID';
    if (types.includes(BiometricType.FINGERPRINT)) return 'Fingerprint';
    if (types.includes(BiometricType.FACE)) return 'Face Recognition';
    if (types.includes(BiometricType.IRIS)) return 'Iris';
    
    return 'Biometric Authentication';
  }

  /**
   * Get last successful authentication time
   */
  getLastAuthTime(): number {
    try {
      const lastAuth = biometricStorage.getString('lastSuccessfulAuth');
      return lastAuth ? parseInt(lastAuth, 10) : 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Clear all biometric data and settings
   */
  async clearAllData(): Promise<void> {
    try {
      await this.deleteCredentials();
      biometricStorage.clearAll();
      console.log('All biometric data cleared');
    } catch (error) {
      console.error('Error clearing biometric data:', error);
    }
  }

  destroy(): void {
    this.isInitialized = false;
    this.capabilities = null;
    console.log('Biometric Auth Manager destroyed');
  }
}

// Export singleton instance
export const biometricAuth = new BiometricAuthManager();

// React hook for biometric authentication
export const useBiometricAuth = () => {
  const { settings, updateSettings } = useAppStore();
  
  return {
    isEnabled: settings.biometricAuth,
    isAvailable: biometricAuth.isAvailable.bind(biometricAuth),
    getCapabilities: biometricAuth.getCapabilities.bind(biometricAuth),
    authenticate: biometricAuth.authenticate.bind(biometricAuth),
    storeCredentials: biometricAuth.storeCredentials.bind(biometricAuth),
    retrieveCredentials: biometricAuth.retrieveCredentials.bind(biometricAuth),
    deleteCredentials: biometricAuth.deleteCredentials.bind(biometricAuth),
    hasStoredCredentials: biometricAuth.hasStoredCredentials.bind(biometricAuth),
    enableBiometricAuth: biometricAuth.enableBiometricAuth.bind(biometricAuth),
    disableBiometricAuth: biometricAuth.disableBiometricAuth.bind(biometricAuth),
    getBiometricTypeName: biometricAuth.getBiometricTypeName.bind(biometricAuth),
    getLastAuthTime: biometricAuth.getLastAuthTime.bind(biometricAuth),
    clearAllData: biometricAuth.clearAllData.bind(biometricAuth)
  };
};

export default biometricAuth;