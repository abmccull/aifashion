import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
} from 'react-native';
import { Camera, CameraType, FlashMode, CameraCapturedPicture } from 'expo-camera';
import { StackScreenProps } from '@react-navigation/stack';
import * as MediaLibrary from 'expo-media-library';

import { RootStackParamList } from '@/types';
import { COLORS, SPACING, TYPOGRAPHY, RADIUS } from '@/constants';

type Props = StackScreenProps<RootStackParamList, 'Camera'>;

export default function CameraScreen({ navigation }: Props) {
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [, setHasMediaLibraryPermission] = useState<boolean | null>(null);
  const [cameraType] = useState(CameraType.back);
  const [flashMode, setFlashMode] = useState(FlashMode.off);
  const [isCapturing, setIsCapturing] = useState(false);
  const cameraRef = useRef<Camera>(null);

  useEffect(() => {
    requestPermissions();
  }, []);

  const requestPermissions = async () => {
    const cameraStatus = await Camera.requestCameraPermissionsAsync();
    const mediaLibraryStatus = await MediaLibrary.requestPermissionsAsync();
    
    setHasCameraPermission(cameraStatus.status === 'granted');
    setHasMediaLibraryPermission(mediaLibraryStatus.status === 'granted');
  };

  const takePicture = async () => {
    if (!cameraRef.current || isCapturing) return;

    try {
      setIsCapturing(true);
      
      const photo: CameraCapturedPicture = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: false,
        exif: false,
      });

      // Navigate to preview screen with the captured image
      navigation.navigate('Preview', { imageUri: photo.uri, type: 'user' });
    } catch (error) {
      console.error('Error taking picture:', error);
      Alert.alert('Error', 'Failed to take picture. Please try again.');
    } finally {
      setIsCapturing(false);
    }
  };

  const toggleFlash = () => {
    setFlashMode(current => 
      current === FlashMode.off ? FlashMode.on : FlashMode.off
    );
  };

  const goBack = () => {
    navigation.goBack();
  };

  if (hasCameraPermission === null) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>Requesting camera permissions...</Text>
      </View>
    );
  }

  if (hasCameraPermission === false) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>
          Camera access is required to capture photos for virtual try-on. Please enable camera permissions in your device settings.
        </Text>
        <TouchableOpacity
          style={styles.settingsButton}
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.settingsButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.cameraContainer}>
        <Camera
          ref={cameraRef}
          style={styles.camera}
          type={cameraType}
          flashMode={flashMode}
          ratio="16:9"
        >
          {/* Top Controls */}
          <View style={styles.topControls}>
            <TouchableOpacity
              style={styles.controlButton}
              onPress={goBack}
              accessibilityRole="button"
              accessibilityLabel="Close camera"
            >
              <Text style={styles.controlButtonText}>✕</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.controlButton}
              onPress={toggleFlash}
              accessibilityRole="button"
              accessibilityLabel={flashMode === FlashMode.off ? 'Turn flash on' : 'Turn flash off'}
            >
              <Text style={styles.controlButtonText}>
                {flashMode === FlashMode.off ? '⚡' : '⚡️'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Camera Guide Overlay */}
          <View style={styles.guideContainer}>
            <View style={styles.guide}>
              <View style={styles.guideFrame} />
              <Text style={styles.guideText}>
                Position yourself in frame
              </Text>
            </View>
          </View>

          {/* Bottom Controls */}
          <View style={styles.bottomControls}>
            <View style={styles.captureContainer}>
              <TouchableOpacity
                style={[
                  styles.captureButton,
                  isCapturing && styles.captureButtonActive,
                ]}
                onPress={takePicture}
                disabled={isCapturing}
                accessibilityRole="button"
                accessibilityLabel="Take photo"
                accessibilityState={{ disabled: isCapturing }}
              >
                <View style={styles.captureButtonInner} />
              </TouchableOpacity>
            </View>
          </View>
        </Camera>
      </View>

      {/* Instructions */}
      <View style={styles.instructionsContainer}>
        <Text style={styles.instructionsTitle}>How to capture:</Text>
        <Text style={styles.instructionsText}>
          • Hold your phone steady{'\n'}
          • Ensure good lighting{'\n'}
          • Frame yourself clearly{'\n'}
          • Tap the capture button
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bottomControls: {
    paddingBottom: SPACING.xl,
    paddingHorizontal: SPACING.md,
  },
  camera: {
    flex: 1,
  },
  cameraContainer: {
    flex: 1,
    overflow: 'hidden',
  },
  captureButton: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderColor: COLORS.primary[500],
    borderRadius: RADIUS.full,
    borderWidth: 4,
    elevation: 5,
    height: 80,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    width: 80,
  },
  captureButtonActive: {
    backgroundColor: COLORS.primary[100],
  },
  captureButtonInner: {
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.full,
    height: 60,
    width: 60,
  },
  captureContainer: {
    alignItems: 'center',
  },
  container: {
    backgroundColor: COLORS.neutral[900],
    flex: 1,
  },
  controlButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: RADIUS.full,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  controlButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  guide: {
    alignItems: 'center',
  },
  guideContainer: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  guideFrame: {
    backgroundColor: 'transparent',
    borderColor: COLORS.primary[500],
    borderRadius: RADIUS.xl,
    borderStyle: 'dashed',
    borderWidth: 2,
    height: 250,
    width: 250,
  },
  guideText: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: RADIUS.lg,
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.medium,
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    textAlign: 'center',
  },
  instructionsContainer: {
    backgroundColor: COLORS.neutral[50],
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  instructionsText: {
    color: COLORS.neutral[600],
    fontSize: TYPOGRAPHY.fontSizes.sm,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.sm,
  },
  instructionsTitle: {
    color: COLORS.neutral[900],
    fontSize: TYPOGRAPHY.fontSizes.lg,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
    marginBottom: SPACING.sm,
  },
  permissionContainer: {
    alignItems: 'center',
    backgroundColor: COLORS.neutral[50],
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  permissionText: {
    color: COLORS.neutral[700],
    fontSize: TYPOGRAPHY.fontSizes.lg,
    lineHeight: TYPOGRAPHY.lineHeights.relaxed * TYPOGRAPHY.fontSizes.lg,
    marginBottom: SPACING.xl,
    textAlign: 'center',
  },
  settingsButton: {
    backgroundColor: COLORS.primary[500],
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  settingsButtonText: {
    color: '#fff',
    fontSize: TYPOGRAPHY.fontSizes.base,
    fontWeight: TYPOGRAPHY.fontWeights.semibold,
  },
  topControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    zIndex: 1,
  },
});