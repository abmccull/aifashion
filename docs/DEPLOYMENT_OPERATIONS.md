# Deployment and Operations Guide

This comprehensive guide covers all aspects of deploying, monitoring, and operating the Nano-Banana AI Fashion Try-On application in production environments.

## Table of Contents

### Infrastructure & Deployment
1. [Infrastructure Overview](#infrastructure-overview)
2. [Environment Setup](#environment-setup)
3. [Backend Deployment](#backend-deployment)
4. [Mobile App Deployment](#mobile-app-deployment)
5. [Database Management](#database-management)

### Operations & Monitoring
6. [Monitoring & Alerting](#monitoring--alerting)
7. [Logging Strategy](#logging-strategy)
8. [Performance Optimization](#performance-optimization)
9. [Backup & Recovery](#backup--recovery)

### Maintenance & Support
10. [Maintenance Procedures](#maintenance-procedures)
11. [Incident Response](#incident-response)
12. [Security Operations](#security-operations)
13. [Cost Optimization](#cost-optimization)

---

## Infrastructure Overview

### Architecture Components

```
Production Infrastructure Layout:

┌─────────────────────────────────────────────────────────────┐
│                        CDN (CloudFlare)                     │
└─────────────────────┬───────────────────────────────────────┘
                      │
┌─────────────────────┼───────────────────────────────────────┐
│              Load Balancer (DigitalOcean)                   │
└─────────────────────┬───────────────────────────────────────┘
                      │
        ┌─────────────┼─────────────┐
        │             │             │
   ┌────▼───┐    ┌────▼───┐    ┌────▼───┐
   │App     │    │App     │    │App     │
   │Server 1│    │Server 2│    │Server 3│
   │(Node.js│    │(Node.js│    │(Node.js│
   └────┬───┘    └────┬───┘    └────┬───┘
        │             │             │
        └─────────────┼─────────────┘
                      │
     ┌────────────────┼────────────────┐
     │                │                │
┌────▼───┐       ┌────▼───┐      ┌────▼───┐
│Supabase│       │Redis   │      │File    │
│Database│       │Cache   │      │Storage │
└────────┘       └────────┘      └────────┘
```

### Technology Stack

#### Production Infrastructure
```
Primary Services:
🌐 DigitalOcean App Platform (Backend hosting)
🗄️ Supabase (Database + Storage + Auth)
⚡ Redis Cloud (Caching + Queue management)
🔥 CloudFlare (CDN + Security)
📧 SendGrid (Email delivery)
📊 Sentry (Error tracking)
📈 DataDog (Monitoring + Logging)

Mobile Distribution:
🍎 Apple App Store (iOS distribution)
🤖 Google Play Store (Android distribution)
📱 TestFlight (iOS beta testing)
🧪 Google Play Internal Testing (Android beta)
```

#### Development/Staging Infrastructure
```
Staging Environment:
🌐 DigitalOcean Droplet (Single server)
🗄️ Supabase (Separate staging project)
⚡ Redis (Local instance)
📊 Sentry (Staging environment)
🔧 GitHub Actions (CI/CD)

Development Environment:
💻 Local development servers
🐳 Docker containers for services
🧪 Local database instances
📱 Expo Development Build
```

### Environment Strategy

```
Environment Hierarchy:
┌─────────────┐
│ Production  │ ← Live user traffic
├─────────────┤
│ Staging     │ ← Pre-production testing
├─────────────┤
│ Development │ ← Active development
└─────────────┘

Data Flow:
Development → Staging → Production
     ↓           ↓         ↓
Local Testing → QA → Live Users
```

---

## Environment Setup

### Production Environment Configuration

#### DigitalOcean App Platform Setup
```yaml
# .do/app.yaml - DigitalOcean App Spec
name: nano-banana-backend
services:
- name: api
  source_dir: /backend
  github:
    repo: your-org/nano-banana-app
    branch: main
    deploy_on_push: true
  run_command: npm start
  environment_slug: node-js
  instance_count: 3
  instance_size_slug: basic-xxs
  
  envs:
  - key: NODE_ENV
    value: production
  - key: PORT
    value: "8080"
  - key: DATABASE_URL
    value: ${supabase.DATABASE_URL}
    type: SECRET
  - key: SUPABASE_URL
    value: ${supabase.PROJECT_URL}
    type: SECRET
  - key: SUPABASE_SERVICE_KEY
    value: ${supabase.SERVICE_KEY}
    type: SECRET
  - key: JWT_SECRET
    value: ${jwt.SECRET}
    type: SECRET
  - key: GEMINI_API_KEY
    value: ${gemini.API_KEY}
    type: SECRET
  - key: REDIS_URL
    value: ${redis.CONNECTION_URL}
    type: SECRET
  - key: SENTRY_DSN
    value: ${sentry.DSN}
    type: SECRET

  health_check:
    http_path: /health
    initial_delay_seconds: 60
    period_seconds: 10
    timeout_seconds: 5
    success_threshold: 1
    failure_threshold: 3

domains:
- domain: api.nanobananafashion.com
  type: PRIMARY
```

#### Environment Variables Management
```bash
# Production Environment Variables Template

# Application Configuration
NODE_ENV=production
PORT=8080
API_VERSION=v1

# Database Configuration
DATABASE_URL=postgresql://username:password@host:port/database
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
SUPABASE_ANON_KEY=your-anon-key

# Authentication
JWT_SECRET=your-super-secure-jwt-secret-256-bit
JWT_EXPIRES_IN=1h
JWT_REFRESH_EXPIRES_IN=7d

# AI Services
GEMINI_API_KEY=your-gemini-api-key

# Cache & Queue
REDIS_URL=redis://username:password@host:port

# File Storage
STORAGE_BUCKET=production-nano-banana-storage

# External Services
SENTRY_DSN=https://your-sentry-dsn@sentry.io/project
SENDGRID_API_KEY=your-sendgrid-api-key

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Security
BCRYPT_ROUNDS=12
CORS_ORIGIN=https://app.nanobananafashion.com
```

### Staging Environment Setup

#### Staging Configuration
```yaml
# .do/staging.yaml - Staging App Spec
name: nano-banana-staging
services:
- name: api
  source_dir: /backend
  github:
    repo: your-org/nano-banana-app
    branch: develop
    deploy_on_push: true
  run_command: npm start
  environment_slug: node-js
  instance_count: 1
  instance_size_slug: basic-xxs
  
  envs:
  - key: NODE_ENV
    value: staging
  - key: DATABASE_URL
    value: ${staging.DATABASE_URL}
    type: SECRET

domains:
- domain: staging-api.nanobananafashion.com
  type: PRIMARY
```

#### Database Separation Strategy
```sql
-- Staging Database Setup
-- Use separate Supabase project for staging

-- Create staging-specific configurations
CREATE SCHEMA IF NOT EXISTS staging_config;

-- Staging-specific settings
INSERT INTO staging_config.settings (key, value) VALUES
  ('ai_processing_timeout', '30'),
  ('max_file_size_mb', '10'),
  ('rate_limit_per_hour', '50');

-- Test data seeding for staging
INSERT INTO users (email, first_name, last_name, is_active) VALUES
  ('staging-user@example.com', 'Test', 'User', true),
  ('premium-user@example.com', 'Premium', 'User', true);
```

---

## Backend Deployment

### CI/CD Pipeline

#### GitHub Actions Workflow
```yaml
# .github/workflows/deploy.yml
name: Deploy to Production

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:14
        env:
          POSTGRES_PASSWORD: postgres
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
      redis:
        image: redis:7
        options: >-
          --health-cmd "redis-cli ping"
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'npm'
        cache-dependency-path: backend/package-lock.json
    
    - name: Install dependencies
      run: cd backend && npm ci
    
    - name: Run linting
      run: cd backend && npm run lint
    
    - name: Run tests
      run: cd backend && npm run test:coverage
      env:
        NODE_ENV: test
        DATABASE_URL: postgresql://postgres:postgres@localhost:5432/test
        REDIS_URL: redis://localhost:6379
    
    - name: Upload coverage to Codecov
      uses: codecov/codecov-action@v3
      with:
        directory: backend/coverage

  security-scan:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    
    - name: Run Snyk to check for vulnerabilities
      uses: snyk/actions/node@master
      env:
        SNYK_TOKEN: ${{ secrets.SNYK_TOKEN }}
      with:
        args: --severity-threshold=high

  deploy-staging:
    needs: [test, security-scan]
    runs-on: ubuntu-latest
    if: github.event_name == 'pull_request'
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Deploy to DigitalOcean App Platform (Staging)
      uses: digitalocean/app_action@v1.1.5
      with:
        app_name: nano-banana-staging
        token: ${{ secrets.DIGITALOCEAN_ACCESS_TOKEN }}

  deploy-production:
    needs: [test, security-scan]
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Deploy to DigitalOcean App Platform (Production)
      uses: digitalocean/app_action@v1.1.5
      with:
        app_name: nano-banana-backend
        token: ${{ secrets.DIGITALOCEAN_ACCESS_TOKEN }}
    
    - name: Run post-deployment health check
      run: |
        sleep 60  # Wait for deployment
        curl -f https://api.nanobananafashion.com/health || exit 1
    
    - name: Notify Sentry of deployment
      run: |
        curl -X POST \
          https://sentry.io/api/0/organizations/nano-banana/releases/ \
          -H "Authorization: Bearer ${{ secrets.SENTRY_AUTH_TOKEN }}" \
          -H "Content-Type: application/json" \
          -d "{
            \"version\": \"$GITHUB_SHA\",
            \"projects\": [\"nano-banana-backend\"]
          }"
```

### Database Migrations

#### Migration Strategy
```javascript
// backend/src/scripts/migrate.js
const { createClient } = require('@supabase/supabase-js');
const fs = require('fs').promises;
const path = require('path');

class MigrationRunner {
  constructor(supabaseUrl, serviceKey) {
    this.supabase = createClient(supabaseUrl, serviceKey);
    this.migrationsPath = path.join(__dirname, '../migrations');
  }

  async runMigrations() {
    try {
      // Ensure migrations table exists
      await this.ensureMigrationsTable();
      
      // Get list of migration files
      const migrationFiles = await this.getMigrationFiles();
      
      // Get applied migrations from database
      const appliedMigrations = await this.getAppliedMigrations();
      
      // Run pending migrations
      for (const file of migrationFiles) {
        if (!appliedMigrations.includes(file)) {
          await this.runMigration(file);
        }
      }
      
      console.log('All migrations completed successfully');
    } catch (error) {
      console.error('Migration failed:', error);
      process.exit(1);
    }
  }

  async ensureMigrationsTable() {
    const { error } = await this.supabase.rpc('create_migrations_table');
    if (error && !error.message.includes('already exists')) {
      throw error;
    }
  }

  async getMigrationFiles() {
    const files = await fs.readdir(this.migrationsPath);
    return files
      .filter(file => file.endsWith('.sql'))
      .sort(); // Ensure chronological order
  }

  async getAppliedMigrations() {
    const { data, error } = await this.supabase
      .from('schema_migrations')
      .select('filename');
    
    if (error) throw error;
    return data.map(row => row.filename);
  }

  async runMigration(filename) {
    const filePath = path.join(this.migrationsPath, filename);
    const sql = await fs.readFile(filePath, 'utf8');
    
    console.log(`Running migration: ${filename}`);
    
    // Execute migration
    const { error } = await this.supabase.rpc('execute_sql', { 
      sql_query: sql 
    });
    
    if (error) {
      throw new Error(`Migration ${filename} failed: ${error.message}`);
    }
    
    // Record migration as applied
    await this.supabase
      .from('schema_migrations')
      .insert({ filename, applied_at: new Date().toISOString() });
    
    console.log(`Migration ${filename} completed`);
  }
}

// CLI execution
if (require.main === module) {
  const migrationRunner = new MigrationRunner(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_KEY
  );
  
  migrationRunner.runMigrations();
}

module.exports = MigrationRunner;
```

#### Production Migration Process
```bash
# Pre-deployment migration checklist

# 1. Backup database
npm run backup:create

# 2. Run migrations in staging
NODE_ENV=staging npm run migrate

# 3. Test application in staging
npm run test:integration:staging

# 4. Create production backup
NODE_ENV=production npm run backup:create

# 5. Run production migrations
NODE_ENV=production npm run migrate

# 6. Verify migration success
NODE_ENV=production npm run migrate:status

# 7. Run post-migration tests
NODE_ENV=production npm run test:smoke
```

### Zero-Downtime Deployment

#### Blue-Green Deployment Strategy
```yaml
# Blue-Green deployment configuration
apiVersion: apps/v1
kind: Deployment
metadata:
  name: nano-banana-backend-blue
spec:
  replicas: 3
  selector:
    matchLabels:
      app: nano-banana-backend
      version: blue
  template:
    metadata:
      labels:
        app: nano-banana-backend
        version: blue
    spec:
      containers:
      - name: backend
        image: nano-banana/backend:latest
        ports:
        - containerPort: 8080
        env:
        - name: NODE_ENV
          value: "production"
        readinessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 30
          periodSeconds: 5
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 60
          periodSeconds: 10
---
apiVersion: v1
kind: Service
metadata:
  name: nano-banana-backend-service
spec:
  selector:
    app: nano-banana-backend
    version: blue  # Switch between blue/green
  ports:
  - port: 80
    targetPort: 8080
  type: ClusterIP
```

#### Deployment Script
```bash
#!/bin/bash
# deploy.sh - Zero-downtime deployment script

set -e

CURRENT_VERSION=$(kubectl get service nano-banana-backend-service -o jsonpath='{.spec.selector.version}')
NEW_VERSION=$([ "$CURRENT_VERSION" = "blue" ] && echo "green" || echo "blue")

echo "Current version: $CURRENT_VERSION"
echo "Deploying to: $NEW_VERSION"

# Deploy new version
kubectl set image deployment/nano-banana-backend-$NEW_VERSION \
  backend=nano-banana/backend:$GITHUB_SHA

# Wait for rollout to complete
kubectl rollout status deployment/nano-banana-backend-$NEW_VERSION

# Run health checks
echo "Running health checks..."
kubectl get pods -l version=$NEW_VERSION

# Wait for all pods to be ready
kubectl wait --for=condition=ready pod -l version=$NEW_VERSION --timeout=300s

# Switch traffic to new version
kubectl patch service nano-banana-backend-service \
  -p "{\"spec\":{\"selector\":{\"version\":\"$NEW_VERSION\"}}}"

echo "Traffic switched to $NEW_VERSION"

# Wait a bit, then scale down old version
sleep 30
kubectl scale deployment nano-banana-backend-$CURRENT_VERSION --replicas=0

echo "Deployment completed successfully"
```

---

## Mobile App Deployment

### App Store Deployment

#### iOS App Store Process
```yaml
# eas.json - Expo Application Services configuration
{
  "cli": {
    "version": ">= 3.0.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "channel": "preview"
    },
    "production": {
      "channel": "production"
    }
  },
  "submit": {
    "production": {
      "ios": {
        "appleId": "your-apple-id@example.com",
        "ascAppId": "123456789",
        "appleTeamId": "YOUR_APPLE_TEAM_ID"
      },
      "android": {
        "serviceAccountKeyPath": "./google-service-account.json",
        "track": "production"
      }
    }
  }
}
```

#### iOS Deployment Workflow
```yaml
# .github/workflows/ios-deploy.yml
name: iOS Deployment

on:
  push:
    tags:
      - 'v*'

jobs:
  ios-build:
    runs-on: macos-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'npm'
        cache-dependency-path: mobile/package-lock.json
    
    - name: Setup Expo CLI
      run: npm install -g @expo/cli eas-cli
    
    - name: Install dependencies
      run: cd mobile && npm ci
    
    - name: Run tests
      run: cd mobile && npm test -- --coverage --watchAll=false
    
    - name: Build iOS app
      run: cd mobile && eas build --platform ios --profile production --no-wait
      env:
        EXPO_TOKEN: ${{ secrets.EXPO_TOKEN }}
    
    - name: Submit to App Store
      run: cd mobile && eas submit --platform ios
      env:
        EXPO_TOKEN: ${{ secrets.EXPO_TOKEN }}
        EXPO_APPLE_ID: ${{ secrets.EXPO_APPLE_ID }}
        EXPO_APPLE_APP_SPECIFIC_PASSWORD: ${{ secrets.EXPO_APPLE_APP_SPECIFIC_PASSWORD }}
```

#### Android Deployment Process
```yaml
# .github/workflows/android-deploy.yml
name: Android Deployment

on:
  push:
    tags:
      - 'v*'

jobs:
  android-build:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'npm'
        cache-dependency-path: mobile/package-lock.json
    
    - name: Setup Java
      uses: actions/setup-java@v3
      with:
        distribution: 'temurin'
        java-version: '11'
    
    - name: Setup Android SDK
      uses: android-actions/setup-android@v2
    
    - name: Install dependencies
      run: cd mobile && npm ci
    
    - name: Build Android APK
      run: cd mobile && eas build --platform android --profile production --no-wait
      env:
        EXPO_TOKEN: ${{ secrets.EXPO_TOKEN }}
    
    - name: Submit to Google Play
      run: cd mobile && eas submit --platform android
      env:
        EXPO_TOKEN: ${{ secrets.EXPO_TOKEN }}
        GOOGLE_SERVICE_ACCOUNT_KEY: ${{ secrets.GOOGLE_SERVICE_ACCOUNT_KEY }}
```

### Beta Testing Process

#### TestFlight (iOS) Setup
```javascript
// mobile/app.config.js - Beta configuration
export default {
  expo: {
    name: process.env.NODE_ENV === 'production' 
      ? "Nano-Banana Fashion" 
      : "Nano-Banana Fashion (Beta)",
    slug: "nano-banana-fashion",
    version: "1.0.0",
    buildNumber: process.env.BUILD_NUMBER || "1",
    
    ios: {
      bundleIdentifier: process.env.NODE_ENV === 'production' 
        ? "com.nanobana.fashion"
        : "com.nanobana.fashion.beta"
    },
    
    updates: {
      url: "https://u.expo.dev/your-project-id",
      requestHeaders: {
        "expo-channel-name": process.env.EXPO_CHANNEL || "main"
      }
    },
    
    extra: {
      eas: {
        projectId: "your-expo-project-id"
      },
      apiUrl: process.env.NODE_ENV === 'production' 
        ? "https://api.nanobananafashion.com"
        : "https://staging-api.nanobananafashion.com"
    }
  }
};
```

#### Beta Testing Workflow
```bash
# Beta release process

# 1. Create release branch
git checkout -b release/v1.2.0
git push -u origin release/v1.2.0

# 2. Build beta version
cd mobile
eas build --platform all --profile preview

# 3. Submit to beta channels
eas submit --platform ios --profile preview  # TestFlight
eas submit --platform android --profile preview  # Play Console Internal Testing

# 4. Update beta testers
# Send notifications to beta testing group

# 5. Monitor crash reports and feedback
# Check Sentry, App Store Connect, Play Console

# 6. Fix critical issues and re-release if needed
git checkout release/v1.2.0
# Make fixes
eas build --platform all --profile preview

# 7. Graduate to production when stable
git checkout main
git merge release/v1.2.0
git tag v1.2.0
git push origin main --tags
```

---

## Database Management

### Backup Strategy

#### Automated Backup System
```javascript
// backend/src/scripts/backup.js
const { createClient } = require('@supabase/supabase-js');
const AWS = require('aws-sdk');
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

class BackupManager {
  constructor() {
    this.supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY
    );
    
    this.s3 = new AWS.S3({
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      region: process.env.AWS_REGION
    });
  }

  async createDatabaseBackup() {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFileName = `backup-${timestamp}.sql`;
    
    console.log(`Creating database backup: ${backupFileName}`);
    
    try {
      // Create database dump
      const dumpCommand = `pg_dump "${process.env.DATABASE_URL}" > ${backupFileName}`;
      await execAsync(dumpCommand);
      
      // Compress backup
      const compressCommand = `gzip ${backupFileName}`;
      await execAsync(compressCommand);
      const compressedFileName = `${backupFileName}.gz`;
      
      // Upload to S3
      const fileContent = require('fs').readFileSync(compressedFileName);
      await this.s3.upload({
        Bucket: process.env.BACKUP_BUCKET,
        Key: `database-backups/${compressedFileName}`,
        Body: fileContent,
        ServerSideEncryption: 'AES256'
      }).promise();
      
      // Clean up local files
      await execAsync(`rm ${compressedFileName}`);
      
      // Record backup in database
      await this.supabase
        .from('backup_logs')
        .insert({
          backup_type: 'database',
          filename: compressedFileName,
          s3_key: `database-backups/${compressedFileName}`,
          created_at: new Date().toISOString(),
          status: 'completed'
        });
      
      console.log(`Backup completed: ${compressedFileName}`);
      return compressedFileName;
    } catch (error) {
      console.error('Backup failed:', error);
      
      await this.supabase
        .from('backup_logs')
        .insert({
          backup_type: 'database',
          filename: backupFileName,
          created_at: new Date().toISOString(),
          status: 'failed',
          error_message: error.message
        });
      
      throw error;
    }
  }

  async createStorageBackup() {
    console.log('Creating storage backup...');
    
    try {
      // List all storage buckets
      const { data: buckets, error } = await this.supabase.storage.listBuckets();
      if (error) throw error;
      
      for (const bucket of buckets) {
        await this.backupBucket(bucket.name);
      }
      
      console.log('Storage backup completed');
    } catch (error) {
      console.error('Storage backup failed:', error);
      throw error;
    }
  }

  async backupBucket(bucketName) {
    const { data: files, error } = await this.supabase.storage
      .from(bucketName)
      .list();
    
    if (error) throw error;
    
    for (const file of files) {
      if (file.name) {
        await this.backupFile(bucketName, file.name);
      }
    }
  }

  async backupFile(bucketName, fileName) {
    try {
      const { data, error } = await this.supabase.storage
        .from(bucketName)
        .download(fileName);
      
      if (error) throw error;
      
      const timestamp = new Date().toISOString().split('T')[0];
      const backupKey = `storage-backups/${timestamp}/${bucketName}/${fileName}`;
      
      await this.s3.upload({
        Bucket: process.env.BACKUP_BUCKET,
        Key: backupKey,
        Body: data,
        ServerSideEncryption: 'AES256'
      }).promise();
      
    } catch (error) {
      console.error(`Failed to backup file ${bucketName}/${fileName}:`, error);
    }
  }

  async cleanupOldBackups() {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 30); // Keep 30 days
    
    const params = {
      Bucket: process.env.BACKUP_BUCKET,
      Prefix: 'database-backups/'
    };
    
    const objects = await this.s3.listObjectsV2(params).promise();
    
    for (const object of objects.Contents) {
      if (object.LastModified < cutoffDate) {
        await this.s3.deleteObject({
          Bucket: process.env.BACKUP_BUCKET,
          Key: object.Key
        }).promise();
        
        console.log(`Deleted old backup: ${object.Key}`);
      }
    }
  }
}

// CLI usage
if (require.main === module) {
  const backupManager = new BackupManager();
  
  const command = process.argv[2];
  switch (command) {
    case 'database':
      backupManager.createDatabaseBackup();
      break;
    case 'storage':
      backupManager.createStorageBackup();
      break;
    case 'cleanup':
      backupManager.cleanupOldBackups();
      break;
    default:
      console.log('Usage: node backup.js [database|storage|cleanup]');
  }
}

module.exports = BackupManager;
```

#### Backup Scheduling
```yaml
# .github/workflows/backup.yml
name: Automated Backup

on:
  schedule:
    # Run daily at 2 AM UTC
    - cron: '0 2 * * *'
  workflow_dispatch: # Manual trigger

jobs:
  backup:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
    
    - name: Install PostgreSQL client
      run: sudo apt-get install postgresql-client
    
    - name: Create database backup
      run: node backend/src/scripts/backup.js database
      env:
        DATABASE_URL: ${{ secrets.DATABASE_URL }}
        AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
        AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
        AWS_REGION: ${{ secrets.AWS_REGION }}
        BACKUP_BUCKET: ${{ secrets.BACKUP_BUCKET }}
        SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
        SUPABASE_SERVICE_KEY: ${{ secrets.SUPABASE_SERVICE_KEY }}
    
    - name: Create storage backup
      run: node backend/src/scripts/backup.js storage
      env:
        # Same environment variables
    
    - name: Cleanup old backups
      run: node backend/src/scripts/backup.js cleanup
      env:
        # Same environment variables
    
    - name: Notify on failure
      if: failure()
      run: |
        curl -X POST -H 'Content-type: application/json' \
          --data '{"text":"🚨 Backup failed for Nano-Banana production database"}' \
          ${{ secrets.SLACK_WEBHOOK_URL }}
```

### Database Scaling

#### Read Replicas Configuration
```sql
-- Set up read replicas for better performance
-- This would be configured in Supabase dashboard

-- Create read-only user for replicas
CREATE ROLE readonly_user WITH LOGIN PASSWORD 'secure_password';

-- Grant read permissions
GRANT CONNECT ON DATABASE nanobana_production TO readonly_user;
GRANT USAGE ON SCHEMA public TO readonly_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly_user;

-- Grant permissions on future tables
ALTER DEFAULT PRIVILEGES IN SCHEMA public 
GRANT SELECT ON TABLES TO readonly_user;
```

#### Connection Pooling
```javascript
// backend/src/config/database.js
const { Pool } = require('pg');

// Production database pool configuration
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20, // Maximum number of connections
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  
  // SSL configuration for production
  ssl: process.env.NODE_ENV === 'production' ? {
    rejectUnauthorized: false
  } : false
});

// Read replica pool for read-heavy operations
const readPool = new Pool({
  connectionString: process.env.READ_REPLICA_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  ssl: process.env.NODE_ENV === 'production' ? {
    rejectUnauthorized: false
  } : false
});

// Connection health monitoring
pool.on('connect', (client) => {
  console.log('Database connection established');
});

pool.on('error', (err) => {
  console.error('Database pool error:', err);
  // Send alert to monitoring system
});

module.exports = {
  pool,
  readPool,
  
  // Query wrapper with automatic read/write routing
  async query(text, params, useReadReplica = false) {
    const client = useReadReplica ? readPool : pool;
    const start = Date.now();
    
    try {
      const result = await client.query(text, params);
      const duration = Date.now() - start;
      
      console.log('Executed query', {
        text: text.substring(0, 100),
        duration,
        rows: result.rowCount,
        replica: useReadReplica
      });
      
      return result;
    } catch (error) {
      console.error('Query error:', error);
      throw error;
    }
  }
};
```

---

## Monitoring & Alerting

### Application Performance Monitoring

#### Sentry Integration
```javascript
// backend/src/config/monitoring.js
const Sentry = require('@sentry/node');
const { ProfilingIntegration } = require('@sentry/profiling-node');

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  
  integrations: [
    new ProfilingIntegration(),
    new Sentry.Integrations.Http({ tracing: true }),
    new Sentry.Integrations.Express({ app }),
  ],
  
  // Performance monitoring
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  profilesSampleRate: 0.1,
  
  // Release tracking
  release: process.env.GITHUB_SHA,
  
  beforeSend(event) {
    // Filter out noisy errors
    if (event.exception) {
      const error = event.exception.values[0];
      if (error.type === 'ValidationError' && 
          error.value.includes('Invalid email format')) {
        return null; // Don't send to Sentry
      }
    }
    return event;
  }
});

module.exports = Sentry;
```

#### DataDog Monitoring
```javascript
// backend/src/config/datadog.js
const StatsD = require('node-statsd');
const tracer = require('dd-trace');

// Initialize DataDog tracer
tracer.init({
  service: 'nano-banana-backend',
  env: process.env.NODE_ENV,
  version: process.env.GITHUB_SHA,
  logInjection: true,
  runtimeMetrics: true
});

// StatsD client for custom metrics
const dogstatsd = new StatsD({
  host: process.env.DD_AGENT_HOST || 'localhost',
  port: 8125,
  prefix: 'nanobana.'
});

// Custom metrics helpers
const metrics = {
  // Increment counters
  increment: (metric, tags = {}) => {
    const tagString = Object.entries(tags)
      .map(([key, value]) => `${key}:${value}`)
      .join(',');
    dogstatsd.increment(metric, 1, tagString);
  },
  
  // Record timing
  timing: (metric, duration, tags = {}) => {
    const tagString = Object.entries(tags)
      .map(([key, value]) => `${key}:${value}`)
      .join(',');
    dogstatsd.timing(metric, duration, tagString);
  },
  
  // Record gauge values
  gauge: (metric, value, tags = {}) => {
    const tagString = Object.entries(tags)
      .map(([key, value]) => `${key}:${value}`)
      .join(',');
    dogstatsd.gauge(metric, value, tagString);
  }
};

// Middleware for automatic request tracking
const requestTracking = (req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    
    metrics.increment('requests.total', {
      method: req.method,
      status: res.statusCode,
      endpoint: req.route?.path || 'unknown'
    });
    
    metrics.timing('requests.duration', duration, {
      method: req.method,
      endpoint: req.route?.path || 'unknown'
    });
  });
  
  next();
};

module.exports = {
  tracer,
  dogstatsd,
  metrics,
  requestTracking
};
```

### Custom Health Checks

#### Comprehensive Health Check Endpoint
```javascript
// backend/src/routes/health.js
const express = require('express');
const { createClient } = require('@supabase/supabase-js');
const Redis = require('ioredis');
const axios = require('axios');
const { metrics } = require('../config/datadog');

const router = express.Router();

class HealthChecker {
  constructor() {
    this.supabase = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_SERVICE_KEY
    );
    
    this.redis = new Redis(process.env.REDIS_URL);
    this.checks = [];
  }

  async checkDatabase() {
    try {
      const start = Date.now();
      const { data, error } = await this.supabase
        .from('users')
        .select('count(*)')
        .limit(1);
      
      const duration = Date.now() - start;
      metrics.timing('health.database.response_time', duration);
      
      if (error) throw error;
      
      return {
        status: 'healthy',
        responseTime: duration,
        details: 'Database connection successful'
      };
    } catch (error) {
      metrics.increment('health.database.errors');
      return {
        status: 'unhealthy',
        error: error.message,
        details: 'Database connection failed'
      };
    }
  }

  async checkRedis() {
    try {
      const start = Date.now();
      const testKey = 'health_check_' + Date.now();
      
      await this.redis.set(testKey, 'test', 'EX', 10);
      const result = await this.redis.get(testKey);
      await this.redis.del(testKey);
      
      const duration = Date.now() - start;
      metrics.timing('health.redis.response_time', duration);
      
      if (result !== 'test') {
        throw new Error('Redis test failed');
      }
      
      return {
        status: 'healthy',
        responseTime: duration,
        details: 'Redis connection successful'
      };
    } catch (error) {
      metrics.increment('health.redis.errors');
      return {
        status: 'unhealthy',
        error: error.message,
        details: 'Redis connection failed'
      };
    }
  }

  async checkGeminiAPI() {
    try {
      const start = Date.now();
      
      // Simple API health check (without actual AI call)
      const response = await axios.get(
        'https://generativelanguage.googleapis.com/v1beta/models',
        {
          headers: {
            'Authorization': `Bearer ${process.env.GEMINI_API_KEY}`
          },
          timeout: 5000
        }
      );
      
      const duration = Date.now() - start;
      metrics.timing('health.gemini.response_time', duration);
      
      return {
        status: 'healthy',
        responseTime: duration,
        details: 'Gemini API accessible'
      };
    } catch (error) {
      metrics.increment('health.gemini.errors');
      return {
        status: 'unhealthy',
        error: error.message,
        details: 'Gemini API check failed'
      };
    }
  }

  async checkStorage() {
    try {
      const start = Date.now();
      
      // Test storage access
      const { data, error } = await this.supabase.storage
        .from('renders')
        .list('', { limit: 1 });
      
      const duration = Date.now() - start;
      metrics.timing('health.storage.response_time', duration);
      
      if (error) throw error;
      
      return {
        status: 'healthy',
        responseTime: duration,
        details: 'Storage access successful'
      };
    } catch (error) {
      metrics.increment('health.storage.errors');
      return {
        status: 'unhealthy',
        error: error.message,
        details: 'Storage access failed'
      };
    }
  }

  async runAllChecks() {
    const checks = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkGeminiAPI(),
      this.checkStorage()
    ]);

    const results = {
      database: checks[0],
      redis: checks[1],
      gemini: checks[2],
      storage: checks[3]
    };

    const overallStatus = Object.values(results).every(
      check => check.status === 'healthy'
    ) ? 'healthy' : 'degraded';

    metrics.gauge('health.overall_status', overallStatus === 'healthy' ? 1 : 0);

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      version: process.env.GITHUB_SHA || 'development',
      uptime: process.uptime(),
      services: results
    };
  }
}

const healthChecker = new HealthChecker();

// Main health check endpoint
router.get('/', async (req, res) => {
  try {
    const health = await healthChecker.runAllChecks();
    
    const statusCode = health.status === 'healthy' ? 200 : 503;
    res.status(statusCode).json(health);
  } catch (error) {
    res.status(503).json({
      status: 'error',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Readiness probe (for Kubernetes)
router.get('/ready', async (req, res) => {
  try {
    const dbCheck = await healthChecker.checkDatabase();
    
    if (dbCheck.status === 'healthy') {
      res.status(200).json({ status: 'ready' });
    } else {
      res.status(503).json({ status: 'not ready', reason: dbCheck.error });
    }
  } catch (error) {
    res.status(503).json({ status: 'error', error: error.message });
  }
});

// Liveness probe (for Kubernetes)
router.get('/live', (req, res) => {
  res.status(200).json({
    status: 'alive',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

module.exports = router;
```

### Alerting Configuration

#### Alert Rules
```yaml
# alerting/rules.yml - Prometheus/DataDog alert rules
groups:
- name: nano-banana-backend
  rules:
  
  # High error rate
  - alert: HighErrorRate
    expr: rate(nanobana_requests_total{status=~"5.."}[5m]) > 0.1
    for: 2m
    labels:
      severity: critical
    annotations:
      summary: "High error rate detected"
      description: "Error rate is {{ $value }} errors per second"
  
  # High response time
  - alert: HighResponseTime
    expr: nanobana_requests_duration_p95 > 2000
    for: 5m
    labels:
      severity: warning
    annotations:
      summary: "High response time detected"
      description: "95th percentile response time is {{ $value }}ms"
  
  # Database connection issues
  - alert: DatabaseConnectionFailure
    expr: nanobana_health_database_status != 1
    for: 1m
    labels:
      severity: critical
    annotations:
      summary: "Database connection failure"
      description: "Unable to connect to database"
  
  # AI service degradation
  - alert: GeminiAPIFailure
    expr: nanobana_health_gemini_status != 1
    for: 3m
    labels:
      severity: warning
    annotations:
      summary: "Gemini API issues detected"
      description: "AI service is experiencing issues"
  
  # Queue backup
  - alert: QueueBacklog
    expr: nanobana_queue_waiting_jobs > 100
    for: 5m
    labels:
      severity: warning
    annotations:
      summary: "Job queue backlog detected"
      description: "{{ $value }} jobs waiting in queue"
```

#### Notification Channels
```javascript
// backend/src/services/alerting.js
const axios = require('axios');

class AlertingService {
  constructor() {
    this.slackWebhook = process.env.SLACK_WEBHOOK_URL;
    this.emailService = require('./emailService');
    this.pagerDutyKey = process.env.PAGERDUTY_INTEGRATION_KEY;
  }

  async sendAlert(alert) {
    const { severity, message, details } = alert;
    
    try {
      // Always send to Slack
      await this.sendSlackAlert(alert);
      
      // Send email for warnings and above
      if (['warning', 'critical'].includes(severity)) {
        await this.sendEmailAlert(alert);
      }
      
      // Page for critical alerts
      if (severity === 'critical') {
        await this.sendPagerDutyAlert(alert);
      }
    } catch (error) {
      console.error('Failed to send alert:', error);
    }
  }

  async sendSlackAlert(alert) {
    const emoji = {
      info: ':information_source:',
      warning: ':warning:',
      critical: ':rotating_light:'
    };

    const color = {
      info: '#36a64f',
      warning: '#ff9500',
      critical: '#ff0000'
    };

    const payload = {
      text: `${emoji[alert.severity]} ${alert.message}`,
      attachments: [{
        color: color[alert.severity],
        fields: [
          {
            title: 'Severity',
            value: alert.severity.toUpperCase(),
            short: true
          },
          {
            title: 'Service',
            value: 'Nano-Banana Backend',
            short: true
          },
          {
            title: 'Details',
            value: alert.details || 'No additional details',
            short: false
          },
          {
            title: 'Timestamp',
            value: new Date().toISOString(),
            short: true
          }
        ]
      }]
    };

    await axios.post(this.slackWebhook, payload);
  }

  async sendEmailAlert(alert) {
    const subject = `[${alert.severity.toUpperCase()}] Nano-Banana Alert: ${alert.message}`;
    const body = `
      <h2>Nano-Banana System Alert</h2>
      <p><strong>Severity:</strong> ${alert.severity}</p>
      <p><strong>Message:</strong> ${alert.message}</p>
      <p><strong>Details:</strong> ${alert.details || 'No additional details'}</p>
      <p><strong>Timestamp:</strong> ${new Date().toISOString()}</p>
      
      <hr>
      <p>This is an automated alert from the Nano-Banana monitoring system.</p>
    `;

    await this.emailService.sendEmail({
      to: process.env.ALERT_EMAIL_RECIPIENTS.split(','),
      subject,
      html: body
    });
  }

  async sendPagerDutyAlert(alert) {
    const payload = {
      routing_key: this.pagerDutyKey,
      event_action: 'trigger',
      dedup_key: `nanobana-${alert.type}-${Date.now()}`,
      payload: {
        summary: alert.message,
        severity: alert.severity,
        source: 'Nano-Banana Backend',
        timestamp: new Date().toISOString(),
        custom_details: {
          details: alert.details,
          environment: process.env.NODE_ENV
        }
      }
    };

    await axios.post('https://events.pagerduty.com/v2/enqueue', payload);
  }

  // Convenience methods for common alerts
  async systemDown(details) {
    await this.sendAlert({
      severity: 'critical',
      type: 'system_down',
      message: 'System is down or unresponsive',
      details
    });
  }

  async highErrorRate(rate, details) {
    await this.sendAlert({
      severity: 'critical',
      type: 'high_error_rate',
      message: `High error rate detected: ${rate}%`,
      details
    });
  }

  async queueBacklog(count) {
    await this.sendAlert({
      severity: 'warning',
      type: 'queue_backlog',
      message: `Queue backlog detected: ${count} pending jobs`,
      details: 'Processing queue may be overwhelmed'
    });
  }
}

module.exports = new AlertingService();
```

---

This comprehensive deployment and operations guide provides everything needed to successfully deploy and maintain the Nano-Banana Fashion app in production. The documentation covers infrastructure setup, deployment processes, monitoring strategies, and operational procedures to ensure high availability and performance.