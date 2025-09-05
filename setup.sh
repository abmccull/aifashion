#!/bin/bash

# Nano-Banana App Setup Script
# This script installs all dependencies and sets up the development environment

set -e  # Exit on error

echo "🍌 Nano-Banana App Setup"
echo "========================"
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

# Check Node.js version
echo "Checking Node.js version..."
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    print_error "Node.js 18+ is required. Current version: $(node -v)"
    exit 1
fi
print_status "Node.js $(node -v) detected"

# Check npm version
echo "Checking npm version..."
NPM_VERSION=$(npm -v | cut -d'.' -f1)
if [ "$NPM_VERSION" -lt 8 ]; then
    print_warning "npm 8+ is recommended. Current version: $(npm -v)"
fi
print_status "npm $(npm -v) detected"

# Install mobile dependencies
echo ""
echo "Installing mobile app dependencies..."
cd mobile

# Clean install to avoid conflicts
rm -rf node_modules package-lock.json
npm install --legacy-peer-deps

if [ $? -eq 0 ]; then
    print_status "Mobile dependencies installed successfully"
else
    print_error "Failed to install mobile dependencies"
    exit 1
fi

cd ..

# Install backend dependencies
echo ""
echo "Installing backend dependencies..."
cd backend

# Clean install to avoid conflicts
rm -rf node_modules package-lock.json
npm install

if [ $? -eq 0 ]; then
    print_status "Backend dependencies installed successfully"
else
    print_error "Failed to install backend dependencies"
    exit 1
fi

cd ..

# Create .env files from examples
echo ""
echo "Setting up environment files..."

# Mobile .env
if [ ! -f mobile/.env ]; then
    cat > mobile/.env << EOF
# Supabase Configuration
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url_here
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key_here

# API Configuration
EXPO_PUBLIC_API_URL=http://localhost:3000

# Environment
EXPO_PUBLIC_ENV=development
EOF
    print_status "Created mobile/.env file"
else
    print_warning "mobile/.env already exists, skipping"
fi

# Backend .env
if [ ! -f backend/.env ]; then
    cat > backend/.env << EOF
# Server Configuration
NODE_ENV=development
PORT=3000
HOST=localhost

# Supabase Configuration
SUPABASE_URL=your_supabase_url_here
SUPABASE_SERVICE_KEY=your_supabase_service_key_here

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Gemini API
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-pro-vision

# JWT Configuration
JWT_SECRET=your_jwt_secret_here
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# Payment Configuration
APPLE_SHARED_SECRET=your_apple_shared_secret_here
GOOGLE_PLAY_PACKAGE_NAME=com.nanobanana.app

# Monitoring
SENTRY_DSN=your_sentry_dsn_here

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
EOF
    print_status "Created backend/.env file"
else
    print_warning "backend/.env already exists, skipping"
fi

# Create Supabase config
if [ ! -f supabase/config.toml ]; then
    mkdir -p supabase
    cat > supabase/config.toml << EOF
# Supabase Local Development Configuration

[project]
id = "nano-banana-local"

[api]
port = 54321
schemas = ["public", "storage", "auth"]

[db]
port = 54322
major_version = 15

[studio]
port = 54323

[storage]
file_size_limit = "50MiB"

[auth]
site_url = "http://localhost:3000"
additional_redirect_urls = ["http://localhost:19006"]
jwt_expiry = 3600
enable_signup = true

[auth.email]
enable_signup = true
double_confirm_changes = false
enable_confirmations = true

[auth.external.apple]
enabled = true
client_id = ""
secret = ""

[auth.external.google]
enabled = true
client_id = ""
secret = ""
EOF
    print_status "Created supabase/config.toml file"
else
    print_warning "supabase/config.toml already exists, skipping"
fi

echo ""
echo "================================"
echo "🎉 Setup completed successfully!"
echo "================================"
echo ""
echo "Next steps:"
echo "1. Update the .env files with your actual credentials"
echo "2. Set up your Supabase project at https://supabase.com"
echo "3. Run the database migrations in Supabase"
echo "4. Start the development servers:"
echo "   - Mobile: cd mobile && npm start"
echo "   - Backend: cd backend && npm run dev"
echo ""
echo "For more information, see the README.md file"
echo ""
print_warning "Remember to never commit .env files to version control!"