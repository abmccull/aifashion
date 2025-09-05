# Nano-Banana App Deployment Guide (Simplified)

## Deployment Architecture

- **Mobile App**: Expo + EAS Build → App Store / Google Play
- **Backend API**: DigitalOcean App Platform (automatic scaling)
- **Database**: Supabase (managed PostgreSQL)
- **Redis Queue**: DigitalOcean Managed Redis
- **AI Processing**: Gemini API (external service)

## Quick Deployment Steps

### 1. Supabase Setup
```bash
# 1. Create project at supabase.com
# 2. Run migrations in SQL editor:
#    - supabase/migrations/001_initial_schema.sql
#    - supabase/migrations/002_row_level_security.sql
# 3. Get your project URL and keys
```

### 2. Backend Deployment (DigitalOcean)

#### Option A: Using DigitalOcean UI
1. Create new App in DigitalOcean App Platform
2. Connect GitHub repository
3. Select `/backend` as source directory
4. Set environment variables from `.env.example`
5. Deploy

#### Option B: Using DO CLI
```bash
# Install doctl
brew install doctl  # macOS
# or
snap install doctl  # Linux

# Authenticate
doctl auth init

# Deploy app
doctl apps create --spec .do/app.yaml
```

### 3. Mobile App Deployment

#### iOS (App Store)
```bash
cd mobile

# Install EAS CLI
npm install -g eas-cli

# Configure EAS
eas build:configure

# Build for iOS
eas build --platform ios

# Submit to App Store
eas submit --platform ios
```

#### Android (Google Play)
```bash
# Build for Android
eas build --platform android

# Submit to Google Play
eas submit --platform android
```

## Environment Variables

### Backend (.env)
```env
# Required for production
NODE_ENV=production
PORT=3000

# Supabase (from dashboard)
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJhbGc...

# Redis (from DigitalOcean)
REDIS_HOST=redis-cluster.xxx.db.ondigitalocean.com
REDIS_PORT=25061
REDIS_PASSWORD=xxx

# Gemini AI
GEMINI_API_KEY=AIza...

# Payments
APPLE_SHARED_SECRET=xxx
GOOGLE_PLAY_PACKAGE_NAME=com.nanobanana.app

# Monitoring
SENTRY_DSN=https://xxx@sentry.io/xxx
```

### Mobile (app.json)
```json
{
  "expo": {
    "extra": {
      "supabaseUrl": "https://xxxx.supabase.co",
      "supabaseAnonKey": "eyJhbGc...",
      "apiUrl": "https://nano-banana-api.ondigitalocean.app"
    }
  }
}
```

## Production Checklist

### Before Deployment
- [ ] All environment variables set
- [ ] Supabase migrations run
- [ ] Storage buckets created
- [ ] Auth providers configured
- [ ] Redis instance created
- [ ] API keys obtained (Gemini, Sentry)

### After Deployment
- [ ] Health check passing
- [ ] Test user registration
- [ ] Test image upload
- [ ] Test AI generation
- [ ] Test payment flow
- [ ] Monitor error rates

## Monitoring

### DigitalOcean App Platform
- Auto-scaling based on CPU/memory
- Built-in health checks
- Deployment logs in dashboard

### Sentry Integration
```javascript
// Already configured in backend/src/index.js
Sentry.init({ dsn: process.env.SENTRY_DSN });
```

### Supabase Dashboard
- Monitor database performance
- Check storage usage
- Review auth logs

## Cost Estimates

### Monthly Costs (estimated)
- **DigitalOcean App Platform**: $5-20 (scales with usage)
- **DigitalOcean Redis**: $15 (managed Redis)
- **Supabase**: $25 (Pro plan)
- **Gemini API**: $0.0025 per image (usage-based)
- **Apple Developer**: $99/year
- **Google Play**: $25 one-time

**Total**: ~$50-70/month + usage costs

## Scaling

### Automatic Scaling (DigitalOcean)
The App Platform automatically scales based on:
- CPU usage > 80%
- Memory usage > 85%
- Request rate

### Manual Scaling
```bash
# Scale API service
doctl apps update <app-id> --spec .do/app.yaml
```

## Rollback Procedure

### Backend
```bash
# List deployments
doctl apps list-deployments <app-id>

# Rollback to previous
doctl apps create-deployment <app-id> --rollback
```

### Mobile
```bash
# Use EAS Update for hotfixes
eas update --branch production --message "Rollback to v1.0.0"
```

## Security Notes

1. **Never commit `.env` files**
2. **Use secrets management in DigitalOcean**
3. **Enable 2FA on all services**
4. **Rotate API keys every 90 days**
5. **Monitor Sentry for security issues**

## Support

- **DigitalOcean**: support.digitalocean.com
- **Supabase**: supabase.com/support
- **Expo/EAS**: expo.dev/support
- **Project Issues**: github.com/your-org/nano-banana-app/issues