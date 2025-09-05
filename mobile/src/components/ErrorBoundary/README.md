# Error Boundary System - Nano-Banana App

This comprehensive error boundary system provides production-ready error handling for the Nano-Banana mobile application, preventing white screens and providing user-friendly error recovery.

## Overview

The error boundary system consists of several components working together:

1. **GlobalErrorBoundary** - App-level error catching and recovery
2. **ScreenErrorBoundary** - Screen-level error handling with navigation
3. **ErrorLogger** - Comprehensive error logging and reporting
4. **ErrorToast** - User-friendly error notifications
5. **OfflineHandler** - Network connectivity management

## Components

### GlobalErrorBoundary

The top-level error boundary that catches all unhandled React errors in the app.

**Features:**
- Catches all JavaScript errors in the component tree
- Provides haptic feedback on errors
- Shows full-screen error UI with recovery options
- Integrates with error logging service
- Handles offline/online state changes
- Debug information in development mode

**Usage:**
```tsx
import { GlobalErrorBoundary } from '@/components/ErrorBoundary';

export default function App() {
  return (
    <GlobalErrorBoundary context="App Root">
      <YourAppContent />
    </GlobalErrorBoundary>
  );
}
```

### ScreenErrorBoundary

Screen-level error boundaries for individual screens with navigation context.

**Features:**
- Screen-specific error messages
- Navigation recovery (go back, go home)
- Retry mechanisms with counters
- HOC pattern for easy screen wrapping
- Contextual error information

**Usage:**
```tsx
import { withScreenErrorBoundary } from '@/components/ErrorBoundary';

const SafeHomeScreen = withScreenErrorBoundary(HomeScreen, 'Home');
```

### ErrorLogger

Comprehensive error logging service with local storage and remote sync.

**Features:**
- Local error storage with AsyncStorage
- Device and app information capture
- Network error classification
- User action tracking
- Batch remote sync when online
- Automatic cleanup of old logs
- Development debugging tools

**Usage:**
```tsx
import { ErrorLogger } from '@/services/errorLogger';

// Log a general error
ErrorLogger.logError(error, {
  context: 'User Profile',
  customData: { userId: '123' }
});

// Log a network error
ErrorLogger.logNetworkError(error, '/api/users', 'GET', 500);

// Log user actions
ErrorLogger.logUserAction('button_click', error);
```

### ErrorToast

User-friendly toast notifications for different error types.

**Features:**
- Multiple toast types (error, warning, network, success, info)
- Custom actions and retry callbacks
- Haptic feedback integration
- Responsive design for tablets
- Auto-dismiss with customizable timing

**Usage:**
```tsx
import { showErrorToast, showNetworkErrorToast } from '@/components/ErrorBoundary';

// Show error with retry action
showErrorToast({
  title: 'Upload Failed',
  message: 'Please try again',
  action: {
    label: 'Retry',
    onPress: () => retryUpload()
  }
});

// Show network error
showNetworkErrorToast(() => retryNetworkCall());
```

### OfflineHandler

Network connectivity management with offline/online state handling.

**Features:**
- Real-time network monitoring
- Offline banner with status
- Automatic retry on reconnection
- Network type detection (WiFi, cellular)
- Retry callback management
- Smooth animations

**Usage:**
```tsx
import { OfflineHandler, useNetworkState } from '@/components/ErrorBoundary';

function App() {
  return (
    <OfflineHandler
      showOfflineBanner={true}
      retryOnReconnect={true}
      onNetworkChange={(isConnected) => {
        console.log('Network changed:', isConnected);
      }}
    >
      <YourContent />
    </OfflineHandler>
  );
}

// Hook usage
function MyComponent() {
  const { isConnected, refreshNetworkState } = useNetworkState();
  
  if (!isConnected) {
    return <OfflineMessage />;
  }
  
  return <OnlineContent />;
}
```

## Error Types and Handling

### JavaScript Errors
- Caught by error boundaries
- Logged with stack traces
- User-friendly recovery options

### Network Errors
- Special handling for connectivity issues
- Offline/online state management
- Automatic retries when reconnected

### User Action Errors
- Context-aware error messages
- Screen-specific recovery options
- Navigation fallbacks

### Critical Errors
- Immediate haptic feedback
- Enhanced logging priority
- Full app restart options

## Integration

### App.tsx Integration

```tsx
import { 
  GlobalErrorBoundary, 
  OfflineHandler, 
  errorToastConfig, 
  setupGlobalErrorHandlers,
  ErrorLogger
} from '@/components/ErrorBoundary';

// Setup global error handlers
setupGlobalErrorHandlers();

export default function App() {
  return (
    <GlobalErrorBoundary context="App Root">
      <OfflineHandler
        showOfflineBanner={true}
        retryOnReconnect={true}
        onNetworkChange={(isConnected) => {
          if (isConnected) {
            ErrorLogger.syncPendingErrors();
          }
        }}
      >
        <RootNavigator />
        <Toast config={errorToastConfig} />
      </OfflineHandler>
    </GlobalErrorBoundary>
  );
}
```

### Navigation Integration

```tsx
// Wrap all screens with error boundaries
const SafeHomeScreen = withScreenErrorBoundary(HomeScreen, 'Home');
const SafeCameraScreen = withScreenErrorBoundary(CameraScreen, 'Camera');

// Use in navigation
<Stack.Screen name="Home" component={SafeHomeScreen} />
<Stack.Screen name="Camera" component={SafeCameraScreen} />
```

## Configuration

### Error Logger Configuration

```tsx
// Maximum number of errors to store locally
const MAX_LOGS = 100;

// Batch size for remote sync
const BATCH_SIZE = 10;

// Auto cleanup after 7 days
const CLEANUP_DAYS = 7;
```

### Toast Configuration

```tsx
import { errorToastConfig } from '@/components/ErrorBoundary';

<Toast config={errorToastConfig} />
```

## Development vs Production

### Development Features
- Console error logging
- Debug information display
- Stack trace visibility
- Enhanced error details

### Production Features
- Clean user-friendly messages
- Comprehensive error logging
- Remote error reporting
- Performance optimizations

## Error Recovery Strategies

1. **Retry Mechanisms**
   - Automatic retries with exponential backoff
   - Manual retry buttons
   - Network reconnection retries

2. **Navigation Recovery**
   - Go back to previous screen
   - Navigate to home screen
   - Screen-specific fallbacks

3. **State Recovery**
   - Preserve user data
   - Restore previous state
   - Graceful degradation

4. **App Recovery**
   - Soft restarts
   - Cache clearing
   - Full app restart (last resort)

## Monitoring and Analytics

### Error Metrics
- Error frequency by screen
- Error types and categories
- User impact assessment
- Recovery success rates

### Performance Impact
- Minimal overhead in production
- Efficient local storage
- Batched network operations
- Memory-conscious cleanup

## Best Practices

1. **Always wrap screens** with error boundaries
2. **Log errors with context** for better debugging
3. **Provide user-friendly messages** instead of technical errors
4. **Test error scenarios** during development
5. **Monitor error rates** in production
6. **Update error messages** based on user feedback

## Testing Error Boundaries

```tsx
// Test component that throws errors
const ErrorTest = ({ shouldThrow }) => {
  if (shouldThrow) {
    throw new Error('Test error for boundary');
  }
  return <Text>Normal component</Text>;
};

// In development, use this to test error boundaries
<ScreenErrorBoundary screenName="Test">
  <ErrorTest shouldThrow={true} />
</ScreenErrorBoundary>
```

## File Structure

```
src/components/ErrorBoundary/
├── index.ts                    # Main exports
├── GlobalErrorBoundary.tsx     # App-level error boundary
├── ScreenErrorBoundary.tsx     # Screen-level error boundary
├── ErrorToast.tsx             # Toast notifications
├── OfflineHandler.tsx          # Network state management
└── README.md                   # This documentation

src/services/
└── errorLogger.ts             # Error logging service
```

## Dependencies

- `@react-native-community/netinfo` - Network state monitoring
- `@react-native-async-storage/async-storage` - Local error storage
- `expo-haptics` - Haptic feedback
- `react-native-toast-message` - Toast notifications
- `date-fns` - Date formatting for logs

This error boundary system ensures your app provides a robust, user-friendly experience even when errors occur, maintaining user trust and app stability in production.