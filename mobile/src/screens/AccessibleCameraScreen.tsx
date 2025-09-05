import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
  Dimensions,
  Platform,
} from 'react-native';
import { Camera, CameraType, FlashMode, CameraCapturedPicture } from 'expo-camera';
import { StackScreenProps } from '@react-navigation/stack';
import * as MediaLibrary from 'expo-media-library';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { RootStackParamList } from '@/types';
import { theme } from '@/theme/theme';
import { 
  EnhancedAccessibilityHelper, 
  AccessibleHeading, 
  EnhancedAccessibleButton 
} from '../components/EnhancedAccessibilityHelper';

type Props = StackScreenProps<RootStackParamList, 'Camera'>;

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export default function AccessibleCameraScreen({ navigation }: Props) {
  // Permission states
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [hasMediaLibraryPermission, setHasMediaLibraryPermission] = useState<boolean | null>(null);
  
  // Camera states
  const [cameraType, setCameraType] = useState(CameraType.back);
  const [flashMode, setFlashMode] = useState(FlashMode.off);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isCameraReady, setIsCameraReady] = useState(false);
  
  // Accessibility states
  const [accessibilitySettings, setAccessibilitySettings] = useState({
    screenReaderEnabled: false,
    reduceMotionEnabled: false
  });

  // Refs
  const cameraRef = useRef<Camera>(null);
  const captureButtonRef = useRef<TouchableOpacity>(null);

  useEffect(() => {
    initializeScreen();
  }, []);

  const initializeScreen = async () => {
    // Get accessibility settings
    const settings = await EnhancedAccessibilityHelper.getAccessibilitySettings();
    setAccessibilitySettings(settings);

    // Request permissions
    await requestPermissions();

    // Announce screen ready
    if (settings.screenReaderEnabled) {
      EnhancedAccessibilityHelper.announce(
        'Camera screen loaded. Position yourself for a photo and use the capture button.',
        { priority: 'high', delay: 1000 }
      );
    }
  };

  const requestPermissions = async () => {
    try {
      const cameraStatus = await Camera.requestCameraPermissionsAsync();
      const mediaLibraryStatus = await MediaLibrary.requestPermissionsAsync();
      
      setHasCameraPermission(cameraStatus.status === 'granted');
      setHasMediaLibraryPermission(mediaLibraryStatus.status === 'granted');

      // Announce permission status
      if (accessibilitySettings.screenReaderEnabled) {
        if (cameraStatus.status !== 'granted') {
          EnhancedAccessibilityHelper.announce(
            'Camera permission denied. Please enable camera access in settings.',
            { priority: 'high' }
          );
        } else {
          EnhancedAccessibilityHelper.announce(
            'Camera permission granted. Camera is ready.',
            { priority: 'low' }
          );
        }
      }
    } catch (error) {
      console.error('Permission request error:', error);
      if (accessibilitySettings.screenReaderEnabled) {
        EnhancedAccessibilityHelper.announce('Error requesting permissions', { priority: 'high' });
      }
    }
  };

  const onCameraReady = () => {
    setIsCameraReady(true);
    if (accessibilitySettings.screenReaderEnabled) {
      EnhancedAccessibilityHelper.announce(
        'Camera is ready. You can now take photos.',
        { priority: 'low', delay: 500 }
      );
    }
  };

  const takePicture = async () => {
    if (!cameraRef.current || isCapturing || !isCameraReady) {
      if (accessibilitySettings.screenReaderEnabled) {
        EnhancedAccessibilityHelper.announce(
          'Camera not ready or already capturing', 
          { priority: 'high' }
        );
      }
      return;
    }

    try {
      setIsCapturing(true);
      
      // Announce capture starting
      if (accessibilitySettings.screenReaderEnabled) {
        EnhancedAccessibilityHelper.announce(
          'Taking photo in 3, 2, 1',
          { priority: 'high' }
        );
      }

      // Haptic feedback for capture
      await EnhancedAccessibilityHelper.hapticFeedback.button();
      
      const photo: CameraCapturedPicture = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: false,
        exif: false,
      });

      // Success haptic
      await EnhancedAccessibilityHelper.hapticFeedback.success();

      // Announce success
      if (accessibilitySettings.screenReaderEnabled) {
        EnhancedAccessibilityHelper.announce(
          'Photo captured successfully. Navigating to preview.',
          { priority: 'high' }
        );
      }

      // Navigate to preview screen with the captured image
      navigation.navigate('Preview', { imageUri: photo.uri });
      
    } catch (error) {
      console.error('Error taking picture:', error);
      
      // Error haptic
      await EnhancedAccessibilityHelper.hapticFeedback.error();
      
      // Announce error
      if (accessibilitySettings.screenReaderEnabled) {
        EnhancedAccessibilityHelper.announce(
          'Failed to take picture. Please try again.',
          { priority: 'high' }
        );
      }
      
      Alert.alert('Error', 'Failed to take picture. Please try again.');
    } finally {
      setIsCapturing(false);
    }
  };

  const toggleFlash = async () => {
    const newFlashMode = flashMode === FlashMode.off ? FlashMode.on : FlashMode.off;
    setFlashMode(newFlashMode);
    
    await EnhancedAccessibilityHelper.hapticFeedback.selection();
    
    if (accessibilitySettings.screenReaderEnabled) {
      EnhancedAccessibilityHelper.announce(
        `Flash ${newFlashMode === FlashMode.on ? 'enabled' : 'disabled'}`,
        { priority: 'low' }
      );
    }
  };

  const toggleCameraType = async () => {
    const newCameraType = cameraType === CameraType.back ? CameraType.front : CameraType.back;
    setCameraType(newCameraType);
    
    await EnhancedAccessibilityHelper.hapticFeedback.selection();
    
    if (accessibilitySettings.screenReaderEnabled) {
      EnhancedAccessibilityHelper.announce(
        `Switched to ${newCameraType === CameraType.back ? 'back' : 'front'} camera`,
        { priority: 'low' }
      );
    }
  };

  const goBack = () => {
    if (accessibilitySettings.screenReaderEnabled) {
      EnhancedAccessibilityHelper.announce('Returning to home screen', { priority: 'low' });
    }
    navigation.goBack();
  };

  // Permission denied state
  if (hasCameraPermission === null) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <AccessibleHeading level={1} style={styles.permissionHeading}>
          Camera Setup
        </AccessibleHeading>
        <Text 
          style={styles.permissionText}
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
        >
          Requesting camera permissions...
        </Text>
      </SafeAreaView>
    );
  }

  if (hasCameraPermission === false) {
    return (
      <SafeAreaView 
        style={styles.permissionContainer}
        accessibilityRole="main"
        accessibilityLabel="Camera permission required"
      >
        <AccessibleHeading level={1} style={styles.permissionHeading}>
          Camera Access Required
        </AccessibleHeading>
        <Text 
          style={styles.permissionText}
          accessibilityRole="text"
        >
          Camera access is required to capture photos for virtual try-on. Please enable camera permissions in your device settings.
        </Text>
        <EnhancedAccessibleButton
          onPress={goBack}
          accessibilityLabel="Go back to home screen"
          accessibilityHint="Returns to the previous screen"
          style={styles.settingsButton}
          voiceControlAction="back"
        >
          <Text style={styles.settingsButtonText}>Go Back</Text>
        </EnhancedAccessibleButton>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView 
      style={styles.container}
      accessibilityRole="main"
      accessibilityLabel="Camera screen"
    >
      {/* Camera Header */}
      <View 
        style={styles.header}
        accessibilityRole="banner"
      >
        <EnhancedAccessibleButton
          onPress={goBack}
          accessibilityLabel="Go back"
          accessibilityHint="Return to the previous screen"
          style={styles.backButton}
          voiceControlAction="back"
        >
          <Ionicons 
            name="arrow-back" 
            size={24} 
            color={theme.colors.neutral.white}
            accessibilityElementsHidden={true}
          />
        </EnhancedAccessibleButton>

        <AccessibleHeading level={1} style={styles.headerTitle}>
          Take Photo
        </AccessibleHeading>

        <EnhancedAccessibleButton
          onPress={toggleFlash}
          accessibilityLabel={`Flash ${flashMode === FlashMode.on ? 'on' : 'off'}`}
          accessibilityHint="Toggle camera flash on or off"
          style={styles.flashButton}
          voiceControlAction="flash"
        >
          <Ionicons
            name={flashMode === FlashMode.on ? 'flash' : 'flash-off'}
            size={24}
            color={flashMode === FlashMode.on ? theme.colors.accent.gold : theme.colors.neutral.white}
            accessibilityElementsHidden={true}
          />
        </EnhancedAccessibleButton>
      </View>

      {/* Camera View */}
      <View style={styles.cameraContainer}>
        <Camera
          ref={cameraRef}
          style={styles.camera}
          type={cameraType}
          flashMode={flashMode}
          onCameraReady={onCameraReady}
          accessibilityRole="image"
          accessibilityLabel="Camera viewfinder. Position yourself for the photo."
          accessible={true}
        />

        {/* Camera overlay with guidelines */}
        <View 
          style={styles.overlay}
          accessibilityElementsHidden={true}
        >
          <View style={styles.guideline}>
            <Text style={styles.guidelineText}>
              Position yourself within the frame
            </Text>
          </View>
        </View>

        {/* Capture Status */}
        {isCapturing && (
          <View 
            style={styles.capturingOverlay}
            accessibilityRole="status"
            accessibilityLabel="Taking photo"
            accessibilityLiveRegion="assertive"
          >
            <Text style={styles.capturingText}>Taking Photo...</Text>
          </View>
        )}
      </View>

      {/* Camera Controls */}
      <View 
        style={styles.controls}
        accessibilityRole="toolbar"
        accessibilityLabel="Camera controls"
      >
        {/* Camera flip button */}
        <EnhancedAccessibleButton
          onPress={toggleCameraType}
          accessibilityLabel={`Switch to ${cameraType === CameraType.back ? 'front' : 'back'} camera`}
          accessibilityHint="Toggle between front and back camera"
          style={styles.controlButton}
          voiceControlAction="flip"
        >
          <Ionicons
            name="camera-reverse"
            size={32}
            color={theme.colors.neutral.white}
            accessibilityElementsHidden={true}
          />
        </EnhancedAccessibleButton>

        {/* Capture button */}
        <EnhancedAccessibleButton
          ref={captureButtonRef}
          onPress={takePicture}
          disabled={!isCameraReady || isCapturing}
          accessibilityLabel="Capture photo"
          accessibilityHint="Take a photo for virtual try-on"
          accessibilityState={{ 
            disabled: !isCameraReady || isCapturing,
            busy: isCapturing 
          }}
          style={[
            styles.captureButton,
            (!isCameraReady || isCapturing) && styles.captureButtonDisabled
          ]}
          voiceControlAction="camera"
          hapticType="button"
        >
          <View style={styles.captureButtonInner}>
            {isCapturing ? (
              <View style={styles.capturingIndicator} />
            ) : (
              <Ionicons
                name="camera"
                size={32}
                color={theme.colors.neutral.white}
                accessibilityElementsHidden={true}
              />
            )}
          </View>
        </EnhancedAccessibleButton>

        {/* Placeholder for additional controls */}
        <View style={styles.controlButton} />
      </View>

      {/* Voice Control Help */}
      {accessibilitySettings.screenReaderEnabled && (
        <View 
          style={styles.voiceControlHelp}
          accessibilityRole="complementary"
          accessibilityLabel="Voice control instructions"
        >
          <Text 
            style={styles.voiceControlText}
            accessibilityRole="text"
          >
            Voice commands: Say "take photo" to capture, "flip camera" to switch cameras, or "flash" to toggle flash.
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.neutral.black,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    zIndex: 1,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  flashButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  camera: {
    flex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  guideline: {
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.5)',
    borderRadius: theme.radius.lg,
    width: screenWidth * 0.8,
    height: screenHeight * 0.6,
    justifyContent: 'flex-end',
    padding: theme.spacing.lg,
  },
  guidelineText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.base,
    textAlign: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    padding: theme.spacing.sm,
    borderRadius: theme.radius.sm,
  },
  capturingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  capturingText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.xl,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  controlButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.colors.primary[500],
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: theme.colors.neutral.white,
  },
  captureButtonDisabled: {
    backgroundColor: theme.colors.neutral[400],
    opacity: 0.6,
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  capturingIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.colors.accent.gold,
  },
  voiceControlHelp: {
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    padding: theme.spacing.base,
  },
  voiceControlText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.sm,
    textAlign: 'center',
    opacity: 0.8,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.neutral.white,
  },
  permissionHeading: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    marginBottom: theme.spacing.lg,
    textAlign: 'center',
  },
  permissionText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
    marginBottom: theme.spacing.xl,
  },
  settingsButton: {
    backgroundColor: theme.colors.primary[500],
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.base,
    borderRadius: theme.radius.lg,
    minHeight: 48,
  },
  settingsButtonText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.semibold,
  },
});