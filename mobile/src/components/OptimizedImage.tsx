import React, { useState, useEffect, useCallback, memo } from 'react';
import { View, StyleSheet, ActivityIndicator, Dimensions } from 'react-native';
import FastImage, { FastImageProps, ImageStyle, ResizeMode } from 'react-native-fast-image';
import { performanceManager } from '../services/performanceManager';

interface OptimizedImageProps extends Omit<FastImageProps, 'source'> {
  source: { uri: string } | number;
  placeholder?: React.ReactNode;
  errorComponent?: React.ReactNode;
  lazy?: boolean;
  quality?: 'low' | 'medium' | 'high' | 'auto';
  priority?: 'low' | 'normal' | 'high';
  cacheKey?: string;
  onLoadStart?: () => void;
  onLoadEnd?: () => void;
  onError?: (error: any) => void;
  maxWidth?: number;
  maxHeight?: number;
  aspectRatio?: number;
  blur?: number;
  grayscale?: boolean;
}

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/**
 * High-performance optimized image component
 * Features: lazy loading, caching, quality adaptation, error handling
 */
const OptimizedImage: React.FC<OptimizedImageProps> = ({
  source,
  style,
  placeholder,
  errorComponent,
  lazy = false,
  quality = 'auto',
  priority = 'normal',
  cacheKey,
  onLoadStart,
  onLoadEnd,
  onError,
  maxWidth,
  maxHeight,
  aspectRatio,
  blur,
  grayscale,
  ...props
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [isVisible, setIsVisible] = useState(!lazy);
  const [optimizedSource, setOptimizedSource] = useState<any>(source);

  useEffect(() => {
    if (typeof source === 'object' && source.uri) {
      optimizeImageSource(source.uri);
    }
  }, [source, quality]);

  const optimizeImageSource = useCallback(async (uri: string) => {
    try {
      const settings = performanceManager.getOptimalSettings();
      let optimizedUri = uri;
      
      // Check cache first
      const cacheKey = `${uri}_${quality}`;
      const cached = performanceManager.getCachedImage(cacheKey);
      if (cached) {
        setOptimizedSource({ uri: cached });
        return;
      }
      
      // Generate optimized URL based on network quality and settings
      const qualityParam = quality === 'auto' ? getAutoQuality(settings.imageQuality) : quality;
      
      // Add optimization parameters to URL if supported
      if (uri.includes('supabase') || uri.includes('cdn')) {
        const url = new URL(uri);
        url.searchParams.set('quality', qualityParam);
        url.searchParams.set('format', 'webp');
        
        if (maxWidth) url.searchParams.set('width', maxWidth.toString());
        if (maxHeight) url.searchParams.set('height', maxHeight.toString());
        
        optimizedUri = url.toString();
      }
      
      setOptimizedSource({ uri: optimizedUri });
      
      // Cache the optimized URL
      performanceManager.cacheImage(cacheKey, optimizedUri);
    } catch (error) {
      console.warn('Image optimization failed:', error);
      setOptimizedSource(source);
    }
  }, [source, quality, maxWidth, maxHeight]);

  const getAutoQuality = useCallback((baseQuality: number): string => {
    const metrics = performanceManager.getPerformanceMetrics();
    
    if (metrics.networkQuality === 'slow') return 'low';
    if (metrics.networkQuality === 'medium') return 'medium';
    return 'high';
  }, []);

  const handleLoadStart = useCallback(() => {
    setIsLoading(true);
    setHasError(false);
    onLoadStart?.();
  }, [onLoadStart]);

  const handleLoadEnd = useCallback(() => {
    setIsLoading(false);
    onLoadEnd?.();
  }, [onLoadEnd]);

  const handleError = useCallback((error: any) => {
    setIsLoading(false);
    setHasError(true);
    onError?.(error);
    
    // Try fallback to original source
    if (optimizedSource !== source) {
      setOptimizedSource(source);
      setHasError(false);
    }
  }, [onError, optimizedSource, source]);

  const handleLayout = useCallback(() => {
    if (lazy && !isVisible) {
      setIsVisible(true);
    }
  }, [lazy, isVisible]);

  const getImageStyle = useCallback((): ImageStyle => {
    let imageStyle: ImageStyle = StyleSheet.flatten(style) || {};
    
    // Apply max dimensions
    if (maxWidth && (!imageStyle.width || (imageStyle.width as number) > maxWidth)) {
      imageStyle.width = maxWidth;
    }
    if (maxHeight && (!imageStyle.height || (imageStyle.height as number) > maxHeight)) {
      imageStyle.height = maxHeight;
    }
    
    // Apply aspect ratio
    if (aspectRatio && imageStyle.width && !imageStyle.height) {
      imageStyle.height = (imageStyle.width as number) / aspectRatio;
    }
    
    // Apply effects
    if (blur) {
      imageStyle.opacity = 0.8;
    }
    
    if (grayscale) {
      // This would need a native module or filter library
      imageStyle.opacity = 0.7;
    }
    
    return imageStyle;
  }, [style, maxWidth, maxHeight, aspectRatio, blur, grayscale]);

  const getPriority = useCallback((): FastImageProps['priority'] => {
    switch (priority) {
      case 'low': return FastImage.priority.low;
      case 'high': return FastImage.priority.high;
      default: return FastImage.priority.normal;
    }
  }, [priority]);

  const getResizeMode = useCallback((): ResizeMode => {
    return props.resizeMode || FastImage.resizeMode.cover;
  }, [props.resizeMode]);

  if (lazy && !isVisible) {
    return (
      <View style={getImageStyle()} onLayout={handleLayout}>
        {placeholder || <View style={styles.placeholder} />}
      </View>
    );
  }

  if (hasError && errorComponent) {
    return <View style={getImageStyle()}>{errorComponent}</View>;
  }

  return (
    <View style={getImageStyle()}>
      <FastImage
        {...props}
        source={optimizedSource}
        style={[StyleSheet.absoluteFill, getImageStyle()]}
        onLoadStart={handleLoadStart}
        onLoadEnd={handleLoadEnd}
        onError={handleError}
        priority={getPriority()}
        resizeMode={getResizeMode()}
        fallback={true}
        cache={FastImage.cacheControl.immutable}
      />
      
      {isLoading && (
        <View style={styles.loadingContainer}>
          {placeholder || (
            <ActivityIndicator 
              size="small" 
              color="#007AFF" 
              style={styles.loader}
            />
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: '#f0f0f0',
    flex: 1,
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f9f9f9',
  },
  loader: {
    opacity: 0.8,
  },
});

export default memo(OptimizedImage);