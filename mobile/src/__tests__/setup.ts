/**
 * Jest setup for mobile tests
 * Configures testing environment and mocks
 */

import 'react-native-gesture-handler/jestSetup';
import mockAsyncStorage from '@react-native-async-storage/async-storage/jest/async-storage-mock';

// Mock React Native modules
jest.mock('react-native-reanimated', () => {
  const Reanimated = require('react-native-reanimated/mock');
  
  // The mock for `call` immediately calls the callback which is incorrect
  // So we override it with a no-op
  Reanimated.default.call = () => {};
  
  return Reanimated;
});

// Silence the warning: Animated: `useNativeDriver` is not supported
jest.mock('react-native/Libraries/Animated/NativeAnimatedHelper');

// Mock AsyncStorage
jest.mock('@react-native-async-storage/async-storage', () => mockAsyncStorage);

// Mock Expo modules
jest.mock('expo-constants', () => ({
  default: {
    expoConfig: {
      extra: {
        apiUrl: 'http://localhost:3000',
        supabaseUrl: 'http://test-supabase-url',
        supabaseKey: 'test-supabase-key',
      }
    }
  }
}));

jest.mock('expo-camera', () => ({
  Camera: {
    requestCameraPermissionsAsync: jest.fn(() => 
      Promise.resolve({ status: 'granted', granted: true })
    ),
    requestMicrophonePermissionsAsync: jest.fn(() => 
      Promise.resolve({ status: 'granted', granted: true })
    ),
  },
  CameraType: {
    back: 'back',
    front: 'front',
  }
}));

jest.mock('expo-media-library', () => ({
  requestPermissionsAsync: jest.fn(() => 
    Promise.resolve({ status: 'granted', granted: true })
  ),
  saveToLibraryAsync: jest.fn(() => Promise.resolve())
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(() => 
    Promise.resolve({ status: 'granted', granted: true })
  ),
  launchImageLibraryAsync: jest.fn(() => 
    Promise.resolve({
      cancelled: false,
      assets: [{
        uri: 'file://test-image.jpg',
        width: 100,
        height: 100,
        type: 'image'
      }]
    })
  )
}));

jest.mock('expo-file-system', () => ({
  documentDirectory: 'file://test-documents/',
  readAsStringAsync: jest.fn(() => Promise.resolve('test-file-content')),
  writeAsStringAsync: jest.fn(() => Promise.resolve()),
  deleteAsync: jest.fn(() => Promise.resolve()),
  getInfoAsync: jest.fn(() => Promise.resolve({ exists: true, size: 1024 })),
}));

// Mock navigation
jest.mock('@react-navigation/native', () => {
  const actualNav = jest.requireActual('@react-navigation/native');
  return {
    ...actualNav,
    useNavigation: () => ({
      navigate: jest.fn(),
      goBack: jest.fn(),
      dispatch: jest.fn(),
    }),
    useRoute: () => ({
      params: {},
    }),
    useFocusEffect: jest.fn(),
  };
});

jest.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: jest.fn(),
}));

jest.mock('@react-navigation/stack', () => ({
  createStackNavigator: jest.fn(),
}));

// Mock Supabase
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    auth: {
      signUp: jest.fn(() => Promise.resolve({ data: { user: null }, error: null })),
      signIn: jest.fn(() => Promise.resolve({ data: { user: null }, error: null })),
      signOut: jest.fn(() => Promise.resolve({ error: null })),
      getSession: jest.fn(() => Promise.resolve({ data: { session: null }, error: null })),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
    from: jest.fn(() => ({
      select: jest.fn(() => Promise.resolve({ data: [], error: null })),
      insert: jest.fn(() => Promise.resolve({ data: [], error: null })),
      update: jest.fn(() => Promise.resolve({ data: [], error: null })),
      delete: jest.fn(() => Promise.resolve({ data: [], error: null })),
      eq: jest.fn(),
      order: jest.fn(),
      limit: jest.fn(),
    })),
    storage: {
      from: jest.fn(() => ({
        upload: jest.fn(() => Promise.resolve({ data: { path: 'test-path' }, error: null })),
        getPublicUrl: jest.fn(() => ({ data: { publicUrl: 'https://test-url.com/image.jpg' } })),
        createSignedUrl: jest.fn(() => Promise.resolve({ data: { signedUrl: 'https://test-signed-url.com' }, error: null })),
      }))
    }
  }))
}));

// Mock API service
jest.mock('../services/api', () => ({
  api: {
    get: jest.fn(() => Promise.resolve({ data: [] })),
    post: jest.fn(() => Promise.resolve({ data: {} })),
    put: jest.fn(() => Promise.resolve({ data: {} })),
    delete: jest.fn(() => Promise.resolve({ data: {} })),
  },
  uploadImage: jest.fn(() => Promise.resolve({ url: 'https://test-url.com/image.jpg' })),
  generateLook: jest.fn(() => Promise.resolve({ id: 'test-look-id', status: 'processing' })),
  createTryOn: jest.fn(() => Promise.resolve({ id: 'test-render-id', status: 'queued' })),
}));

// Mock device info
jest.mock('expo-device', () => ({
  isDevice: true,
  brand: 'Apple',
  modelName: 'iPhone 12',
  osName: 'iOS',
  osVersion: '14.0',
}));

// Mock secure store
jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(() => Promise.resolve()),
  getItemAsync: jest.fn(() => Promise.resolve('test-value')),
  deleteItemAsync: jest.fn(() => Promise.resolve()),
}));

// Mock haptics
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
}));

// Global test utilities
global.flushMicrotasks = () => new Promise(resolve => setImmediate(resolve));

// Mock console methods to reduce test noise
global.console = {
  ...console,
  warn: jest.fn(),
  error: jest.fn(),
};

// Setup test data
global.testData = {
  user: {
    id: 'test-user-id',
    email: 'test@example.com',
    name: 'Test User',
    subscription: 'premium'
  },
  wardrobeItem: {
    id: 'test-item-id',
    name: 'Test Shirt',
    category: 'tops',
    subcategory: 'shirts',
    colors: ['#FF0000'],
    image_url: 'https://test-url.com/shirt.jpg'
  },
  look: {
    id: 'test-look-id',
    style: 'casual',
    occasion: 'work',
    status: 'completed',
    result_images: ['https://test-url.com/result.jpg']
  },
  render: {
    id: 'test-render-id',
    status: 'completed',
    result_url: 'https://test-url.com/render.jpg',
    thumbnail_url: 'https://test-url.com/thumb.jpg'
  }
};

// Increase timeout for async operations
jest.setTimeout(30000);