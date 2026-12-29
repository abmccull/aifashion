import React, { useEffect } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSequence,
  Easing,
} from 'react-native-reanimated';
import { theme } from '../theme/theme';

const { width } = Dimensions.get('window');

interface LoadingFashionProps {
  size?: 'small' | 'medium' | 'large';
  color?: string;
  message?: string;
}

interface SpinnerDotProps {
  delay: number;
  radius: number;
  itemSize: number;
  color: string;
  rotation: Animated.SharedValue<number>;
  scale: Animated.SharedValue<number>;
  opacity: Animated.SharedValue<number>;
}

const SpinnerDot: React.FC<SpinnerDotProps> = ({
  delay,
  radius,
  itemSize,
  color,
  rotation,
  scale,
  opacity,
}) => {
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

  const numElements = 8;
  const radius = containerSize * 0.35;
  const itemSize = containerSize * 0.15;
  const elements = Array.from({ length: numElements }, (_, index) => {
    const delay = (index * 360) / numElements;
    return (
      <SpinnerDot
        key={delay}
        delay={delay}
        radius={radius}
        itemSize={itemSize}
        color={color}
        rotation={rotation}
        scale={scale}
        opacity={opacity}
      />
    );
  });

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
            opacity,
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
  centerDot: {
    borderRadius: 4,
    elevation: 2,
    height: 8,
    position: 'absolute',
    shadowColor: theme.colors.primary[500],
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    width: 8,
  },
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shimmerContainer: {
    backgroundColor: theme.colors.neutral[200],
    overflow: 'hidden',
  },
  shimmerGradient: {
    backgroundColor: theme.colors.neutral.white,
    height: '100%',
    opacity: 0.5,
    width: '100%',
  },
  skeletonCard: {
    backgroundColor: theme.colors.neutral.white,
    borderRadius: theme.radius.lg,
    marginBottom: theme.spacing.base,
    padding: theme.spacing.sm,
    ...theme.shadows.sm,
  },
  skeletonContent: {
    gap: theme.spacing.xs,
    paddingTop: theme.spacing.sm,
  },
  spinner: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  spinnerItem: {
    borderRadius: 9999,
    elevation: 3,
    position: 'absolute',
    shadowColor: theme.colors.primary[500],
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
});

export default LoadingFashion;