import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Comprehensive haptic feedback patterns for enhanced UX
export class HapticManager {
  private static isEnabled = true;
  private static intensity = 1.0;

  // Enable or disable haptic feedback globally
  static setEnabled(enabled: boolean) {
    this.isEnabled = enabled;
  }

  // Set haptic intensity (0.0 - 1.0)
  static setIntensity(intensity: number) {
    this.intensity = Math.max(0, Math.min(1, intensity));
  }

  // Basic haptic patterns
  static async light() {
    if (!this.isEnabled || Platform.OS !== 'ios') return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async medium() {
    if (!this.isEnabled) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async heavy() {
    if (!this.isEnabled) return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Notification patterns
  static async success() {
    if (!this.isEnabled) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async warning() {
    if (!this.isEnabled) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async error() {
    if (!this.isEnabled) return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Selection feedback
  static async selection() {
    if (!this.isEnabled) return;
    try {
      await Haptics.selectionAsync();
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Custom patterns for specific UX scenarios
  static async buttonPress() {
    await this.light();
  }

  static async buttonLongPress() {
    await this.medium();
  }

  static async toggleOn() {
    await this.medium();
  }

  static async toggleOff() {
    await this.light();
  }

  static async swipeAction() {
    await this.light();
  }

  static async dragStart() {
    await this.medium();
  }

  static async dragEnd() {
    await this.light();
  }

  static async snapToPosition() {
    await this.selection();
  }

  static async bounceBack() {
    if (!this.isEnabled) return;
    try {
      await this.light();
      setTimeout(() => this.light(), 50);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Camera-specific patterns
  static async cameraFocus() {
    await this.selection();
  }

  static async photoCapture() {
    await this.medium();
  }

  static async cameraShutter() {
    if (!this.isEnabled) return;
    try {
      await this.heavy();
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Try-on flow patterns
  static async processingStart() {
    await this.medium();
  }

  static async processingStep() {
    await this.light();
  }

  static async processingComplete() {
    await this.success();
  }

  static async tryOnResult() {
    if (!this.isEnabled) return;
    try {
      await this.medium();
      setTimeout(() => this.light(), 100);
      setTimeout(() => this.light(), 200);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Navigation patterns
  static async screenTransition() {
    await this.light();
  }

  static async tabSwitch() {
    await this.selection();
  }

  static async modalOpen() {
    await this.medium();
  }

  static async modalClose() {
    await this.light();
  }

  static async backNavigation() {
    await this.light();
  }

  // Shopping and commerce patterns
  static async addToCart() {
    await this.medium();
  }

  static async removeFromCart() {
    await this.light();
  }

  static async favoriteAdd() {
    if (!this.isEnabled) return;
    try {
      await this.medium();
      setTimeout(() => this.light(), 100);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async favoriteRemove() {
    await this.light();
  }

  static async purchaseSuccess() {
    if (!this.isEnabled) return;
    try {
      await this.success();
      setTimeout(() => this.medium(), 150);
      setTimeout(() => this.light(), 300);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Error and validation patterns
  static async validationError() {
    await this.error();
  }

  static async fieldError() {
    if (!this.isEnabled) return;
    try {
      await this.light();
      setTimeout(() => this.light(), 100);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async networkError() {
    await this.warning();
  }

  static async retry() {
    await this.medium();
  }

  // Loading and progress patterns
  static async loadingStart() {
    await this.light();
  }

  static async loadingProgress() {
    await this.selection();
  }

  static async loadingComplete() {
    await this.success();
  }

  // Gesture patterns
  static async pullToRefresh() {
    await this.selection();
  }

  static async refreshComplete() {
    await this.light();
  }

  static async longPressActivate() {
    await this.medium();
  }

  static async contextMenuOpen() {
    await this.medium();
  }

  // Onboarding patterns
  static async onboardingStep() {
    await this.light();
  }

  static async onboardingComplete() {
    if (!this.isEnabled) return;
    try {
      await this.success();
      setTimeout(() => this.medium(), 200);
      setTimeout(() => this.light(), 400);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async tipShow() {
    await this.selection();
  }

  // Social patterns
  static async like() {
    await this.medium();
  }

  static async share() {
    await this.light();
  }

  static async comment() {
    await this.selection();
  }

  // Settings patterns
  static async settingsChange() {
    await this.selection();
  }

  static async settingsSave() {
    await this.success();
  }

  static async settingsReset() {
    await this.warning();
  }

  // Subscription patterns
  static async subscriptionUpgrade() {
    if (!this.isEnabled) return;
    try {
      await this.success();
      setTimeout(() => this.medium(), 150);
      setTimeout(() => this.medium(), 300);
      setTimeout(() => this.light(), 450);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async subscriptionExpired() {
    await this.warning();
  }

  static async freeTrialEnding() {
    if (!this.isEnabled) return;
    try {
      await this.light();
      setTimeout(() => this.light(), 150);
      setTimeout(() => this.medium(), 300);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Complex patterns for specific moments
  static async magicMoment() {
    if (!this.isEnabled) return;
    try {
      await this.heavy();
      setTimeout(() => this.medium(), 100);
      setTimeout(() => this.light(), 200);
      setTimeout(() => this.light(), 350);
      setTimeout(() => this.selection(), 500);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async celebration() {
    if (!this.isEnabled) return;
    try {
      await this.success();
      setTimeout(() => this.medium(), 100);
      setTimeout(() => this.light(), 200);
      setTimeout(() => this.medium(), 300);
      setTimeout(() => this.light(), 400);
      setTimeout(() => this.light(), 500);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  static async achievement() {
    if (!this.isEnabled) return;
    try {
      await this.heavy();
      setTimeout(() => this.success(), 150);
      setTimeout(() => this.medium(), 300);
    } catch (error) {
      console.warn('Haptic feedback failed:', error);
    }
  }

  // Utility methods
  static createPattern(pattern: Array<{ type: 'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'warning' | 'error'; delay: number }>) {
    return async () => {
      if (!this.isEnabled) return;
      
      for (let i = 0; i < pattern.length; i++) {
        const step = pattern[i];
        
        setTimeout(async () => {
          try {
            switch (step.type) {
              case 'light':
                await this.light();
                break;
              case 'medium':
                await this.medium();
                break;
              case 'heavy':
                await this.heavy();
                break;
              case 'selection':
                await this.selection();
                break;
              case 'success':
                await this.success();
                break;
              case 'warning':
                await this.warning();
                break;
              case 'error':
                await this.error();
                break;
            }
          } catch (error) {
            console.warn('Haptic pattern step failed:', error);
          }
        }, step.delay);
      }
    };
  }
}

// Haptic feedback hooks for React components
export const useHaptics = () => {
  return {
    light: HapticManager.light,
    medium: HapticManager.medium,
    heavy: HapticManager.heavy,
    success: HapticManager.success,
    warning: HapticManager.warning,
    error: HapticManager.error,
    selection: HapticManager.selection,
    buttonPress: HapticManager.buttonPress,
    cameraCapture: HapticManager.cameraShutter,
    tryOnComplete: HapticManager.tryOnResult,
    favoriteToggle: HapticManager.favoriteAdd,
    magicMoment: HapticManager.magicMoment,
  };
};

// Predefined pattern constants
export const HapticPatterns = {
  BUTTON_PRESS: () => HapticManager.buttonPress(),
  CAMERA_CAPTURE: () => HapticManager.cameraShutter(),
  TRY_ON_COMPLETE: () => HapticManager.tryOnResult(),
  FAVORITE_TOGGLE: () => HapticManager.favoriteAdd(),
  SUCCESS_CELEBRATION: () => HapticManager.celebration(),
  MAGIC_MOMENT: () => HapticManager.magicMoment(),
  ACHIEVEMENT: () => HapticManager.achievement(),
  SUBSCRIPTION_SUCCESS: () => HapticManager.subscriptionUpgrade(),
  ONBOARDING_COMPLETE: () => HapticManager.onboardingComplete(),
  PROCESSING_STEP: () => HapticManager.processingStep(),
  PROCESSING_COMPLETE: () => HapticManager.processingComplete(),
  SNAP_TO_POSITION: () => HapticManager.snapToPosition(),
  BOUNCE_BACK: () => HapticManager.bounceBack(),
};

export default HapticManager;