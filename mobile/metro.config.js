const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// ============================================================================
// ADVANCED BUNDLE OPTIMIZATION CONFIGURATION
// Target: <3MB bundle size, <1s startup time, aggressive tree-shaking
// ============================================================================

// Asset extensions with optimized loading
config.resolver.assetExts.push(
  'db', 'mp3', 'ttf', 'obj', 'png', 'jpg', 'webp', 'gif',
  'woff', 'woff2', 'otf', 'json5', 'lottie'
);

// Advanced transformer configuration
config.transformer = {
  ...config.transformer,
  // Enable SVG transformation
  babelTransformerPath: require.resolve('react-native-svg-transformer'),
  
  // Enable minification in development for testing
  minifierPath: 'metro-minify-terser',
  minifierConfig: {
    ecma: 8,
    keep_fnames: true,
    mangle: {
      keep_fnames: true,
    },
    compress: {
      drop_console: false, // Keep console in dev
      drop_debugger: true,
      pure_getters: true,
      unsafe: true,
      unsafe_comps: true,
      warnings: false,
    },
  },
  
  // Optimize imports and exports
  unstable_importBundleSupport: true,
  unstable_allowRequireContext: true,
  
  // Enable experimental features for better optimization
  experimentalImportSupport: true,
  inlineRequires: true,
};

// Enhanced resolver configuration
config.resolver = {
  ...config.resolver,
  
  // Optimize asset resolution
  assetExts: config.resolver.assetExts.filter((ext) => ext !== 'svg'),
  sourceExts: [...config.resolver.sourceExts, 'svg', 'jsx', 'json', 'ts', 'tsx'],
  
  // Platform-specific optimizations
  platforms: ['ios', 'android', 'native'],
  
  // Alias for faster resolution and smaller bundles
  alias: {
    // Optimize React Native Vector Icons
    'react-native-vector-icons/MaterialIcons': 'react-native-vector-icons/dist/MaterialIcons',
    'react-native-vector-icons/Ionicons': 'react-native-vector-icons/dist/Ionicons',
    
    // Optimize common libraries
    'lodash': 'lodash-es',
    
    // Tree-shake unused code
    '@react-native-community/netinfo': '@react-native-community/netinfo/lib/commonjs',
  },
  
  // Resolve extensions in optimal order
  resolverMainFields: ['react-native', 'browser', 'main'],
};

// Serializer configuration for bundle optimization
config.serializer = {
  ...config.serializer,
  
  // Advanced bundle splitting and optimization
  createModuleIdFactory: () => {
    const fileToIdMap = new Map();
    let nextId = 0;
    
    return (path) => {
      if (!fileToIdMap.has(path)) {
        fileToIdMap.set(path, nextId);
        nextId += 1;
      }
      return fileToIdMap.get(path);
    };
  },
  
  // Custom module filter for tree-shaking
  processModuleFilter: (module) => {
    // Exclude dev-only modules in production
    if (process.env.NODE_ENV === 'production') {
      // Remove debug and development tools
      if (module.path.includes('react-devtools')) return false;
      if (module.path.includes('flipper')) return false;
      if (module.path.includes('reactotron')) return false;
      
      // Remove unused testing utilities
      if (module.path.includes('__tests__')) return false;
      if (module.path.includes('.test.')) return false;
      if (module.path.includes('.spec.')) return false;
      
      // Remove unused platform code
      if (process.env.EXPO_PLATFORM === 'ios' && module.path.includes('.android.')) return false;
      if (process.env.EXPO_PLATFORM === 'android' && module.path.includes('.ios.')) return false;
    }
    
    return true;
  },
  
  // Optimize bundle output
  getModulesRunBeforeMainModule: () => {
    // Minimize startup modules
    return [
      require.resolve('react-native/Libraries/Core/InitializeCore'),
    ];
  },
  
  // Custom bundle optimization
  getTransformOptions: async () => ({
    transform: {
      experimentalImportSupport: true,
      inlineRequires: true,
      nonInlinedRequires: [
        // Keep these as separate modules for code splitting
        'react-native-svg',
        'react-native-fast-image',
        '@shopify/flash-list',
      ],
    },
  }),
};

// Production optimizations
if (process.env.NODE_ENV === 'production') {
  // Production-specific optimizations
  config.transformer.minifierConfig = {
    ...config.transformer.minifierConfig,
    compress: {
      ...config.transformer.minifierConfig.compress,
      drop_console: true, // Remove console logs in production
      drop_debugger: true,
      pure_funcs: ['console.info', 'console.debug', 'console.warn'],
    },
    mangle: {
      toplevel: true,
      safari10: true,
    },
  };
}

module.exports = config;