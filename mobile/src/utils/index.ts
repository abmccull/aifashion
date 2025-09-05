import { RipenessStage } from '@/types';

/**
 * Format date to readable string
 */
export const formatDate = (date: Date): string => {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

/**
 * Format date to relative time (e.g., "2 hours ago")
 */
export const formatRelativeTime = (date: Date): string => {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMinutes < 1) return 'Just now';
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  
  return formatDate(date);
};

/**
 * Generate a unique ID
 */
export const generateId = (): string => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

/**
 * Clamp a number between min and max values
 */
export const clamp = (value: number, min: number, max: number): number => {
  return Math.min(Math.max(value, min), max);
};

/**
 * Linear interpolation between two values
 */
export const lerp = (start: number, end: number, factor: number): number => {
  return start + factor * (end - start);
};

/**
 * Convert ripeness score to stage
 */
export const scoreToRipenessStage = (score: number): RipenessStage => {
  if (score <= 2) return RipenessStage.GREEN;
  if (score <= 4) return RipenessStage.YELLOW_GREEN;
  if (score <= 6) return RipenessStage.YELLOW;
  if (score <= 8) return RipenessStage.YELLOW_BROWN;
  if (score <= 9) return RipenessStage.BROWN;
  return RipenessStage.OVERRIPE;
};

/**
 * Get ripeness stage description
 */
export const getRipenessDescription = (stage: RipenessStage): string => {
  switch (stage) {
    case RipenessStage.GREEN:
      return 'Unripe - Wait several days before eating';
    case RipenessStage.YELLOW_GREEN:
      return 'Getting there - Perfect for cooking in 2-3 days';
    case RipenessStage.YELLOW:
      return 'Perfect - Great for eating fresh or smoothies';
    case RipenessStage.YELLOW_BROWN:
      return 'Very ripe - Excellent for baking and smoothies';
    case RipenessStage.BROWN:
      return 'Overripe - Best used for banana bread or smoothies';
    case RipenessStage.OVERRIPE:
      return 'Too ripe - Consider composting or very sweet recipes';
    default:
      return 'Unknown ripeness level';
  }
};

/**
 * Calculate days to optimal ripeness
 */
export const calculateDaysToOptimal = (currentScore: number): number => {
  const optimalScore = 6; // Yellow stage
  if (currentScore >= optimalScore) return 0;
  
  // Rough estimate: 1 point per day
  return Math.ceil(optimalScore - currentScore);
};

/**
 * Validate email format
 */
export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Sleep utility for async operations
 */
export const sleep = (ms: number): Promise<void> => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

/**
 * Debounce function calls
 */
export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  wait: number
): ((...args: Parameters<T>) => void) => {
  let timeout: NodeJS.Timeout;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
};

/**
 * Throttle function calls
 */
export const throttle = <T extends (...args: any[]) => any>(
  func: T,
  limit: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle: boolean;
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};