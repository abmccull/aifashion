import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  View,
  StyleSheet,
  ViewStyle,
  ImageStyle,
  Animated,
  Dimensions,
  Platform,
  Image as RNImage,
  ActivityIndicator,
  Text,
  Pressable
} from 'react-native';
import FastImage, { FastImageProps, ResizeMode } from 'react-native-fast-image';
import { MMKV } from 'react-native-mmkv';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { useTheme } from '../theme/ThemeProvider';
import { useAppStore } from '../store';

// Image cache storage
const imageCache = new MMKV({
  id: 'image-cache',
  encryptionKey: 'image-cache-key'
});

// Cache metadata storage
const cacheMetadata = new MMKV({
  id: 'cache-metadata',
  encryptionKey: 'metadata-key'
});

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export interface OptimizedImageProps extends Omit<FastImageProps, 'source'> {
  source: string | { uri: string } | number;
  width?: number;
  height?: number;
  aspectRatio?: number;
  placeholder?: string;
  blurhash?: string;
  quality?: 'low' | 'medium' | 'high' | 'original';
  progressive?: boolean;
  lazy?: boolean;
  cache?: boolean;
  optimizeForDevice?: boolean;
  fallbackColor?: string;
  borderRadius?: number;
  onLoad?: () => void;
  onError?: (error: any) => void;
  onProgress?: (loaded: number, total: number) => void;
  containerStyle?: ViewStyle;
  imageStyle?: ImageStyle;
  loadingComponent?: React.ComponentType;
  errorComponent?: React.ComponentType<{ onRetry: () => void }>;
  showLoadingProgress?: boolean;
  retryCount?: number;
  testID?: string;
}

interface CacheEntry {
  uri: string;
  originalUri: string;
  timestamp: number;
  size: number;
  quality: string;
  dimensions: { width: number; height: number };
  expiresAt: number;
}

export const OptimizedImageV2: React.FC<OptimizedImageProps> = ({
  source,
  width,
  height,
  aspectRatio,
  placeholder,
  blurhash,
  quality = 'high',
  progressive = true,
  lazy = false,
  cache = true,
  optimizeForDevice = true,
  fallbackColor = '#f0f0f0',
  borderRadius = 0,
  resizeMode = 'cover',
  onLoad,
  onError,
  onProgress,
  containerStyle,
  imageStyle,
  loadingComponent: LoadingComponent,
  errorComponent: ErrorComponent,
  showLoadingProgress = false,
  retryCount = 3,
  testID,
  ...fastImageProps
}) => {
  const { theme } = useTheme();
  const { addToImageCache } = useAppStore();
  
  // State management
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [retries, setRetries] = useState(0);
  const [isVisible, setIsVisible] = useState(!lazy);
  
  // Refs for animations and cleanup
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const mounted = useRef(true);
  const imageRef = useRef<FastImage>(null);

  // Get source URI
  const sourceUri = useMemo(() => {
    if (typeof source === 'string') return source;
    if (typeof source === 'object' && 'uri' in source) return source.uri;
    return null;
  }, [source]);

  // Calculate optimized dimensions
  const optimizedDimensions = useMemo(() => {
    const maxWidth = optimizeForDevice ? screenWidth : width || 400;
    const maxHeight = optimizeForDevice ? screenHeight : height || 400;
    
    let finalWidth = width;
    let finalHeight = height;

    if (aspectRatio && width && !height) {
      finalHeight = width / aspectRatio;
    } else if (aspectRatio && height && !width) {
      finalWidth = height * aspectRatio;
    } else if (aspectRatio && !width && !height) {
      finalWidth = maxWidth;
      finalHeight = maxWidth / aspectRatio;
    }

    // Ensure dimensions don't exceed screen size if optimizeForDevice is true
    if (optimizeForDevice && finalWidth && finalHeight) {
      const scale = Math.min(maxWidth / finalWidth, maxHeight / finalHeight, 1);
      if (scale < 1) {
        finalWidth *= scale;
        finalHeight *= scale;
      }
    }

    return {
      width: finalWidth || maxWidth,
      height: finalHeight || maxHeight
    };
  }, [width, height, aspectRatio, optimizeForDevice]);

  // Generate cache key
  const cacheKey = useMemo(() => {
    if (!sourceUri || !cache) return null;
    const params = {
      uri: sourceUri,
      width: optimizedDimensions.width,
      height: optimizedDimensions.height,
      quality,
      resizeMode
    };
    return `img_${btoa(JSON.stringify(params)).replace(/[^a-zA-Z0-9]/g, '')}`;
  }, [sourceUri, optimizedDimensions, quality, resizeMode, cache]);

  // Check cache for existing image
  const getCachedImage = useCallback(async (key: string): Promise<string | null> => {
    try {
      const cacheEntryStr = cacheMetadata.getString(key);
      if (!cacheEntryStr) return null;

      const cacheEntry: CacheEntry = JSON.parse(cacheEntryStr);
      
      // Check if cache entry is expired
      if (Date.now() > cacheEntry.expiresAt) {
        cacheMetadata.delete(key);
        if ((await FileSystem.getInfoAsync(cacheEntry.uri)).exists) {
          await FileSystem.deleteAsync(cacheEntry.uri);
        }
        return null;
      }

      // Check if cached file exists
      const fileInfo = await FileSystem.getInfoAsync(cacheEntry.uri);
      if (!fileInfo.exists) {
        cacheMetadata.delete(key);
        return null;
      }

      return cacheEntry.uri;
    } catch (error) {
      console.warn('Error reading from cache:', error);
      return null;
    }
  }, []);

  // Cache processed image
  const cacheImage = useCallback(async (
    originalUri: string,
    processedUri: string,
    key: string,
    dimensions: { width: number; height: number }
  ): Promise<void> => {
    try {
      const fileInfo = await FileSystem.getInfoAsync(processedUri);
      if (!fileInfo.exists) return;

      const cacheEntry: CacheEntry = {
        uri: processedUri,
        originalUri,
        timestamp: Date.now(),
        size: fileInfo.size || 0,
        quality,
        dimensions,
        expiresAt: Date.now() + (7 * 24 * 60 * 60 * 1000) // 7 days
      };

      cacheMetadata.set(key, JSON.stringify(cacheEntry));
      
      // Update global cache state
      addToImageCache(key, processedUri);
      
      console.log(`Image cached: ${key} (${(fileInfo.size || 0) / 1024}KB)`);
    } catch (error) {
      console.warn('Error caching image:', error);
    }
  }, [quality, addToImageCache]);

  // Process and optimize image
  const processImage = useCallback(async (uri: string): Promise<string> => {
    try {
      // Get quality settings
      let compress: number;
      let format: ImageManipulator.SaveFormat = ImageManipulator.SaveFormat.JPEG;

      switch (quality) {
        case 'low':
          compress = 0.3;
          break;
        case 'medium':
          compress = 0.7;
          break;
        case 'high':
          compress = 0.9;
          break;
        case 'original':
          return uri; // Return original without processing
        default:
          compress = 0.8;
      }

      // Check if image needs resizing
      const shouldResize = optimizedDimensions.width < screenWidth || 
                          optimizedDimensions.height < screenHeight;

      let manipulateActions: ImageManipulator.Action[] = [];

      if (shouldResize) {
        manipulateActions.push({
          resize: {
            width: Math.round(optimizedDimensions.width),
            height: Math.round(optimizedDimensions.height)
          }
        });
      }

      // Determine best format
      if (uri.toLowerCase().includes('.png') || quality === 'original') {
        format = ImageManipulator.SaveFormat.PNG;
        // PNG doesn't support compression
        if (quality !== 'original') compress = 1.0;
      }

      // Process image
      const result = await ImageManipulator.manipulateAsync(
        uri,
        manipulateActions,
        {
          compress,
          format,
          base64: false
        }
      );

      return result.uri;
    } catch (error) {
      console.warn('Error processing image:', error);
      return uri; // Return original on error
    }
  }, [quality, optimizedDimensions, screenWidth, screenHeight]);

  // Load and process image
  const loadImage = useCallback(async () => {
    if (!sourceUri || !mounted.current) return;

    setIsLoading(true);
    setHasError(false);
    setLoadProgress(0);

    try {
      // Check cache first
      let finalUri = sourceUri;
      
      if (cacheKey && cache) {
        const cachedUri = await getCachedImage(cacheKey);
        if (cachedUri) {
          console.log('Using cached image:', cacheKey);
          setImageUri(cachedUri);
          setIsLoading(false);
          
          // Animate fade in
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true
          }).start();
          
          onLoad?.();
          return;
        }
      }

      // Process image if not in cache
      if (quality !== 'original' && sourceUri.startsWith('http')) {
        // Download and process remote image
        setLoadProgress(0.1);
        
        const downloadPath = `${FileSystem.cacheDirectory}temp_${Date.now()}.jpg`;
        const downloadResult = await FileSystem.downloadAsync(sourceUri, downloadPath);
        
        setLoadProgress(0.5);
        
        if (downloadResult.status === 200) {
          const processedUri = await processImage(downloadResult.uri);
          finalUri = processedUri;
          
          // Cache processed image
          if (cacheKey && cache) {
            await cacheImage(sourceUri, processedUri, cacheKey, optimizedDimensions);
          }
        }
      } else if (quality !== 'original' && !sourceUri.startsWith('http')) {
        // Process local image
        finalUri = await processImage(sourceUri);
      }

      if (mounted.current) {
        setImageUri(finalUri);
        setLoadProgress(1);
        setIsLoading(false);
        
        // Animate fade in
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true
        }).start();
        
        onLoad?.();
      }
    } catch (error) {
      console.error('Error loading image:', error);
      if (mounted.current) {
        setHasError(true);
        setIsLoading(false);
        onError?.(error);
      }
    }
  }, [
    sourceUri,
    cacheKey,
    cache,
    quality,
    getCachedImage,
    processImage,
    cacheImage,
    optimizedDimensions,
    fadeAnim,
    onLoad,
    onError
  ]);

  // Retry loading
  const retryLoad = useCallback(() => {
    if (retries < retryCount) {
      setRetries(prev => prev + 1);
      setHasError(false);
      loadImage();
    }
  }, [retries, retryCount, loadImage]);

  // Progress animation
  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: loadProgress,
      duration: 200,
      useNativeDriver: false
    }).start();
  }, [loadProgress, progressAnim]);

  // Load image when component mounts or becomes visible
  useEffect(() => {
    if (isVisible && sourceUri) {
      loadImage();
    }
  }, [isVisible, sourceUri, loadImage]);

  // Intersection observer for lazy loading
  useEffect(() => {
    if (lazy) {
      // Simple visibility detection - in a real app, you'd use Intersection Observer
      const timer = setTimeout(() => setIsVisible(true), 100);
      return () => clearTimeout(timer);
    }
  }, [lazy]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      mounted.current = false;
    };
  }, []);

  // Calculate container dimensions
  const containerDimensions = useMemo(() => ({
    width: optimizedDimensions.width,
    height: optimizedDimensions.height,
    borderRadius
  }), [optimizedDimensions, borderRadius]);

  // Render loading state
  const renderLoading = () => {
    if (LoadingComponent) {
      return <LoadingComponent />;
    }

    return (
      <View style={[styles.loadingContainer, { backgroundColor: fallbackColor }]}>
        <ActivityIndicator size="small" color={theme.colors.primary} />
        {showLoadingProgress && (
          <View style={styles.progressContainer}>
            <View style={[styles.progressBar, { backgroundColor: theme.colors.border }]}>
              <Animated.View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: theme.colors.primary,
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%']
                    })
                  }
                ]}
              />
            </View>
            <Text style={[styles.progressText, { color: theme.colors.textSecondary }]}>
              {Math.round(loadProgress * 100)}%
            </Text>
          </View>
        )}
      </View>
    );
  };

  // Render error state
  const renderError = () => {
    if (ErrorComponent) {
      return <ErrorComponent onRetry={retryLoad} />;
    }

    return (
      <View style={[styles.errorContainer, { backgroundColor: fallbackColor }]}>
        <Text style={[styles.errorText, { color: theme.colors.textSecondary }]}>
          Failed to load image
        </Text>
        {retries < retryCount && (
          <Pressable style={styles.retryButton} onPress={retryLoad}>
            <Text style={[styles.retryText, { color: theme.colors.primary }]}>
              Retry
            </Text>
          </Pressable>
        )}
      </View>
    );
  };

  // Render placeholder/blurhash
  const renderPlaceholder = () => {
    if (placeholder) {
      return (
        <RNImage
          source={{ uri: placeholder }}
          style={[styles.placeholder, containerDimensions]}
          resizeMode={resizeMode}
        />
      );
    }

    return (
      <View style={[styles.placeholderContainer, containerDimensions, { backgroundColor: fallbackColor }]} />
    );
  };

  if (!isVisible) {
    return (
      <View style={[containerDimensions, containerStyle]}>
        {renderPlaceholder()}
      </View>
    );
  }

  return (
    <View style={[containerDimensions, containerStyle]} testID={testID}>
      {/* Placeholder/Loading */}
      {(isLoading || !imageUri) && renderLoading()}
      
      {/* Error State */}
      {hasError && renderError()}
      
      {/* Main Image */}
      {imageUri && !hasError && (
        <Animated.View style={[styles.imageContainer, { opacity: fadeAnim }]}>
          <FastImage
            ref={imageRef}
            source={{ uri: imageUri, priority: FastImage.priority.high }}
            style={[containerDimensions, imageStyle]}
            resizeMode={resizeMode}
            onError={(error) => {
              console.error('FastImage error:', error);
              setHasError(true);
              setIsLoading(false);
              onError?.(error);
            }}
            onProgress={progressive ? (progress) => {
              const progressRatio = progress.loaded / progress.total;
              setLoadProgress(progressRatio);
              onProgress?.(progress.loaded, progress.total);
            } : undefined}
            {...fastImageProps}
          />
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1
  },
  progressContainer: {
    position: 'absolute',
    bottom: 16,
    left: 16,
    right: 16,
    alignItems: 'center'
  },
  progressBar: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    overflow: 'hidden'
  },
  progressFill: {
    height: '100%',
    borderRadius: 2
  },
  progressText: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center'
  },
  errorContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1
  },
  errorText: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 8
  },
  retryButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  retryText: {
    fontSize: 14,
    fontWeight: '500'
  },
  placeholder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0
  },
  placeholderContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0
  },
  imageContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0
  }
});

export default OptimizedImageV2;