import { Performance, PerformanceObserver } from 'react-native-performance';
import { InteractionManager, Dimensions } from 'react-native';
import { MMKV } from 'react-native-mmkv';

// Performance metrics storage
const performanceStorage = new MMKV({
  id: 'performance-metrics',
  encryptionKey: 'performance-key'
});

const { width, height } = Dimensions.get('window');

// Performance metric types
export interface PerformanceMetric {
  name: string;
  value: number;
  timestamp: number;
  sessionId: string;
  metadata?: Record<string, any>;
}

export interface ScreenTransitionMetric {
  from: string;
  to: string;
  duration: number;
  timestamp: number;
  interactive: boolean;
}

export interface RenderMetric {
  component: string;
  renderTime: number;
  renderCount: number;
  props: any;
  timestamp: number;
}

export interface MemoryMetric {
  jsHeapSizeUsed: number;
  jsHeapSizeTotal: number;
  jsHeapSizeLimit: number;
  timestamp: number;
}

export interface FPSMetric {
  fps: number;
  frameDrops: number;
  timestamp: number;
  screen: string;
}

class PerformanceMonitor {
  private sessionId: string;
  private metrics: PerformanceMetric[] = [];
  private screenTransitions: ScreenTransitionMetric[] = [];
  private renderMetrics: RenderMetric[] = [];
  private memoryMetrics: MemoryMetric[] = [];
  private fpsMetrics: FPSMetric[] = [];
  private performanceObserver?: PerformanceObserver;
  private memoryTimer?: NodeJS.Timeout;
  private fpsTimer?: NodeJS.Timeout;
  private lastFrameTime = 0;
  private frameCount = 0;
  private droppedFrames = 0;
  private currentScreen = 'Unknown';

  constructor() {
    this.sessionId = this.generateSessionId();
    this.initializeMonitoring();
    this.loadStoredMetrics();
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private initializeMonitoring(): void {
    try {
      // Initialize React Native Performance API
      this.setupPerformanceObserver();
      this.startMemoryMonitoring();
      this.startFPSMonitoring();
      
      console.log('Performance monitoring initialized');
    } catch (error) {
      console.warn('Performance monitoring initialization failed:', error);
    }
  }

  private setupPerformanceObserver(): void {
    try {
      this.performanceObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        entries.forEach(entry => {
          this.recordMetric(entry.name, entry.duration, {
            type: entry.entryType,
            startTime: entry.startTime
          });
        });
      });

      // Observe different performance entry types
      this.performanceObserver.observe({ 
        entryTypes: ['measure', 'navigation', 'resource'] 
      });
    } catch (error) {
      console.warn('Performance observer setup failed:', error);
    }
  }

  private startMemoryMonitoring(): void {
    // Monitor memory usage every 30 seconds
    this.memoryTimer = setInterval(() => {
      this.recordMemoryUsage();
    }, 30000);
  }

  private startFPSMonitoring(): void {
    // Monitor FPS every second
    this.fpsTimer = setInterval(() => {
      this.calculateFPS();
    }, 1000);
  }

  private recordMemoryUsage(): void {
    try {
      // This would integrate with a native module for accurate memory metrics
      // For now, we'll use performance.memory if available
      const memory = (performance as any).memory;
      if (memory) {
        const metric: MemoryMetric = {
          jsHeapSizeUsed: memory.usedJSHeapSize,
          jsHeapSizeTotal: memory.totalJSHeapSize,
          jsHeapSizeLimit: memory.jsHeapSizeLimit,
          timestamp: Date.now()
        };

        this.memoryMetrics.push(metric);
        
        // Keep only last 100 memory metrics
        if (this.memoryMetrics.length > 100) {
          this.memoryMetrics = this.memoryMetrics.slice(-100);
        }

        // Check for memory leaks
        this.checkMemoryLeaks(metric);
      }
    } catch (error) {
      console.warn('Memory monitoring failed:', error);
    }
  }

  private calculateFPS(): void {
    const now = Date.now();
    const deltaTime = now - this.lastFrameTime;
    
    if (deltaTime >= 1000 && this.frameCount > 0) {
      const fps = Math.round((this.frameCount * 1000) / deltaTime);
      
      const metric: FPSMetric = {
        fps,
        frameDrops: this.droppedFrames,
        timestamp: now,
        screen: this.currentScreen
      };

      this.fpsMetrics.push(metric);
      
      // Keep only last 60 FPS metrics (1 minute)
      if (this.fpsMetrics.length > 60) {
        this.fpsMetrics = this.fpsMetrics.slice(-60);
      }

      // Check for low FPS
      if (fps < 30) {
        console.warn(`Low FPS detected: ${fps} fps on screen ${this.currentScreen}`);
        this.recordMetric('low_fps_warning', fps, { screen: this.currentScreen });
      }

      // Reset counters
      this.frameCount = 0;
      this.droppedFrames = 0;
      this.lastFrameTime = now;
    }
  }

  private checkMemoryLeaks(current: MemoryMetric): void {
    const recent = this.memoryMetrics.slice(-10); // Last 10 readings
    if (recent.length < 10) return;

    // Check for consistent memory growth
    const growthRate = (current.jsHeapSizeUsed - recent[0].jsHeapSizeUsed) / recent.length;
    const memoryGrowthThreshold = 1024 * 1024; // 1MB per measurement

    if (growthRate > memoryGrowthThreshold) {
      console.warn(`Potential memory leak detected: ${Math.round(growthRate / 1024)} KB/measurement`);
      this.recordMetric('memory_leak_warning', growthRate, {
        heapUsed: current.jsHeapSizeUsed,
        heapTotal: current.jsHeapSizeTotal
      });
    }
  }

  // Public API methods

  /**
   * Record a custom performance metric
   */
  recordMetric(name: string, value: number, metadata?: Record<string, any>): void {
    const metric: PerformanceMetric = {
      name,
      value,
      timestamp: Date.now(),
      sessionId: this.sessionId,
      metadata
    };

    this.metrics.push(metric);
    
    // Keep only last 500 metrics
    if (this.metrics.length > 500) {
      this.metrics = this.metrics.slice(-500);
    }

    // Auto-save important metrics
    this.saveMetrics();

    if (__DEV__) {
      console.log(`Performance metric: ${name} = ${value}`, metadata);
    }
  }

  /**
   * Start timing a performance measurement
   */
  startTiming(name: string): () => number {
    const startTime = Performance.now();
    
    return () => {
      const duration = Performance.now() - startTime;
      this.recordMetric(name, duration);
      return duration;
    };
  }

  /**
   * Record screen transition performance
   */
  recordScreenTransition(from: string, to: string, duration: number): void {
    const transition: ScreenTransitionMetric = {
      from,
      to,
      duration,
      timestamp: Date.now(),
      interactive: duration < 300 // Consider interactive if under 300ms
    };

    this.screenTransitions.push(transition);
    this.currentScreen = to;
    
    // Keep only last 50 transitions
    if (this.screenTransitions.length > 50) {
      this.screenTransitions = this.screenTransitions.slice(-50);
    }

    // Record as metric for aggregation
    this.recordMetric(`screen_transition_${from}_to_${to}`, duration, {
      from,
      to,
      interactive: transition.interactive
    });

    console.log(`Screen transition: ${from} → ${to} (${duration}ms)`);
  }

  /**
   * Record component render performance
   */
  recordRender(component: string, renderTime: number, props?: any): void {
    const existing = this.renderMetrics.find(r => r.component === component);
    
    if (existing) {
      existing.renderCount++;
      existing.renderTime = (existing.renderTime + renderTime) / 2; // Moving average
      existing.timestamp = Date.now();
      existing.props = props;
    } else {
      const metric: RenderMetric = {
        component,
        renderTime,
        renderCount: 1,
        props,
        timestamp: Date.now()
      };
      
      this.renderMetrics.push(metric);
    }

    // Keep only last 100 render metrics
    if (this.renderMetrics.length > 100) {
      this.renderMetrics = this.renderMetrics.slice(-100);
    }

    // Record as metric
    this.recordMetric(`render_${component}`, renderTime, { props });

    // Warn about slow renders
    if (renderTime > 16.67) { // More than one frame at 60fps
      console.warn(`Slow render detected: ${component} (${renderTime.toFixed(2)}ms)`);
    }
  }

  /**
   * Record frame rendering (call this in your frame loop if available)
   */
  recordFrame(timestamp: number): void {
    this.frameCount++;
    
    // Detect dropped frames (simplified)
    const expectedFrameTime = 16.67; // 60fps
    const actualFrameTime = timestamp - this.lastFrameTime;
    
    if (actualFrameTime > expectedFrameTime * 2) {
      this.droppedFrames++;
    }
  }

  /**
   * Measure function execution time
   */
  measureAsync<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const stopTiming = this.startTiming(name);
    
    return fn().finally(() => {
      stopTiming();
    });
  }

  /**
   * Measure synchronous function execution time
   */
  measure<T>(name: string, fn: () => T): T {
    const stopTiming = this.startTiming(name);
    
    try {
      return fn();
    } finally {
      stopTiming();
    }
  }

  /**
   * Get performance analytics summary
   */
  getAnalytics() {
    const now = Date.now();
    const oneHourAgo = now - (60 * 60 * 1000);
    const recentMetrics = this.metrics.filter(m => m.timestamp > oneHourAgo);
    
    // Calculate average screen transition time
    const avgTransitionTime = this.screenTransitions.length > 0
      ? this.screenTransitions.reduce((sum, t) => sum + t.duration, 0) / this.screenTransitions.length
      : 0;

    // Get most recent memory usage
    const latestMemory = this.memoryMetrics[this.memoryMetrics.length - 1];
    
    // Calculate average FPS
    const avgFPS = this.fpsMetrics.length > 0
      ? this.fpsMetrics.reduce((sum, f) => sum + f.fps, 0) / this.fpsMetrics.length
      : 0;

    // Get slowest renders
    const slowestRenders = this.renderMetrics
      .sort((a, b) => b.renderTime - a.renderTime)
      .slice(0, 5);

    // Get most common performance issues
    const issues = recentMetrics
      .filter(m => m.name.includes('warning') || m.name.includes('error'))
      .map(m => ({ name: m.name, count: 1 }))
      .reduce((acc, issue) => {
        const existing = acc.find(i => i.name === issue.name);
        if (existing) {
          existing.count++;
        } else {
          acc.push(issue);
        }
        return acc;
      }, [] as { name: string; count: number }[]);

    return {
      sessionId: this.sessionId,
      deviceInfo: {
        screenWidth: width,
        screenHeight: height,
        pixelRatio: require('react-native').PixelRatio.get(),
        platform: require('react-native').Platform.OS
      },
      performance: {
        totalMetrics: this.metrics.length,
        recentMetrics: recentMetrics.length,
        avgScreenTransition: Math.round(avgTransitionTime),
        avgFPS: Math.round(avgFPS),
        memoryUsage: latestMemory ? {
          used: Math.round(latestMemory.jsHeapSizeUsed / 1024 / 1024), // MB
          total: Math.round(latestMemory.jsHeapSizeTotal / 1024 / 1024), // MB
          limit: Math.round(latestMemory.jsHeapSizeLimit / 1024 / 1024) // MB
        } : null
      },
      screenTransitions: this.screenTransitions.slice(-10),
      slowestRenders,
      issues: issues.slice(0, 5),
      recommendations: this.generateRecommendations()
    };
  }

  private generateRecommendations(): string[] {
    const recommendations: string[] = [];
    const analytics = this.getAnalytics();

    // Check FPS
    if (analytics.performance.avgFPS < 45) {
      recommendations.push(
        `Average FPS is ${analytics.performance.avgFPS}. Consider optimizing animations and reducing render complexity.`
      );
    }

    // Check screen transitions
    if (analytics.performance.avgScreenTransition > 500) {
      recommendations.push(
        `Screen transitions average ${analytics.performance.avgScreenTransition}ms. Consider preloading screens and optimizing navigation.`
      );
    }

    // Check memory usage
    if (analytics.performance.memoryUsage) {
      const memoryPercent = (analytics.performance.memoryUsage.used / analytics.performance.memoryUsage.limit) * 100;
      if (memoryPercent > 80) {
        recommendations.push(
          `Memory usage is at ${memoryPercent.toFixed(1)}%. Consider optimizing memory usage and clearing unused resources.`
        );
      }
    }

    // Check for slow renders
    const slowRenders = analytics.slowestRenders.filter(r => r.renderTime > 50);
    if (slowRenders.length > 0) {
      recommendations.push(
        `${slowRenders.length} components have slow render times (>50ms). Consider memoization and render optimization.`
      );
    }

    return recommendations;
  }

  /**
   * Save metrics to persistent storage
   */
  saveMetrics(): void {
    try {
      // Save essential metrics to storage
      const essentialData = {
        sessionId: this.sessionId,
        metrics: this.metrics.slice(-100), // Last 100 metrics
        screenTransitions: this.screenTransitions.slice(-20), // Last 20 transitions
        renderMetrics: this.renderMetrics.slice(-50), // Last 50 render metrics
        timestamp: Date.now()
      };

      performanceStorage.set('performance_data', JSON.stringify(essentialData));
    } catch (error) {
      console.warn('Failed to save performance metrics:', error);
    }
  }

  /**
   * Load stored metrics
   */
  private loadStoredMetrics(): void {
    try {
      const storedData = performanceStorage.getString('performance_data');
      if (storedData) {
        const data = JSON.parse(storedData);
        
        // Only load if from recent session (last 24 hours)
        const oneDayAgo = Date.now() - (24 * 60 * 60 * 1000);
        if (data.timestamp > oneDayAgo) {
          this.metrics = data.metrics || [];
          this.screenTransitions = data.screenTransitions || [];
          this.renderMetrics = data.renderMetrics || [];
          
          console.log('Loaded stored performance metrics:', {
            metrics: this.metrics.length,
            transitions: this.screenTransitions.length,
            renders: this.renderMetrics.length
          });
        }
      }
    } catch (error) {
      console.warn('Failed to load stored performance metrics:', error);
    }
  }

  /**
   * Clear all performance data
   */
  clearAllData(): void {
    this.metrics = [];
    this.screenTransitions = [];
    this.renderMetrics = [];
    this.memoryMetrics = [];
    this.fpsMetrics = [];
    performanceStorage.clearAll();
    console.log('All performance data cleared');
  }

  /**
   * Export performance data for analysis
   */
  exportData() {
    return {
      sessionId: this.sessionId,
      timestamp: Date.now(),
      metrics: this.metrics,
      screenTransitions: this.screenTransitions,
      renderMetrics: this.renderMetrics,
      memoryMetrics: this.memoryMetrics,
      fpsMetrics: this.fpsMetrics,
      analytics: this.getAnalytics()
    };
  }

  /**
   * Clean up monitoring
   */
  destroy(): void {
    if (this.performanceObserver) {
      this.performanceObserver.disconnect();
    }
    
    if (this.memoryTimer) {
      clearInterval(this.memoryTimer);
    }
    
    if (this.fpsTimer) {
      clearInterval(this.fpsTimer);
    }
    
    this.saveMetrics();
    console.log('Performance monitoring destroyed');
  }
}

// Export singleton instance
export const performanceMonitor = new PerformanceMonitor();

// React hooks for performance monitoring
export const usePerformanceMonitor = () => {
  return {
    recordMetric: performanceMonitor.recordMetric.bind(performanceMonitor),
    startTiming: performanceMonitor.startTiming.bind(performanceMonitor),
    recordScreenTransition: performanceMonitor.recordScreenTransition.bind(performanceMonitor),
    recordRender: performanceMonitor.recordRender.bind(performanceMonitor),
    measure: performanceMonitor.measure.bind(performanceMonitor),
    measureAsync: performanceMonitor.measureAsync.bind(performanceMonitor),
    getAnalytics: performanceMonitor.getAnalytics.bind(performanceMonitor),
    exportData: performanceMonitor.exportData.bind(performanceMonitor),
    clearAllData: performanceMonitor.clearAllData.bind(performanceMonitor)
  };
};

// Higher-order component for automatic render time measurement
export const withPerformanceMonitoring = <P extends object>(
  WrappedComponent: React.ComponentType<P>,
  componentName?: string
) => {
  const name = componentName || WrappedComponent.displayName || WrappedComponent.name || 'Component';
  
  return React.memo<P>((props) => {
    const renderStart = React.useRef(0);
    
    renderStart.current = Performance.now();
    
    React.useEffect(() => {
      const renderTime = Performance.now() - renderStart.current;
      performanceMonitor.recordRender(name, renderTime, props);
    });
    
    return <WrappedComponent {...props} />;
  });
};

export default performanceMonitor;