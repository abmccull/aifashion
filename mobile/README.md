# Nano-Banana Mobile App

AI-powered banana ripeness detection iOS mobile application built with React Native and Expo.

## 🍌 Overview

Nano-Banana uses advanced AI computer vision to analyze banana ripeness through your phone's camera, providing instant feedback on optimal eating times and storage recommendations.

## 🚀 Quick Start

### Prerequisites

- Node.js (v18 or later)
- npm or yarn
- Expo CLI (`npm install -g expo-cli`)
- iOS Simulator (for iOS development)
- Xcode (for iOS builds)

### Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start the development server:**
   ```bash
   npm start
   ```

3. **Run on iOS:**
   ```bash
   npm run ios
   ```

## 📱 Features

### Core Features
- **Camera-based scanning:** Point and shoot banana analysis
- **AI ripeness detection:** Advanced computer vision analysis
- **Ripeness scoring:** 1-10 scale with detailed insights
- **Timeline predictions:** Days to optimal ripeness
- **Storage recommendations:** Personalized advice for banana care

### Premium Features
- **Unlimited scans:** No monthly limits
- **Advanced analytics:** Detailed ripeness tracking
- **History export:** Save and share analysis data
- **Ripeness alerts:** Get notified when bananas reach peak ripeness
- **Priority support:** Direct access to our team

## 🏗️ Project Structure

```
mobile/
├── src/
│   ├── components/          # Reusable UI components
│   ├── screens/            # Screen components
│   │   ├── HomeScreen.tsx
│   │   ├── CameraScreen.tsx
│   │   ├── PreviewScreen.tsx
│   │   ├── PaywallScreen.tsx
│   │   └── SettingsScreen.tsx
│   ├── navigation/         # Navigation configuration
│   ├── services/           # API and external services
│   │   ├── supabase.ts    # Database client
│   │   └── auth.ts        # Authentication service
│   ├── hooks/             # Custom React hooks
│   ├── utils/             # Utility functions
│   ├── types/             # TypeScript type definitions
│   └── constants/         # App constants and theme
├── assets/                # Images, fonts, icons
├── App.tsx               # Main app entry point
├── app.json              # Expo configuration
├── package.json          # Dependencies
└── tsconfig.json         # TypeScript configuration
```

## 🛠️ Tech Stack

### Frontend
- **React Native** - Cross-platform mobile development
- **Expo** - Development platform and toolchain
- **TypeScript** - Type-safe JavaScript
- **React Navigation** - Screen navigation

### Backend Integration
- **Supabase** - Backend-as-a-Service
- **PostgreSQL** - Database
- **Real-time subscriptions** - Live data updates

### AI/ML
- **Custom vision model** - Banana ripeness detection
- **TensorFlow Lite** - On-device inference (future)
- **Cloud inference** - Server-side processing

### Development Tools
- **ESLint** - Code linting
- **Prettier** - Code formatting
- **Jest** - Testing framework
- **Metro** - JavaScript bundler

## 🧪 Testing

Run the test suite:
```bash
npm test
```

Run tests with coverage:
```bash
npm run test:coverage
```

Watch mode for development:
```bash
npm run test:watch
```

## 📝 Scripts

- `npm start` - Start Expo development server
- `npm run ios` - Run on iOS simulator
- `npm run android` - Run on Android emulator
- `npm run web` - Run web version
- `npm run build:ios` - Build for iOS
- `npm run build:android` - Build for Android
- `npm run lint` - Run ESLint
- `npm run lint:fix` - Fix ESLint errors
- `npm run format` - Format code with Prettier
- `npm run type-check` - Run TypeScript checks

## 🔧 Configuration

### Environment Variables

Create a `.env` file in the root directory:

```env
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
EXPO_PUBLIC_API_BASE_URL=your_api_base_url
```

### Supabase Setup

1. Create a new Supabase project
2. Update the Supabase URL and anon key in `src/services/supabase.ts`
3. Run the database migrations (see backend documentation)

## 📦 Building for Production

### iOS Build
```bash
npm run build:ios
```

### Android Build
```bash
npm run build:android
```

## 🚀 Deployment

### App Store (iOS)
1. Build the app using EAS Build
2. Submit to App Store Connect
3. Follow Apple's review process

### Google Play (Android)
1. Build the Android app bundle
2. Upload to Google Play Console
3. Follow Google's review process

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Run tests and linting
5. Commit your changes (`git commit -m 'Add amazing feature'`)
6. Push to the branch (`git push origin feature/amazing-feature`)
7. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙋‍♂️ Support

- **Email:** support@nanobana.com
- **Documentation:** [docs.nanobana.com](https://docs.nanobana.com)
- **Issues:** [GitHub Issues](https://github.com/nanobana/mobile/issues)

## 🍌 Made with love for banana enthusiasts worldwide!