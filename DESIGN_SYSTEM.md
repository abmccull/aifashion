# Nano-Banana App Design System

## 🎨 Overview

The Nano-Banana App Design System is a comprehensive collection of reusable components, design tokens, and guidelines that ensure consistent and accessible user experiences across our fashion try-on application.

## 📋 Table of Contents

1. [Design Principles](#design-principles)
2. [Color System](#color-system)
3. [Typography](#typography)
4. [Spacing & Layout](#spacing--layout)
5. [Components](#components)
6. [Animations & Interactions](#animations--interactions)
7. [Accessibility](#accessibility)
8. [Mobile Optimization](#mobile-optimization)
9. [Implementation Guide](#implementation-guide)

## 🎯 Design Principles

### User-Centered Fashion Experience
- **Instant Gratification**: Every interaction should feel immediate and rewarding
- **Visual Clarity**: Clear hierarchy with fashion-forward aesthetic
- **Inclusive Design**: Accessible to users of all abilities and backgrounds
- **Mobile-First**: Optimized for thumb-friendly, one-handed usage

### Core Values
1. **Simplicity**: Remove cognitive load while maintaining functionality
2. **Delight**: Surprise users with thoughtful micro-interactions
3. **Trust**: Build confidence through consistent, reliable experiences
4. **Performance**: Never sacrifice speed for aesthetics

## 🎨 Color System

### Primary Palette
```typescript
primary: {
  50: '#F3F1FF',   // Light tint
  100: '#E9E5FF',  // Subtle background
  200: '#D6CEFF',  // Disabled states
  300: '#B8A9FF',  // Hover states
  400: '#9B7AFF',  // Active states
  500: '#7B68EE',  // Main brand color
  600: '#6B4FE0',  // Pressed states
  700: '#5B3DC4',  // Dark variant
  800: '#4B2FA1',  // Text on light
  900: '#3A2380',  // Darkest
}
```

### Secondary Palette
```typescript
secondary: {
  500: '#EC4899',  // Fashion pink
  // ... full scale available
}
```

### Usage Guidelines
- **Primary 500**: Main CTAs, brand elements, key actions
- **Primary 100-200**: Subtle backgrounds, disabled states
- **Primary 600-800**: Hover, active, and pressed states
- **Never** use colors below 4.5:1 contrast ratio for text

## ✍️ Typography

### Font Family
- **Primary**: SF Pro Display (iOS), Roboto (Android)
- **Fallback**: System default

### Scale
```typescript
fontSizes: {
  xs: 11,      // Small labels, captions
  sm: 13,      // Secondary text
  base: 15,    // Body text
  md: 16,      // Primary text
  lg: 18,      // Subheadings
  xl: 20,      // Section titles
  '2xl': 24,   // Page titles
  '3xl': 28,   // Hero text
  '4xl': 32,   // Large displays
  '5xl': 36,   // Feature callouts
  '6xl': 42,   // Landing page
  '7xl': 48,   // Splash screens
}
```

### Usage Examples
- **Body Text**: 15-16px with 1.5 line height
- **Headlines**: 24-28px with 1.2 line height  
- **Captions**: 11-13px with 1.33 line height

## 📏 Spacing & Layout

### Spacing Scale
```typescript
spacing: {
  xs: 4,       // Tight spacing
  sm: 8,       // Small gaps
  md: 12,      // Standard spacing
  base: 16,    // Default spacing
  lg: 20,      // Section spacing
  xl: 24,      // Large spacing
  '2xl': 32,   // Major sections
  '3xl': 40,   // Page sections
  '4xl': 48,   // Large gaps
  '5xl': 64,   // Hero sections
  '6xl': 80,   // Major layouts
  '7xl': 96,   // Full sections
  '8xl': 128,  // Page layouts
}
```

### Touch Targets
- **Minimum**: 48px × 48px (WCAG compliance)
- **Preferred**: 56px × 56px for primary actions
- **Spacing**: 8px minimum between adjacent targets

### Grid System
- **Mobile**: 16px margins, 8px gutters
- **Content max-width**: 400px (mobile-optimized)
- **Columns**: Flexible based on content needs

## 🧩 Components

### Button Variants

#### Primary Button
```typescript
// Usage
<EnhancedButton
  title="Try On Now"
  onPress={handlePress}
  variant="primary"
  size="large"
  icon="camera"
  hapticFeedback="medium"
  animationType="bounce"
/>
```

**Properties:**
- Height: 52-56px
- Border radius: 12px
- Gradient background
- Shimmer animation on load
- Haptic feedback on press

#### Secondary Button
- White background
- Primary border (2px)
- Primary text color
- Same dimensions as primary

#### Ghost Button
- Transparent background
- Primary text color
- No border or shadows

### Cards

#### Interactive Card
```typescript
<InteractiveCard
  onPress={handlePress}
  animateOnMount={true}
  delay={200}
>
  <Content />
</InteractiveCard>
```

**Properties:**
- Border radius: 16px
- Subtle shadow elevation
- Press animation (0.98x scale)
- Mount animation with delay support

### Empty States

#### Wardrobe Empty
- Clothing icon (shirt-outline)
- "Your wardrobe is empty" title
- Descriptive subtitle
- Primary CTA button
- Floating decorative elements

#### Network Error
- Offline icon (cloud-offline-outline)
- "No internet connection" title
- Retry action button
- Warning color scheme

### Loading Components

#### Skeleton Loader
- Shimmer animation (1.5s cycle)
- Matches content layout structure
- Opacity interpolation (0.3 to 0.7)

#### Full Screen Loading
- Centered content layout
- Animated logo with pulse
- Progress indication
- Breathing micro-animation
- Motivational copy

## ✨ Animations & Interactions

### Timing Functions
```typescript
timing: {
  fast: 200,     // Quick feedback
  normal: 300,   // Standard transitions
  slow: 500,     // Content changes
  slower: 700,   // Major transitions
}
```

### Spring Physics
```typescript
spring: {
  gentle: { damping: 20, stiffness: 120 },  // Soft bounces
  bouncy: { damping: 15, stiffness: 150 },  // Playful
  snappy: { damping: 25, stiffness: 200 },  // Quick response
}
```

### Micro-Interactions

#### Button Press
1. Scale down to 0.95x (100ms)
2. Haptic feedback (light/medium/heavy)
3. Scale back to 1.0x with spring

#### Card Selection
1. Scale to 1.05x
2. Elevation increase
3. Border highlight
4. Checkmark animation

#### Success Moments
1. Scale pulse (1.0x → 1.2x → 1.0x)
2. Color transition
3. Particle effects (optional)
4. Celebration haptics

### Page Transitions
- **Slide Right**: New screen enters from right
- **Modal Up**: Bottom sheet presentation
- **Fade**: Overlay screens
- **Scale**: Zoom transitions for media

## ♿ Accessibility

### WCAG 2.1 AA Compliance

#### Color Contrast
- **Text**: 4.5:1 minimum ratio
- **Large text**: 3:1 minimum ratio
- **Primary brand**: AAA compliant with white

#### Touch Targets
- **Minimum**: 48px × 48px
- **Spacing**: 8px between targets
- **Primary actions**: 56px × 56px preferred

#### Screen Reader Support
```typescript
// Example implementation
<AccessibleButton
  title="Try On Outfit"
  accessibilityLabel="Try on the selected outfit"
  accessibilityHint="Opens camera to capture your photo"
  accessibilityRole="button"
/>
```

#### Focus Management
- Logical tab order
- Visible focus indicators
- Skip links for navigation
- Auto-focus on important actions

### Inclusive Features

#### High Contrast Mode
- Automatic detection of system preference
- Enhanced border visibility
- Increased color saturation

#### Reduce Motion
- Respects system preference
- Fallback to fade transitions
- Disabled auto-playing animations

#### Voice Control
- Voice command recognition
- Audio feedback for actions
- Text-to-speech support

## 📱 Mobile Optimization

### One-Handed Usage

#### Thumb Zone
- **Comfortable reach**: Bottom 65% of screen
- **Primary actions**: Within thumb arc
- **Secondary actions**: Middle screen area

#### Touch-Friendly Design
- **Button height**: Minimum 52px
- **Touch target**: Minimum 48px × 48px
- **Spacing**: 8px between interactive elements

### Gestures
- **Swipe back**: Native navigation support
- **Pull to refresh**: List refreshing
- **Long press**: Context menus
- **Pinch to zoom**: Image viewing

### Bottom Sheets
- **Drag handle**: 40px × 4px indicator
- **Gesture dismissal**: Swipe down or tap outside
- **Content scrolling**: Independent of sheet
- **Safe area**: Automatic bottom padding

## 🛠 Implementation Guide

### Theme Integration
```typescript
import { theme } from '@/theme/theme';

// Access design tokens
const buttonStyle = {
  backgroundColor: theme.colors.primary[500],
  borderRadius: theme.radius.lg,
  padding: theme.spacing.base,
  ...theme.shadows.md,
};
```

### Component Usage
```typescript
import {
  EnhancedButton,
  InteractiveCard,
  EmptyState,
  LoadingSpinner,
} from '@/components';

// Consistent component implementation
<EnhancedButton
  title="Get Started"
  onPress={handleStart}
  variant="primary"
  size="large"
  hapticFeedback="medium"
  animationType="shimmer"
/>
```

### Haptic Patterns
```typescript
import HapticManager from '@/utils/hapticPatterns';

// Use semantic haptic feedback
HapticManager.tryOnComplete();    // Complex success pattern
HapticManager.buttonPress();      // Standard button feedback
HapticManager.magicMoment();      // Special celebration
```

### Accessibility Integration
```typescript
import { AccessibleButton, AccessibilityAnnouncement } from '@/components';

// Announce important changes
<AccessibilityAnnouncement
  message="Try-on complete! Swipe to compare before and after."
  priority="high"
/>
```

## 📊 Performance Guidelines

### Animation Performance
- Use `useNativeDriver: true` for transforms and opacity
- Avoid animating layout properties
- Limit concurrent animations to 3-4 elements
- Use `withTiming` for simple animations
- Use `withSpring` for interactive feedback

### Component Optimization
- Implement `React.memo` for complex components
- Use `useCallback` for event handlers
- Lazy load heavy components
- Optimize image loading with progressive enhancement

### Bundle Size
- Tree-shake unused design tokens
- Import only needed icons
- Use platform-specific code splitting
- Optimize asset compression

## 🎯 Success Metrics

### User Experience KPIs
- **Task completion**: 98%+ target
- **Time to first success**: <60 seconds
- **User satisfaction**: 95%+
- **Accessibility score**: 100%
- **Performance**: 60+ FPS

### Technical Metrics
- **Component reuse**: 90%+ of UI from design system
- **Design token usage**: 95%+ of styles from tokens
- **Accessibility compliance**: WCAG 2.1 AA
- **Cross-platform consistency**: 95%+ visual parity

## 🔄 Versioning & Updates

### Version Strategy
- **Major**: Breaking changes to component APIs
- **Minor**: New components or non-breaking features
- **Patch**: Bug fixes and small improvements

### Migration Path
- Deprecation warnings 2 versions before removal
- Migration guides for breaking changes
- Automated codemods when possible
- Backward compatibility for 1 major version

## 🤝 Contributing

### Design Token Updates
1. Update theme files in `/src/theme/`
2. Test across all components
3. Update documentation
4. Create migration guide if needed

### New Components
1. Follow existing patterns and APIs
2. Include accessibility features
3. Add comprehensive documentation
4. Provide usage examples
5. Include tests and stories

### Component Updates
1. Maintain backward compatibility
2. Add deprecation warnings for breaking changes
3. Update all usage examples
4. Test with real app content

---

## 📚 Resources

- [Figma Design System](link-to-figma)
- [Component Playground](link-to-storybook)
- [Accessibility Guidelines](link-to-a11y-guide)
- [Migration Guides](link-to-migrations)
- [API Documentation](link-to-api-docs)

---

*Design System v2.0 - Built with ❤️ for exceptional fashion experiences*