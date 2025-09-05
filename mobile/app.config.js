const path = require('path');

// Load environment variables based on NODE_ENV
const getEnvPath = () => {
  const env = process.env.NODE_ENV || 'development';
  const envFile = path.resolve(__dirname, '..', `.env.${env}`);
  
  // Try to load environment specific file first
  try {
    require('dotenv').config({ path: envFile });
  } catch (error) {
    console.warn(`Could not load ${envFile}, falling back to .env.development`);
    // Fall back to development environment
    require('dotenv').config({ path: path.resolve(__dirname, '..', '.env.development') });
  }
};

// Load environment variables
getEnvPath();

// Validate required environment variables
const requiredEnvVars = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY'
];

for (const envVar of requiredEnvVars) {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
}

export default {
  expo: {
    name: process.env.APP_NAME || "Nano-Banana",
    slug: "nano-banana",
    version: process.env.APP_VERSION || "1.0.0",
    orientation: "portrait",
    icon: "./assets/icons/icon.png",
    userInterfaceStyle: "automatic",
    splash: {
      image: "./assets/images/splash.png",
      resizeMode: "contain",
      backgroundColor: "#FFD700"
    },
    assetBundlePatterns: [
      "**/*"
    ],
    ios: {
      supportsTablet: true,
      bundleIdentifier: process.env.IOS_BUNDLE_ID || "com.nanobana.app",
      buildNumber: process.env.IOS_BUILD_NUMBER || "1",
      infoPlist: {
        NSCameraUsageDescription: "Nano-Banana needs access to your camera to analyze banana ripeness.",
        NSPhotoLibraryUsageDescription: "Nano-Banana needs access to your photo library to select and save banana analysis results.",
        NSPhotoLibraryAddUsageDescription: "Nano-Banana needs permission to save analysis results to your photo library."
      },
      config: {
        usesNonExemptEncryption: false
      }
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/icons/adaptive-icon.png",
        backgroundColor: "#FFD700"
      },
      package: process.env.ANDROID_PACKAGE || "com.nanobana.app",
      versionCode: parseInt(process.env.ANDROID_VERSION_CODE || "1"),
      permissions: [
        "CAMERA",
        "READ_EXTERNAL_STORAGE",
        "WRITE_EXTERNAL_STORAGE",
        "INTERNET",
        "ACCESS_NETWORK_STATE"
      ]
    },
    web: {
      favicon: "./assets/icons/favicon.png",
      bundler: "metro"
    },
    plugins: [
      "expo-dev-client",
      [
        "expo-camera",
        {
          cameraPermission: "Allow Nano-Banana to access your camera to analyze banana ripeness."
        }
      ],
      [
        "expo-media-library",
        {
          photosPermission: "Allow Nano-Banana to access your photos for banana analysis.",
          savePhotosPermission: "Allow Nano-Banana to save analysis results to your photo library.",
          isAccessMediaLocationEnabled: true
        }
      ],
      [
        "expo-image-picker",
        {
          photosPermission: "Allow Nano-Banana to access your photos to select images for analysis."
        }
      ]
    ],
    scheme: "nano-banana",
    extra: {
      // Supabase Configuration
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
      
      // API Configuration
      API_BASE_URL: process.env.API_BASE_URL || "http://localhost:3000/api/v1",
      API_TIMEOUT: parseInt(process.env.API_TIMEOUT || "30000"),
      
      // App Configuration
      APP_NAME: process.env.APP_NAME || "Nano-Banana",
      APP_VERSION: process.env.APP_VERSION || "1.0.0",
      NODE_ENV: process.env.NODE_ENV || "development",
      
      // Feature Flags
      DEBUG_MODE: process.env.DEBUG_MODE === "true",
      MOCK_PAYMENTS: process.env.MOCK_PAYMENTS === "true",
      ANALYTICS_ENABLED: process.env.ANALYTICS_ENABLED === "true",
      
      // EAS Project ID (from environment or default)
      eas: {
        projectId: process.env.EAS_PROJECT_ID || "your-eas-project-id"
      }
    },
    owner: process.env.EXPO_OWNER || "nanobana",
    privacy: "unlisted",
    platforms: ["ios", "android", "web"],
    
    // Development configuration
    ...(process.env.NODE_ENV === 'development' && {
      developmentClient: {
        silentLaunch: true
      }
    })
  }
};