import React, { useEffect } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  withDelay,
  interpolate,
  Easing,
} from 'react-native-reanimated';
import { theme } from '../theme/theme';

const { width } = Dimensions.get('window');

interface LoadingFashionProps {
  size?: 'small' | 'medium' | 'large';
  color?: string;
  message?: string;
}

export const LoadingFashion: React.FC<LoadingFashionProps> = ({
  size = 'medium',
  color = theme.colors.primary[500],
}) => {
  const rotation = useSharedValue(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0.3);

  const sizeMap = {
    small: 40,
    medium: 60,
    large: 80,
  };

  const containerSize = sizeMap[size];

  useEffect(() => {
    // Main rotation animation
    rotation.value = withRepeat(
      withTiming(360, {
        duration: 2000,
        easing: Easing.linear,
      }),
      -1,
      false
    );

    // Pulsing scale animation
    scale.value = withRepeat(
      withSequence(
        withTiming(1.1, { duration: 800, easing: Easing.bezier(0.4, 0, 0.6, 1) }),
        withTiming(1, { duration: 800, easing: Easing.bezier(0.4, 0, 0.6, 1) })
      ),
      -1,
      false
    );

    // Opacity breathing effect
    opacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1000, easing: Easing.bezier(0.4, 0, 0.6, 1) }),
        withTiming(0.3, { duration: 1000, easing: Easing.bezier(0.4, 0, 0.6, 1) })
      ),
      -1,
      false
    );
  }, []);

  // Fashion-inspired spinning elements
  const createSpinnerElement = (delay: number, radius: number, itemSize: number) => {
    const animatedStyle = useAnimatedStyle(() => {
      const rotationDegree = rotation.value + delay;
      const x = Math.cos((rotationDegree * Math.PI) / 180) * radius;
      const y = Math.sin((rotationDegree * Math.PI) / 180) * radius;
      
      return {
        transform: [
          { translateX: x },
          { translateY: y },
          { scale: scale.value },
        ],
        opacity: opacity.value,
      };
    });

    return (
      <Animated.View
        key={delay}
        style={[
          styles.spinnerItem,
          {
            width: itemSize,
            height: itemSize,
            backgroundColor: color,
          },
          animatedStyle,
        ]}
      />
    );
  };

  const elements = [];
  const numElements = 8;
  const radius = containerSize * 0.35;
  const itemSize = containerSize * 0.15;

  for (let i = 0; i < numElements; i++) {
    const delay = (i * 360) / numElements;
    elements.push(createSpinnerElement(delay, radius, itemSize));
  }

  return (
    <View style={[styles.container, { width: containerSize, height: containerSize }]}>
      <View style={styles.spinner}>
        {elements}
      </View>
      
      {/* Center accent dot */}
      <Animated.View
        style={[
          styles.centerDot,
          {
            backgroundColor: color,
            opacity: opacity,
          },
          useAnimatedStyle(() => ({
            transform: [{ scale: scale.value * 0.8 }],
          })),
        ]}
      />
    </View>
  );
};

// Shimmer loading for content placeholders
export const ShimmerFashion: React.FC<{
  width: number;
  height: number;
  borderRadius?: number;
}> = ({ width, height, borderRadius = theme.radius.md }) => {
  const shimmerTranslation = useSharedValue(-width);

  useEffect(() => {
    shimmerTranslation.value = withRepeat(
      withTiming(width, {
        duration: 1500,
        easing: Easing.bezier(0.4, 0, 0.6, 1),
      }),
      -1,
      false
    );
  }, [width]);

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmerTranslation.value }],
  }));

  return (
    <View
      style={[
        styles.shimmerContainer,
        {
          width,
          height,
          borderRadius,
        },
      ]}
    >
      <Animated.View style={[styles.shimmerGradient, shimmerStyle]} />
    </View>
  );
};

// Skeleton loader for fashion cards
export const FashionCardSkeleton: React.FC<{
  aspectRatio?: number;
}> = ({ aspectRatio = 3 / 4 }) => {
  const cardWidth = (width - theme.spacing.base * 3) / 2;
  const cardHeight = cardWidth / aspectRatio;

  return (
    <View style={[styles.skeletonCard, { width: cardWidth, height: cardHeight }]}>
      <ShimmerFashion 
        width={cardWidth} 
        height={cardHeight * 0.75} 
        borderRadius={theme.radius.lg} 
      />
      <View style={styles.skeletonContent}>
        <ShimmerFashion width={cardWidth * 0.8} height={16} />
        <ShimmerFashion width={cardWidth * 0.6} height={12} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  spinner: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  spinnerItem: {
    position: 'absolute',
    borderRadius: 9999,
    shadowColor: theme.colors.primary[500],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  centerDot: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    shadowColor: theme.colors.primary[500],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 2,
  },
  shimmerContainer: {
    backgroundColor: theme.colors.neutral[200],
    overflow: 'hidden',
  },
  shimmerGradient: {
    width: '100%',
    height: '100%',
    backgroundColor: theme.colors.neutral.white,
    opacity: 0.5,
  },
  skeletonCard: {
    backgroundColor: theme.colors.neutral.white,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.sm,
    marginBottom: theme.spacing.base,
    ...theme.shadows.sm,
  },
  skeletonContent: {
    paddingTop: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
});

export default LoadingFashion;