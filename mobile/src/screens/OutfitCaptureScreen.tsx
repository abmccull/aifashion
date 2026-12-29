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
  StatusBar,
} from 'react-native';
import { Camera, CameraType, FlashMode, CameraCapturedPicture } from 'expo-camera';
import { StackScreenProps } from '@react-navigation/stack';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as MediaLibrary from 'expo-media-library';

import { RootStackParamList } from '../types';
import { theme } from '../theme/theme';
import { LoadingFashion } from '../components/LoadingFashion';

type Props = StackScreenProps<RootStackParamList, 'OutfitCapture'>;

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export default function OutfitCaptureScreen({ navigation }: Props) {
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [hasMediaLibraryPermission, setHasMediaLibraryPermission] = useState<boolean | null>(null);
  const [cameraType, setCameraType] = useState(CameraType.front); // Front camera for fashion try-on
  const [flashMode, setFlashMode] = useState(FlashMode.off);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showGuides, setShowGuides] = useState(true);
  
  const cameraRef = useRef<Camera>(null);

  // Animation values
  const overlayOpacity = useSharedValue(0.8);
  const pulseAnimation = useSharedValue(1);
  const captureScale = useSharedValue(1);
  const flashAnimation = useSharedValue(0);

  useEffect(() => {
    requestPermissions();
    
    // Set status bar for camera
    StatusBar.setBarStyle('light-content', true);
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor('transparent', true);
      StatusBar.setTranslucent(true);
    }

    // Start guide animations
    startGuideAnimations();

    return () => {
      StatusBar.setBarStyle('dark-content', true);
    };
  }, []);

  const startGuideAnimations = () => {
    // Pulsing animation for guidance
    pulseAnimation.value = withRepeat(
      withSequence(
        withTiming(1.1, { duration: 1500 }),
        withTiming(1, { duration: 1500 })
      ),
      -1,
      false
    );

    // Breathing animation for overlay
    overlayOpacity.value = withRepeat(
      withSequence(
        withTiming(0.6, { duration: 2000 }),
        withTiming(0.8, { duration: 2000 })
      ),
      -1,
      false
    );
  };

  const requestPermissions = async () => {
    try {
      const cameraStatus = await Camera.requestCameraPermissionsAsync();
      const mediaLibraryStatus = await MediaLibrary.requestPermissionsAsync();
      
      setHasCameraPermission(cameraStatus.status === 'granted');
      setHasMediaLibraryPermission(mediaLibraryStatus.status === 'granted');
    } catch (error) {
      console.error('Permission request failed:', error);
      Alert.alert('Permission Error', 'Unable to request camera permissions');
    }
  };

  const takePicture = async () => {
    if (!cameraRef.current || isCapturing || isProcessing) return;

    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      setIsCapturing(true);

      // Animate capture button
      captureScale.value = withSequence(
        withTiming(0.8, { duration: 100 }),
        withTiming(1, { duration: 100 })
      );

      // Flash effect
      flashAnimation.value = withSequence(
        withTiming(1, { duration: 100 }),
        withTiming(0, { duration: 200 })
      );
      
      const photo: CameraCapturedPicture = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        base64: false,
        skipProcessing: false,
      });

      setIsProcessing(true);

      // Simulate processing time
      setTimeout(() => {
        navigation.navigate('Preview', {
          imageUri: photo.uri,
          type: 'outfit',
        });
        setIsProcessing(false);
      }, 2000);

    } catch (error) {
      console.error('Error taking picture:', error);
      Alert.alert('Camera Error', 'Failed to take photo. Please try again.');
    } finally {
      setIsCapturing(false);
    }
  };

  const toggleCameraType = () => {
    setCameraType(current => 
      current === CameraType.back ? CameraType.front : CameraType.back
    );
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const toggleFlash = () => {
    setFlashMode(current => {
      switch (current) {
        case FlashMode.off:
          return FlashMode.auto;
        case FlashMode.auto:
          return FlashMode.on;
        case FlashMode.on:
        default:
          return FlashMode.off;
      }
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const getFlashIcon = () => {
    switch (flashMode) {
      case FlashMode.auto:
        return 'flash';
      case FlashMode.on:
        return 'flash';
      case FlashMode.off:
      default:
        return 'flash-off';
    }
  };

  // Animated styles
  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseAnimation.value }],
  }));

  const captureButtonStyle = useAnimatedStyle(() => ({
    transform: [{ scale: captureScale.value }],
  }));

  const flashOverlayStyle = useAnimatedStyle(() => ({
    opacity: flashAnimation.value,
  }));

  // Permission checks
  if (hasCameraPermission === null || hasMediaLibraryPermission === null) {
    return (
      <View style={styles.loadingContainer}>
        <LoadingFashion size="large" />
        <Text style={styles.loadingText}>Preparing camera...</Text>
      </View>
    );
  }

  if (hasCameraPermission === false) {
    return (
      <View style={styles.permissionContainer}>
        <Ionicons name="camera-outline" size={64} color={theme.colors.neutral[400]} />
        <Text style={styles.permissionTitle}>Camera Access Required</Text>
        <Text style={styles.permissionText}>
          We need camera access to help you try on outfits. Please enable camera permissions in your settings.
        </Text>
        <TouchableOpacity style={styles.permissionButton} onPress={requestPermissions}>
          <Text style={styles.permissionButtonText}>Enable Camera</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      {/* Camera View */}
      <Camera
        ref={cameraRef}
        style={styles.camera}
        type={cameraType}
        flashMode={flashMode}
      >
        {/* Flash Overlay */}
        <Animated.View style={[styles.flashOverlay, flashOverlayStyle]} />

        {/* Top Controls */}
        <SafeAreaView style={styles.topControls}>
          <View style={styles.topControlsContainer}>
            <TouchableOpacity
              style={styles.controlButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="close" size={24} color={theme.colors.neutral.white} />
            </TouchableOpacity>
            
            <View style={styles.centerControls}>
              <Text style={styles.instructionText}>
                {cameraType === CameraType.front ? 'Position yourself in the frame' : 'Capture your outfit'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.controlButton}
              onPress={() => setShowGuides(!showGuides)}
            >
              <Ionicons 
                name={showGuides ? "eye" : "eye-off"} 
                size={24} 
                color={theme.colors.neutral.white} 
              />
            </TouchableOpacity>
          </View>
        </SafeAreaView>

        {/* AR-like Overlay Guides */}
        {showGuides && (
          <Animated.View style={[styles.guideOverlay, overlayStyle]}>
            {/* Body outline guide */}
            <Animated.View style={[styles.bodyGuide, pulseStyle]}>
              <View style={styles.guideFrame}>
                <View style={[styles.guideCorner, styles.topLeft]} />
                <View style={[styles.guideCorner, styles.topRight]} />
                <View style={[styles.guideCorner, styles.bottomLeft]} />
                <View style={[styles.guideCorner, styles.bottomRight]} />
              </View>
              
              {/* Center alignment dot */}
              <View style={styles.centerDot}>
                <View style={styles.centerDotInner} />
              </View>
              
              {/* Helper text */}
              <View style={styles.helperTextContainer}>
                <Text style={styles.helperText}>
                  {cameraType === CameraType.front 
                    ? 'Align your body within the frame' 
                    : 'Focus on the outfit you want to try'
                  }
                </Text>
              </View>
            </Animated.View>
          </Animated.View>
        )}

        {/* Bottom Controls */}
        <View style={styles.bottomControls}>
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.8)']}
            style={styles.bottomGradient}
          >
            <SafeAreaView style={styles.bottomControlsContainer}>
              {/* Flash Control */}
              <TouchableOpacity
                style={styles.sideControl}
                onPress={toggleFlash}
              >
                <Ionicons
                  name={getFlashIcon()}
                  size={24}
                  color={flashMode === FlashMode.off ? theme.colors.neutral[400] : theme.colors.neutral.white}
                />
                <Text style={styles.sideControlText}>
                  {flashMode === FlashMode.auto ? 'Auto' : flashMode === FlashMode.on ? 'On' : 'Off'}
                </Text>
              </TouchableOpacity>

              {/* Capture Button */}
              <Animated.View style={[styles.captureButtonContainer, captureButtonStyle]}>
                <TouchableOpacity
                  style={styles.captureButton}
                  onPress={takePicture}
                  disabled={isCapturing || isProcessing}
                  activeOpacity={0.8}
                >
                  <View style={styles.captureButtonOuter}>
                    <View style={[
                      styles.captureButtonInner,
                      (isCapturing || isProcessing) && styles.captureButtonProcessing
                    ]}>
                      {isProcessing ? (
                        <LoadingFashion size="small" color={theme.colors.neutral.white} />
                      ) : (
                        <Ionicons name="camera" size={32} color={theme.colors.neutral.white} />
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              </Animated.View>

              {/* Camera Flip Control */}
              <TouchableOpacity
                style={styles.sideControl}
                onPress={toggleCameraType}
              >
                <Ionicons
                  name="camera-reverse-outline"
                  size={24}
                  color={theme.colors.neutral.white}
                />
                <Text style={styles.sideControlText}>Flip</Text>
              </TouchableOpacity>
            </SafeAreaView>
          </LinearGradient>
        </View>

        {/* Processing Overlay */}
        {isProcessing && (
          <View style={styles.processingOverlay}>
            <View style={styles.processingContainer}>
              <LoadingFashion size="large" />
              <Text style={styles.processingText}>Creating your try-on...</Text>
              <Text style={styles.processingSubtext}>This may take a moment</Text>
            </View>
          </View>
        )}
      </Camera>
    </View>
  );
}

const styles = StyleSheet.create({
  bodyGuide: {
    alignItems: 'center',
    height: screenHeight * 0.6,
    justifyContent: 'center',
    width: screenWidth * 0.7,
  },
  bottomControls: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  bottomControlsContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: theme.spacing.lg,
    paddingHorizontal: theme.spacing['2xl'],
  },
  bottomGradient: {
    paddingTop: theme.spacing['3xl'],
  },
  bottomLeft: {
    borderBottomLeftRadius: theme.radius.lg,
    borderRightWidth: 0,
    borderTopWidth: 0,
    bottom: 0,
    left: 0,
  },
  bottomRight: {
    borderBottomRightRadius: theme.radius.lg,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    bottom: 0,
    right: 0,
  },
  camera: {
    flex: 1,
  },
  captureButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureButtonContainer: {
    alignItems: 'center',
  },
  captureButtonInner: {
    alignItems: 'center',
    backgroundColor: theme.colors.neutral.white,
    borderRadius: 30,
    height: 60,
    justifyContent: 'center',
    width: 60,
  },
  captureButtonOuter: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderColor: theme.colors.neutral.white,
    borderRadius: 40,
    borderWidth: 3,
    height: 80,
    justifyContent: 'center',
    width: 80,
  },
  captureButtonProcessing: {
    backgroundColor: theme.colors.primary[500],
  },
  centerControls: {
    alignItems: 'center',
    flex: 1,
  },
  centerDot: {
    alignItems: 'center',
    backgroundColor: 'rgba(123, 104, 238, 0.8)',
    borderRadius: 6,
    height: 12,
    justifyContent: 'center',
    position: 'absolute',
    width: 12,
  },
  centerDotInner: {
    backgroundColor: theme.colors.neutral.white,
    borderRadius: 2,
    height: 4,
    width: 4,
  },
  container: {
    backgroundColor: theme.colors.neutral.black,
    flex: 1,
  },
  controlButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  flashOverlay: {
    backgroundColor: theme.colors.neutral.white,
    bottom: 0,
    left: 0,
    pointerEvents: 'none',
    position: 'absolute',
    right: 0,
    top: 0,
  },
  guideCorner: {
    borderColor: theme.colors.primary[500],
    borderWidth: 3,
    height: 30,
    position: 'absolute',
    width: 30,
  },
  guideFrame: {
    height: '70%',
    position: 'relative',
    width: '100%',
  },
  guideOverlay: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    pointerEvents: 'none',
    position: 'absolute',
    right: 0,
    top: 0,
  },
  helperText: {
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: theme.radius.md,
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.sm,
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
    textAlign: 'center',
  },
  helperTextContainer: {
    alignItems: 'center',
    bottom: -40,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  instructionText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.base,
    fontWeight: theme.typography.fontWeights.medium,
    textAlign: 'center',
  },
  loadingContainer: {
    alignItems: 'center',
    backgroundColor: theme.colors.neutral.black,
    flex: 1,
    gap: theme.spacing.lg,
    justifyContent: 'center',
  },
  loadingText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.medium,
  },
  permissionButton: {
    backgroundColor: theme.colors.primary[500],
    borderRadius: theme.radius.xl,
    marginTop: theme.spacing.base,
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.lg,
  },
  permissionButtonText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.semibold,
  },
  permissionContainer: {
    alignItems: 'center',
    backgroundColor: theme.colors.neutral.white,
    flex: 1,
    gap: theme.spacing.lg,
    justifyContent: 'center',
    paddingHorizontal: theme.spacing['2xl'],
  },
  permissionText: {
    color: theme.colors.neutral[600],
    fontSize: theme.typography.fontSizes.base,
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
    textAlign: 'center',
  },
  permissionTitle: {
    color: theme.colors.neutral[900],
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    textAlign: 'center',
  },
  processingContainer: {
    alignItems: 'center',
    gap: theme.spacing.lg,
    paddingHorizontal: theme.spacing['2xl'],
  },
  processingOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  processingSubtext: {
    color: theme.colors.neutral[300],
    fontSize: theme.typography.fontSizes.base,
    textAlign: 'center',
  },
  processingText: {
    color: theme.colors.neutral.white,
    fontSize: theme.typography.fontSizes.xl,
    fontWeight: theme.typography.fontWeights.bold,
    textAlign: 'center',
  },
  sideControl: {
    alignItems: 'center',
    gap: theme.spacing.xs,
    width: 60,
  },
  sideControlText: {
    color: theme.colors.neutral[300],
    fontSize: theme.typography.fontSizes.xs,
    fontWeight: theme.typography.fontWeights.medium,
  },
  topControls: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 10,
  },
  topControlsContainer: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.base,
  },
  topLeft: {
    borderBottomWidth: 0,
    borderRightWidth: 0,
    borderTopLeftRadius: theme.radius.lg,
    left: 0,
    top: 0,
  },
  topRight: {
    borderBottomWidth: 0,
    borderLeftWidth: 0,
    borderTopRightRadius: theme.radius.lg,
    right: 0,
    top: 0,
  },
});