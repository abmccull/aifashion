import { Dimensions } from 'react-native';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Fashion-focused color palette with conversion optimization
export const COLORS = {
  // Primary fashion purple - premium and trendy
  primary: {
    50: '#F3F1FF',
    100: '#E9E5FF',
    200: '#D6CEFF',
    300: '#B8A9FF',
    400: '#9B7AFF',
    500: '#7B68EE', // Main brand color - sophisticated purple
    600: '#6B4FE0',
    700: '#5B3DC4',
    800: '#4B2FA1',
    900: '#3A2380',
  },
  
  // Secondary colors - fashion-forward palette
  secondary: {
    50: '#FDF2F8',
    100: '#FCE7F3',
    200: '#FBCFE8',
    300: '#F9A8D4',
    400: '#F472B6',
    500: '#EC4899', // Fashion pink
    600: '#DB2777',
    700: '#BE185D',
    800: '#9D174D',
    900: '#831843',
  },
  
  // Premium neutrals - sophisticated and modern
  neutral: {
    50: '#FAFAFA',
    100: '#F5F5F5',
    200: '#EEEEEE',
    300: '#E0E0E0',
    400: '#BDBDBD',
    500: '#9E9E9E',
    600: '#757575',
    700: '#616161',
    800: '#424242',
    900: '#212121',
    black: '#000000',
    white: '#FFFFFF',
  },
  
  // Fashion accent colors
  accent: {
    gold: '#FFD700',
    rose: '#FF6B9D',
    mint: '#00E5A0',
    coral: '#FF7F7F',
    lavender: '#E6E6FA',
  },
  
  // System colors with fashion twist
  success: '#00E5A0',
  warning: '#FFB800',
  error: '#FF4757',
  info: '#7B68EE',
  
  // Try-on specific colors
  tryOn: {
    overlay: 'rgba(123, 104, 238, 0.1)',
    highlight: '#7B68EE',
    shadow: 'rgba(0, 0, 0, 0.25)',
    background: '#FAFAFA',
  },

  fashion: {
    tops: '#7B68EE',
    bottoms: '#5B3DC4',
    dresses: '#EC4899',
    outerwear: '#4B2FA1',
    accessories: '#FFB800',
    shoes: '#00E5A0',
  },
};

// Typography - SF Pro inspired with fashion focus
export const TYPOGRAPHY = {
  fontFamily: {
    regular: 'SF Pro Display',
    medium: 'SF Pro Display Medium',
    semibold: 'SF Pro Display Semibold',
    bold: 'SF Pro Display Bold',
    // Fallback for Expo
    fallback: 'System',
  },
  
  fontSizes: {
    xs: 11,
    sm: 13,
    base: 15,
    md: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 28,
    '4xl': 32,
    '5xl': 36,
    '6xl': 42,
    '7xl': 48,
  },
  
  fontWeights: {
    light: '300' as const,
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    heavy: '800' as const,
  },
  
  lineHeights: {
    tight: 1.2,
    snug: 1.3,
    normal: 1.4,
    relaxed: 1.5,
    loose: 1.6,
  },
  
  letterSpacing: {
    tight: -0.5,
    normal: 0,
    wide: 0.5,
    wider: 1,
  },
};

// Sophisticated spacing system optimized for fashion UI
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 64,
  '6xl': 80,
  '7xl': 96,
  '8xl': 128,
};

// Premium border radius for modern look
export const RADIUS = {
  none: 0,
  xs: 4,
  sm: 6,
  md: 8,
  base: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  full: 9999,
};

// Elevation system for depth and premium feel
export const SHADOWS = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  
  sm: {
    shadowColor: COLORS.neutral.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  
  md: {
    shadowColor: COLORS.neutral.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  
  lg: {
    shadowColor: COLORS.neutral.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 4,
  },
  
  xl: {
    shadowColor: COLORS.neutral.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  
  '2xl': {
    shadowColor: COLORS.neutral.black,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.24,
    shadowRadius: 24,
    elevation: 12,
  },
  
  // Special shadows for fashion elements
  fashion: {
    primary: {
      shadowColor: COLORS.primary[500],
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 6,
    },
    
    card: {
      shadowColor: COLORS.neutral.black,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 12,
      elevation: 3,
    },
    
    floating: {
      shadowColor: COLORS.neutral.black,
      shadowOffset: { width: 0, height: 16 },
      shadowOpacity: 0.12,
      shadowRadius: 32,
      elevation: 16,
    },
  },
};

// Animation constants for smooth, premium feel
export const ANIMATIONS = {
  timing: {
    fast: 200,
    normal: 300,
    slow: 500,
    slower: 700,
  },
  
  easing: {
    ease: [0.25, 0.1, 0.25, 1],
    easeIn: [0.42, 0, 1, 1],
    easeOut: [0, 0, 0.58, 1],
    easeInOut: [0.42, 0, 0.58, 1],
    bounce: [0.68, -0.55, 0.265, 1.55],
  },
  
  spring: {
    gentle: {
      damping: 20,
      stiffness: 120,
    },
    bouncy: {
      damping: 15,
      stiffness: 150,
    },
    snappy: {
      damping: 25,
      stiffness: 200,
    },
  },
};

// Screen dimensions and safe areas
export const LAYOUT = {
  screen: {
    width: screenWidth,
    height: screenHeight,
  },
  
  container: {
    paddingHorizontal: SPACING.base,
    paddingVertical: SPACING.lg,
  },
  
  section: {
    marginBottom: SPACING['2xl'],
  },
  
  // Touch targets - accessibility optimized
  touchTarget: {
    minHeight: 48,
    minWidth: 48,
  },
  
  button: {
    height: 52,
    paddingHorizontal: SPACING['2xl'],
    borderRadius: RADIUS.base,
  },
  
  input: {
    height: 48,
    paddingHorizontal: SPACING.base,
    borderRadius: RADIUS.md,
  },
  
  card: {
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
  },
  
  // Fashion-specific layouts
  fashion: {
    productCard: {
      aspectRatio: 3 / 4, // Fashion standard
      borderRadius: RADIUS.lg,
    },
    
    avatarSize: {
      xs: 32,
      sm: 48,
      md: 64,
      lg: 96,
      xl: 128,
    },
    
    tryOnOverlay: {
      borderRadius: RADIUS['2xl'],
      padding: SPACING.lg,
    },
  },
};

// Component variants for consistent styling
export const VARIANTS = {
  button: {
    primary: {
      backgroundColor: COLORS.primary[500],
      color: COLORS.neutral.white,
      ...SHADOWS.fashion.primary,
    },
    secondary: {
      backgroundColor: COLORS.neutral.white,
      color: COLORS.primary[500],
      borderWidth: 1,
      borderColor: COLORS.primary[500],
      ...SHADOWS.md,
    },
    ghost: {
      backgroundColor: 'transparent',
      color: COLORS.primary[500],
    },
    danger: {
      backgroundColor: COLORS.error,
      color: COLORS.neutral.white,
    },
  },
  
  text: {
    h1: {
      fontSize: TYPOGRAPHY.fontSizes['6xl'],
      fontWeight: TYPOGRAPHY.fontWeights.bold,
      lineHeight: TYPOGRAPHY.lineHeights.tight,
      color: COLORS.neutral[900],
    },
    h2: {
      fontSize: TYPOGRAPHY.fontSizes['4xl'],
      fontWeight: TYPOGRAPHY.fontWeights.bold,
      lineHeight: TYPOGRAPHY.lineHeights.tight,
      color: COLORS.neutral[900],
    },
    h3: {
      fontSize: TYPOGRAPHY.fontSizes['2xl'],
      fontWeight: TYPOGRAPHY.fontWeights.semibold,
      lineHeight: TYPOGRAPHY.lineHeights.snug,
      color: COLORS.neutral[900],
    },
    body: {
      fontSize: TYPOGRAPHY.fontSizes.base,
      fontWeight: TYPOGRAPHY.fontWeights.regular,
      lineHeight: TYPOGRAPHY.lineHeights.normal,
      color: COLORS.neutral[700],
    },
    caption: {
      fontSize: TYPOGRAPHY.fontSizes.sm,
      fontWeight: TYPOGRAPHY.fontWeights.regular,
      lineHeight: TYPOGRAPHY.lineHeights.normal,
      color: COLORS.neutral[500],
    },
  },
  
  card: {
    default: {
      backgroundColor: COLORS.neutral.white,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
      ...SHADOWS.fashion.card,
    },
    elevated: {
      backgroundColor: COLORS.neutral.white,
      borderRadius: RADIUS.xl,
      padding: SPACING.xl,
      ...SHADOWS.xl,
    },
    flat: {
      backgroundColor: COLORS.neutral[50],
      borderRadius: RADIUS.md,
      padding: SPACING.base,
    },
  },
};

// Theme object
export const theme = {
  colors: COLORS,
  typography: TYPOGRAPHY,
  spacing: SPACING,
  radius: RADIUS,
  shadows: SHADOWS,
  animations: ANIMATIONS,
  layout: LAYOUT,
  variants: VARIANTS,
} as const;

export type Theme = typeof theme;
export default theme;