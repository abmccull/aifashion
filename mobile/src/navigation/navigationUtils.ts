import { NavigationProp, useNavigation } from '@react-navigation/native';
import { RootStackParamList, ScreenName } from '@/types';

export type NavigationProps = NavigationProp<RootStackParamList>;

/**
 * Type-safe navigation hook
 */
export function useTypedNavigation() {
  return useNavigation<NavigationProps>();
}

/**
 * Navigation helper functions
 */
export class NavigationService {
  static navigation: NavigationProps | null = null;

  static setNavigationRef(nav: NavigationProps) {
    this.navigation = nav;
  }

  static navigate<T extends ScreenName>(
    screen: T,
    params?: RootStackParamList[T]
  ) {
    if (this.navigation) {
      // @ts-ignore - TypeScript can't infer the relationship between screen and params
      this.navigation.navigate(screen, params);
    }
  }

  static goBack() {
    if (this.navigation?.canGoBack()) {
      this.navigation.goBack();
    }
  }

  static reset(screen: ScreenName) {
    if (this.navigation) {
      this.navigation.reset({
        index: 0,
        routes: [{ name: screen }],
      });
    }
  }
}

/**
 * Screen transition animations
 */
export const screenTransitions = {
  slideFromRight: {
    gestureDirection: 'horizontal' as const,
    transitionSpec: {
      open: { animation: 'timing', config: { duration: 300 } },
      close: { animation: 'timing', config: { duration: 300 } },
    },
    cardStyleInterpolator: ({ current, layouts }: any) => ({
      cardStyle: {
        transform: [
          {
            translateX: current.progress.interpolate({
              inputRange: [0, 1],
              outputRange: [layouts.screen.width, 0],
            }),
          },
        ],
      },
    }),
  },
  slideFromBottom: {
    gestureDirection: 'vertical' as const,
    transitionSpec: {
      open: { animation: 'spring', config: { stiffness: 1000, damping: 500, mass: 3 } },
      close: { animation: 'timing', config: { duration: 200 } },
    },
    cardStyleInterpolator: ({ current, layouts }: any) => ({
      cardStyle: {
        transform: [
          {
            translateY: current.progress.interpolate({
              inputRange: [0, 1],
              outputRange: [layouts.screen.height, 0],
            }),
          },
        ],
      },
    }),
  },
  fadeIn: {
    transitionSpec: {
      open: { animation: 'timing', config: { duration: 200 } },
      close: { animation: 'timing', config: { duration: 200 } },
    },
    cardStyleInterpolator: ({ current }: any) => ({
      cardStyle: {
        opacity: current.progress,
      },
    }),
  },
};