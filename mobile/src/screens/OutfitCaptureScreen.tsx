import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
  Dimensions,
  Animated as RNAnimated,
  Platform,
  StatusBar,
} from 'react-native';
import { Camera, CameraType, FlashMode, CameraCapturedPicture } from 'expo-camera';
import { StackScreenProps } from '@react-navigation/stack';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withRepeat,
  withSequence,
  interpolate,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as MediaLibrary from 'expo-media-library';

import { RootStackParamList } from '../types';
import { theme } from '../theme/theme';
import { LoadingFashion } from '../components/LoadingFashion';

type Props = StackScreenProps<RootStackParamList, 'Camera'>;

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
  const guideAnimation = useSharedValue(1);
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
          photoUri: photo.uri,
          fromCapture: true 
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
        autoFocus="on"
        whiteBalance="auto"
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
  container: {
    flex: 1,
    backgroundColor: theme.colors.neutral.black,
  },
  camera: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.neutral.black,
    gap: theme.spacing.lg,
  },
  loadingText: {
    fontSize: theme.typography.fontSizes.lg,
    color: theme.colors.neutral.white,
    fontWeight: theme.typography.fontWeights.medium,
  },
  permissionContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.neutral.white,
    paddingHorizontal: theme.spacing['2xl'],
    gap: theme.spacing.lg,
  },
  permissionTitle: {
    fontSize: theme.typography.fontSizes['2xl'],
    fontWeight: theme.typography.fontWeights.bold,
    color: theme.colors.neutral[900],
    textAlign: 'center',
  },
  permissionText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[600],
    textAlign: 'center',
    lineHeight: theme.typography.lineHeights.relaxed * theme.typography.fontSizes.base,
  },
  permissionButton: {
    backgroundColor: theme.colors.primary[500],
    paddingHorizontal: theme.spacing['2xl'],
    paddingVertical: theme.spacing.lg,
    borderRadius: theme.radius.xl,
    marginTop: theme.spacing.base,
  },
  permissionButtonText: {
    fontSize: theme.typography.fontSizes.lg,
    fontWeight: theme.typography.fontWeights.semibold,
    color: theme.colors.neutral.white,
  },
  flashOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.colors.neutral.white,
    pointerEvents: 'none',
  },
  topControls: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  topControlsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.base,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  centerControls: {
    flex: 1,
    alignItems: 'center',
  },
  instructionText: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral.white,
    fontWeight: theme.typography.fontWeights.medium,
    textAlign: 'center',
  },
  controlButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  guideOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    pointerEvents: 'none',
  },
  bodyGuide: {
    width: screenWidth * 0.7,
    height: screenHeight * 0.6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  guideFrame: {
    width: '100%',
    height: '70%',
    position: 'relative',
  },
  guideCorner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: theme.colors.primary[500],
    borderWidth: 3,
  },
  topLeft: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: theme.radius.lg,
  },
  topRight: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: theme.radius.lg,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: theme.radius.lg,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: theme.radius.lg,
  },
  centerDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(123, 104, 238, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerDotInner: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.neutral.white,
  },
  helperTextContainer: {
    position: 'absolute',
    bottom: -40,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  helperText: {
    fontSize: theme.typography.fontSizes.sm,
    color: theme.colors.neutral.white,
    textAlign: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: theme.spacing.base,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radius.md,
  },
  bottomControls: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  bottomGradient: {
    paddingTop: theme.spacing['3xl'],
  },
  bottomControlsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing['2xl'],
    paddingBottom: theme.spacing.lg,
  },
  sideControl: {
    alignItems: 'center',
    gap: theme.spacing.xs,
    width: 60,
  },
  sideControlText: {
    fontSize: theme.typography.fontSizes.xs,
    color: theme.colors.neutral[300],
    fontWeight: theme.typography.fontWeights.medium,
  },
  captureButtonContainer: {
    alignItems: 'center',
  },
  captureButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  captureButtonOuter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: theme.colors.neutral.white,
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: theme.colors.neutral.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonProcessing: {
    backgroundColor: theme.colors.primary[500],
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingContainer: {
    alignItems: 'center',
    gap: theme.spacing.lg,
    paddingHorizontal: theme.spacing['2xl'],
  },
  processingText: {
    fontSize: theme.typography.fontSizes.xl,
    color: theme.colors.neutral.white,
    fontWeight: theme.typography.fontWeights.bold,
    textAlign: 'center',
  },
  processingSubtext: {
    fontSize: theme.typography.fontSizes.base,
    color: theme.colors.neutral[300],
    textAlign: 'center',
  },
});