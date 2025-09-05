/**
 * Comprehensive test suite for CameraScreen
 * Tests camera functionality, permissions, image capture, and error handling
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import { Alert } from 'react-native';
import CameraScreen from '../CameraScreen';
import * as Camera from 'expo-camera';
import * as MediaLibrary from 'expo-media-library';
import * as ImagePicker from 'expo-image-picker';

// Mock navigation
const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const mockNavigation = {
  navigate: mockNavigate,
  goBack: mockGoBack,
  setOptions: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
  removeListener: jest.fn(),
  canGoBack: jest.fn(() => true),
};

// Mock route
const mockRoute = {
  params: {
    mode: 'base-look',
    onImageCaptured: jest.fn()
  }
};

// Mock Camera module
jest.mock('expo-camera', () => ({
  Camera: {
    requestCameraPermissionsAsync: jest.fn(),
    getCameraPermissionsAsync: jest.fn(),
  },
  CameraType: {
    back: 'back',
    front: 'front',
  },
  FlashMode: {
    off: 'off',
    on: 'on',
    auto: 'auto',
  },
  AutoFocus: {
    on: 'on',
    off: 'off',
  }
}));

// Mock MediaLibrary
jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(),
  saveToLibraryAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
}));

// Mock ImagePicker
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  MediaTypeOptions: {
    Images: 'Images',
  },
}));

// Mock Haptics
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
  },
}));

// Mock Alert
jest.spyOn(Alert, 'alert');

// Mock camera ref
const mockCameraRef = {
  takePictureAsync: jest.fn(),
  recordAsync: jest.fn(),
  stopRecording: jest.fn(),
};

describe('CameraScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Default permission mocks
    (Camera.Camera.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({
      status: 'granted',
      granted: true,
    });
    
    (Camera.Camera.getCameraPermissionsAsync as jest.Mock).mockResolvedValue({
      status: 'granted',
      granted: true,
    });
    
    (MediaLibrary.requestPermissionsAsync as jest.Mock).mockResolvedValue({
      status: 'granted',
      granted: true,
    });
    
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock).mockResolvedValue({
      status: 'granted',
      granted: true,
    });
  });

  describe('Initialization', () => {
    test('renders camera screen correctly', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('camera-view')).toBeTruthy();
        expect(screen.getByTestId('camera-controls')).toBeTruthy();
        expect(screen.getByTestId('capture-button')).toBeTruthy();
      });
    });

    test('requests camera permissions on mount', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(Camera.Camera.requestCameraPermissionsAsync).toHaveBeenCalled();
      });
    });

    test('shows permission denied message when camera access denied', async () => {
      (Camera.Camera.requestCameraPermissionsAsync as jest.Mock).mockResolvedValue({
        status: 'denied',
        granted: false,
      });

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByText('Camera permission is required')).toBeTruthy();
        expect(screen.getByText('Enable Camera Access')).toBeTruthy();
      });
    });

    test('handles different camera modes', () => {
      const modes = ['base-look', 'garment', 'outfit'];
      
      modes.forEach(mode => {
        const routeWithMode = {
          ...mockRoute,
          params: { ...mockRoute.params, mode }
        };

        const { unmount } = render(
          <CameraScreen navigation={mockNavigation} route={routeWithMode} />
        );

        expect(screen.getByTestId('camera-view')).toBeTruthy();
        unmount();
      });
    });
  });

  describe('Camera Controls', () => {
    test('toggles camera type between front and back', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('camera-flip-button')).toBeTruthy();
      });

      const flipButton = screen.getByTestId('camera-flip-button');
      fireEvent.press(flipButton);

      // Should toggle camera type
      expect(screen.getByTestId('camera-view')).toBeTruthy();
    });

    test('toggles flash mode', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('flash-button')).toBeTruthy();
      });

      const flashButton = screen.getByTestId('flash-button');
      
      // Cycle through flash modes
      fireEvent.press(flashButton); // off -> auto
      fireEvent.press(flashButton); // auto -> on
      fireEvent.press(flashButton); // on -> off

      expect(screen.getByTestId('flash-button')).toBeTruthy();
    });

    test('enables/disables torch mode', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('torch-button')).toBeTruthy();
      });

      const torchButton = screen.getByTestId('torch-button');
      fireEvent.press(torchButton);

      expect(screen.getByTestId('torch-button')).toBeTruthy();
    });

    test('adjusts zoom level', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('zoom-slider')).toBeTruthy();
      });

      const zoomSlider = screen.getByTestId('zoom-slider');
      fireEvent(zoomSlider, 'valueChange', 2.0);

      expect(screen.getByTestId('zoom-indicator')).toBeTruthy();
    });
  });

  describe('Image Capture', () => {
    beforeEach(() => {
      mockCameraRef.takePictureAsync.mockResolvedValue({
        uri: 'file://captured-image.jpg',
        width: 1920,
        height: 1080,
      });
    });

    test('captures photo successfully', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('capture-button')).toBeTruthy();
      });

      const captureButton = screen.getByTestId('capture-button');
      fireEvent.press(captureButton);

      await waitFor(() => {
        expect(mockRoute.params.onImageCaptured).toHaveBeenCalledWith({
          uri: 'file://captured-image.jpg',
          width: 1920,
          height: 1080,
        });
      });
    });

    test('shows capture animation', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('capture-button')).toBeTruthy();
      });

      const captureButton = screen.getByTestId('capture-button');
      fireEvent.press(captureButton);

      // Should show capture animation
      expect(screen.getByTestId('capture-animation')).toBeTruthy();

      await waitFor(() => {
        expect(screen.queryByTestId('capture-animation')).toBeFalsy();
      });
    });

    test('disables capture button during photo taking', async () => {
      // Delay the takePictureAsync to simulate processing time
      mockCameraRef.takePictureAsync.mockImplementation(
        () => new Promise(resolve => 
          setTimeout(() => resolve({
            uri: 'file://captured-image.jpg',
            width: 1920,
            height: 1080,
          }), 1000)
        )
      );

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        expect(screen.getByTestId('capture-button')).toBeTruthy();
      });

      const captureButton = screen.getByTestId('capture-button');
      fireEvent.press(captureButton);

      // Button should be disabled during capture
      expect(captureButton.props.accessibilityState.disabled).toBe(true);
    });

    test('saves photo to media library when enabled', async () => {
      (MediaLibrary.saveToLibraryAsync as jest.Mock).mockResolvedValue({
        id: 'saved-photo-id',
        uri: 'file://saved-image.jpg',
      });

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      // Enable save to library
      const saveToggle = screen.getByTestId('save-to-library-toggle');
      fireEvent(saveToggle, 'valueChange', true);

      const captureButton = screen.getByTestId('capture-button');
      fireEvent.press(captureButton);

      await waitFor(() => {
        expect(MediaLibrary.saveToLibraryAsync).toHaveBeenCalledWith(
          'file://captured-image.jpg'
        );
      });
    });

    test('handles capture errors gracefully', async () => {
      mockCameraRef.takePictureAsync.mockRejectedValue(
        new Error('Camera capture failed')
      );

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const captureButton = screen.getByTestId('capture-button');
      fireEvent.press(captureButton);

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith(
          'Capture Error',
          'Failed to capture photo. Please try again.',
          expect.any(Array)
        );
      });
    });
  });

  describe('Gallery Integration', () => {
    test('opens image gallery', async () => {
      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
        canceled: false,
        assets: [{
          uri: 'file://selected-image.jpg',
          width: 1920,
          height: 1080,
        }]
      });

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const galleryButton = screen.getByTestId('gallery-button');
      fireEvent.press(galleryButton);

      await waitFor(() => {
        expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          allowsEditing: true,
          aspect: [4, 3],
          quality: 1,
        });
      });

      await waitFor(() => {
        expect(mockRoute.params.onImageCaptured).toHaveBeenCalledWith({
          uri: 'file://selected-image.jpg',
          width: 1920,
          height: 1080,
        });
      });
    });

    test('handles gallery selection cancellation', async () => {
      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
        canceled: true,
      });

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const galleryButton = screen.getByTestId('gallery-button');
      fireEvent.press(galleryButton);

      await waitFor(() => {
        expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalled();
      });

      // Should not call onImageCaptured when canceled
      expect(mockRoute.params.onImageCaptured).not.toHaveBeenCalled();
    });

    test('handles gallery errors', async () => {
      (ImagePicker.launchImageLibraryAsync as jest.Mock).mockRejectedValue(
        new Error('Gallery access failed')
      );

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const galleryButton = screen.getByTestId('gallery-button');
      fireEvent.press(galleryButton);

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith(
          'Gallery Error',
          'Failed to access photo gallery. Please try again.',
          expect.any(Array)
        );
      });
    });
  });

  describe('Camera Guidelines', () => {
    test('shows guidelines for base look mode', () => {
      const baseRoute = {
        ...mockRoute,
        params: { ...mockRoute.params, mode: 'base-look' }
      };

      render(
        <CameraScreen navigation={mockNavigation} route={baseRoute} />
      );

      expect(screen.getByText('Stand in good lighting')).toBeTruthy();
      expect(screen.getByText('Keep your full body in frame')).toBeTruthy();
      expect(screen.getByText('Face the camera directly')).toBeTruthy();
    });

    test('shows guidelines for garment mode', () => {
      const garmentRoute = {
        ...mockRoute,
        params: { ...mockRoute.params, mode: 'garment' }
      };

      render(
        <CameraScreen navigation={mockNavigation} route={garmentRoute} />
      );

      expect(screen.getByText('Lay garment flat')).toBeTruthy();
      expect(screen.getByText('Use good lighting')).toBeTruthy();
      expect(screen.getByText('Fill the frame')).toBeTruthy();
    });

    test('toggles guidelines visibility', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const guidelinesToggle = screen.getByTestId('guidelines-toggle');
      fireEvent.press(guidelinesToggle);

      await waitFor(() => {
        expect(screen.queryByText('Stand in good lighting')).toBeFalsy();
      });
    });
  });

  describe('Focus and Exposure', () => {
    test('focuses on tap', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const cameraView = screen.getByTestId('camera-view');
      fireEvent(cameraView, 'press', {
        nativeEvent: { locationX: 100, locationY: 150 }
      });

      await waitFor(() => {
        expect(screen.getByTestId('focus-indicator')).toBeTruthy();
      });
    });

    test('adjusts exposure with slider', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      // Open exposure controls
      const exposureButton = screen.getByTestId('exposure-button');
      fireEvent.press(exposureButton);

      const exposureSlider = screen.getByTestId('exposure-slider');
      fireEvent(exposureSlider, 'valueChange', 0.5);

      expect(screen.getByTestId('exposure-value')).toBeTruthy();
    });

    test('resets focus and exposure', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const resetButton = screen.getByTestId('reset-camera-button');
      fireEvent.press(resetButton);

      await waitFor(() => {
        expect(screen.queryByTestId('focus-indicator')).toBeFalsy();
      });
    });
  });

  describe('Accessibility', () => {
    test('provides proper accessibility labels', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      await waitFor(() => {
        const captureButton = screen.getByTestId('capture-button');
        expect(captureButton.props.accessibilityLabel).toBe('Capture photo');
        expect(captureButton.props.accessibilityRole).toBe('button');
        
        const flipButton = screen.getByTestId('camera-flip-button');
        expect(flipButton.props.accessibilityLabel).toBe('Switch between front and back camera');
      });
    });

    test('announces camera state changes', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const flipButton = screen.getByTestId('camera-flip-button');
      fireEvent.press(flipButton);

      await waitFor(() => {
        expect(screen.getByTestId('camera-announcement')).toBeTruthy();
      });
    });

    test('supports voice control', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const captureButton = screen.getByTestId('capture-button');
      expect(captureButton.props.accessibilityActions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ name: 'activate' })
        ])
      );
    });
  });

  describe('Performance', () => {
    test('handles rapid button presses', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const captureButton = screen.getByTestId('capture-button');
      
      // Rapid presses
      for (let i = 0; i < 5; i++) {
        fireEvent.press(captureButton);
      }

      // Should only capture once due to debouncing
      await waitFor(() => {
        expect(mockCameraRef.takePictureAsync).toHaveBeenCalledTimes(1);
      });
    });

    test('optimizes re-renders', () => {
      const { rerender } = render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      // Props that shouldn't cause re-render
      rerender(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      expect(screen.getByTestId('camera-view')).toBeTruthy();
    });

    test('manages memory efficiently', async () => {
      const { unmount } = render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      // Component should clean up properly
      expect(() => unmount()).not.toThrow();
    });
  });

  describe('Error Recovery', () => {
    test('recovers from camera initialization errors', async () => {
      // Mock initial camera error
      (Camera.Camera.requestCameraPermissionsAsync as jest.Mock)
        .mockRejectedValueOnce(new Error('Camera init failed'))
        .mockResolvedValue({ status: 'granted', granted: true });

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      // Should show retry button
      await waitFor(() => {
        expect(screen.getByText('Retry Camera Access')).toBeTruthy();
      });

      const retryButton = screen.getByText('Retry Camera Access');
      fireEvent.press(retryButton);

      await waitFor(() => {
        expect(screen.getByTestId('camera-view')).toBeTruthy();
      });
    });

    test('handles device orientation changes', async () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      // Simulate orientation change
      fireEvent(screen.getByTestId('camera-view'), 'layout', {
        nativeEvent: {
          layout: { width: 800, height: 600 } // Landscape
        }
      });

      await waitFor(() => {
        expect(screen.getByTestId('camera-controls')).toBeTruthy();
      });
    });

    test('handles low storage situations', async () => {
      mockCameraRef.takePictureAsync.mockRejectedValue(
        new Error('Insufficient storage')
      );

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const captureButton = screen.getByTestId('capture-button');
      fireEvent.press(captureButton);

      await waitFor(() => {
        expect(Alert.alert).toHaveBeenCalledWith(
          'Storage Error',
          expect.stringContaining('storage'),
          expect.any(Array)
        );
      });
    });
  });

  describe('Navigation Integration', () => {
    test('navigates back on cancel', () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      const cancelButton = screen.getByTestId('cancel-button');
      fireEvent.press(cancelButton);

      expect(mockNavigation.goBack).toHaveBeenCalled();
    });

    test('sets navigation options on mount', () => {
      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      expect(mockNavigation.setOptions).toHaveBeenCalledWith({
        headerShown: false,
        gestureEnabled: false,
      });
    });

    test('handles hardware back button', () => {
      const mockListener = jest.fn();
      mockNavigation.addListener.mockReturnValue(mockListener);

      render(
        <CameraScreen navigation={mockNavigation} route={mockRoute} />
      );

      expect(mockNavigation.addListener).toHaveBeenCalledWith(
        'beforeRemove',
        expect.any(Function)
      );
    });
  });
});