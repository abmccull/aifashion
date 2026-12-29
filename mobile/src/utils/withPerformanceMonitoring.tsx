import React from 'react';
import { Performance } from 'react-native-performance';
import { performanceMonitor } from './performanceMonitor';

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
