import React, { useState } from 'react';
import {
  View,
  Image,
  PanGestureHandler,
  PanGestureHandlerGestureEvent,
  State,
} from 'react-native';
import Animated, {
  useAnimatedGestureHandler,
  useAnimatedStyle,
  useSharedValue,
  runOnJS,
  clamp,
  interpolate,
} from 'react-native-reanimated';
import { StyleSheet, Dimensions, ImageSourcePropType } from 'react-native';
import { theme } from '../theme/theme';

const { width: screenWidth } = Dimensions.get('window');

interface ImageComparisonSliderProps {
  beforeImage: ImageSourcePropType;
  afterImage: ImageSourcePropType;
  width?: number;
  height?: number;
  initialPosition?: number;
  onSliderMove?: (position: number) => void;
  borderRadius?: number;
  accessibilityLabel?: string;
}

export const ImageComparisonSlider: React.FC<ImageComparisonSliderProps> = ({
  beforeImage,
  afterImage,
  width = screenWidth - theme.spacing['2xl'],
  height = width * 1.2, // Fashion aspect ratio
  initialPosition = 0.5,
  onSliderMove,
  borderRadius = theme.radius.lg,
  accessibilityLabel = 'Before and after comparison slider',
}) => {
  const sliderPosition = useSharedValue(initialPosition);
  const [currentPosition, setCurrentPosition] = useState(initialPosition);

  const gestureHandler = useAnimatedGestureHandler<
    PanGestureHandlerGestureEvent,
    { startX: number }
  >({
    onStart: (_, context) => {
      context.startX = sliderPosition.value * width;
    },
    onActive: (event, context) => {
      const newX = context.startX + event.translationX;
      const normalizedPosition = clamp(newX / width, 0, 1);
      sliderPosition.value = normalizedPosition;
      
      if (onSliderMove) {
        runOnJS(onSliderMove)(normalizedPosition);
      }
      runOnJS(setCurrentPosition)(normalizedPosition);
    },
  });

  const sliderStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: sliderPosition.value * width }],
    };
  });

  const afterImageStyle = useAnimatedStyle(() => {
    return {
      width: interpolate(sliderPosition.value, [0, 1], [0, width]),
    };
  });

  const handleStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateX: sliderPosition.value * width - 20 }],
    };
  });

  return (
    <View 
      style={[styles.container, { width, height, borderRadius }]}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="slider"
      accessibilityValue={{ 
        min: 0, 
        max: 1, 
        now: currentPosition,
        text: `${Math.round(currentPosition * 100)}% comparison` 
      }}
    >
      {/* Before Image */}
      <Image
        source={beforeImage}
        style={[styles.image, { width, height, borderRadius }]}
        resizeMode="cover"
      />
      
      {/* After Image with Animated Clip */}
      <Animated.View style={[styles.afterContainer, afterImageStyle, { height }]}>
        <Image
          source={afterImage}
          style={[styles.image, { width, height, borderRadius }]}
          resizeMode="cover"
        />
      </Animated.View>
      
      {/* Slider Line */}
      <Animated.View style={[styles.sliderLine, sliderStyle, { height }]} />
      
      {/* Drag Handle */}
      <PanGestureHandler onGestureEvent={gestureHandler}>
        <Animated.View style={[styles.handle, handleStyle]}>
          <View style={styles.handleInner}>
            <View style={styles.handleIcon} />
            <View style={styles.handleIcon} />
          </View>
        </Animated.View>
      </PanGestureHandler>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    backgroundColor: theme.colors.neutral[100],
    overflow: 'hidden',
    ...theme.shadows.fashion.card,
  },
  image: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  afterContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
  sliderLine: {
    position: 'absolute',
    top: 0,
    width: 2,
    backgroundColor: theme.colors.primary[500],
    zIndex: 1,
    ...theme.shadows.md,
  },
  handle: {
    position: 'absolute',
    top: '50%',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.neutral.white,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 2,
    marginTop: -20,
    ...theme.shadows.lg,
    borderWidth: 2,
    borderColor: theme.colors.primary[500],
  },
  handleInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  handleIcon: {
    width: 6,
    height: 12,
    backgroundColor: theme.colors.primary[500],
    borderRadius: 1,
  },
});

export default ImageComparisonSlider;