# Supabase Database Setup

## Migration Files

This directory contains all the SQL migrations needed to set up the Nano-Banana App database in Supabase.

### Files:
1. **001_initial_schema.sql** - Creates all tables, indexes, and core functions
2. **002_row_level_security.sql** - Sets up RLS policies for secure data access
3. **003_seed_data.sql** - Optional seed data for development/testing

## Setup Instructions

### 1. Create a Supabase Project
1. Go to [https://supabase.com](https://supabase.com)
2. Create a new project
3. Save your project URL and keys

### 2. Run Migrations

#### Option A: Using Supabase Dashboard
1. Go to your project's SQL Editor
2. Copy and paste each migration file in order:
   - First: `001_initial_schema.sql`
   - Second: `002_row_level_security.sql`
   - Third (optional): `003_seed_data.sql` (development only)
3. Click "Run" for each migration

#### Option B: Using Supabase CLI
```bash
# Install Supabase CLI
npm install -g supabase

# Link to your project
supabase link --project-ref your-project-ref

# Run migrations
supabase db push
```

### 3. Configure Storage Buckets
In the Supabase Dashboard:
1. Go to Storage
2. Create the following buckets:
   - `user-uploads` (private) - For base looks and wardrobe items
   - `renders` (private) - For generated try-on images
   - `public-assets` (public) - For app assets

3. Set bucket policies:
```sql
-- Allow users to upload to their own folder
CREATE POLICY "Users can upload own files" ON storage.objects
FOR INSERT WITH CHECK (
    bucket_id IN ('user-uploads', 'renders') AND
    auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to view their own files
CREATE POLICY "Users can view own files" ON storage.objects
FOR SELECT USING (
    bucket_id IN ('user-uploads', 'renders') AND
    auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to delete their own files
CREATE POLICY "Users can delete own files" ON storage.objects
FOR DELETE USING (
    bucket_id IN ('user-uploads', 'renders') AND
    auth.uid()::text = (storage.foldername(name))[1]
);
```

### 4. Enable Realtime
Enable realtime for the following tables:
1. Go to Database → Replication
2. Enable replication for:
   - `renders` (for live render status updates)
   - `credits_log` (for credit balance updates)

### 5. Configure Auth Providers
1. Go to Authentication → Providers
2. Enable:
   - Email (with magic link)
   - Apple (add your Apple credentials)
   - Google (add your OAuth credentials)

## Database Schema Overview

### Core Tables:
- **profiles** - User profile information
- **subscriptions** - Subscription and billing data
- **base_looks** - User's base photos for try-on
- **wardrobe_items** - Clothing items catalog
- **renders** - AI-generated try-on results
- **credits_log** - Credit transactions for free users
- **audit_logs** - User action audit trail
- **collections** - User-created render collections

### Key Features:
- Row Level Security (RLS) on all tables
- Automatic updated_at timestamps
- Credit system for free users (1 free render on signup)
- Subscription checking functions
- Render limit enforcement (100/day for subscribers)
- Audit logging for compliance

## Helper Functions

### For Development:
```sql
-- Grant test credits to a user
SELECT public.grant_test_credits(auth.uid(), 10);

-- Grant test subscription
SELECT public.grant_test_subscription(auth.uid(), 30);

-- Generate sample data
SELECT public.generate_sample_data(auth.uid());

-- Check user's credit balance
SELECT public.check_user_credits(auth.uid());

-- Check if user has active subscription
SELECT public.has_active_subscription(auth.uid());
```

### For Production:
```sql
-- Check render limits
SELECT public.check_render_limit(auth.uid());

-- Consume credits for a render
SELECT public.consume_credits(
    auth.uid(),
    'render-id-here'::uuid,
    1,
    'AI try-on render'
);

-- Audit an action
SELECT public.audit_action(
    auth.uid(),
    'render_created',
    'render',
    'render-id-here'::uuid,
    '{"status": "pending"}'::jsonb
);
```

## Monitoring

### Useful Queries:
```sql
-- View user statistics
SELECT * FROM public.user_stats WHERE user_id = auth.uid();

-- Check daily render count
SELECT COUNT(*) 
FROM renders 
WHERE user_id = auth.uid() 
AND created_at > NOW() - INTERVAL '24 hours';

-- View subscription status
SELECT * FROM subscriptions 
WHERE user_id = auth.uid() 
AND status = 'active';

-- Check credit balance
SELECT SUM(delta) as balance 
FROM credits_log 
WHERE user_id = auth.uid();
```

## Backup and Recovery

### Create Backup:
```bash
supabase db dump -f backup.sql
```

### Restore Backup:
```bash
supabase db reset
psql -f backup.sql
```

## Security Notes

1. **Never expose service keys** in client code
2. **Always use RLS** for data access control
3. **Validate file uploads** on the server
4. **Rate limit API calls** to prevent abuse
5. **Audit sensitive operations** for compliance

## Troubleshooting

### Common Issues:

1. **RLS Policy Errors**:
   - Check that RLS is enabled on the table
   - Verify auth.uid() is not null
   - Test policies in SQL Editor

2. **Migration Failures**:
   - Run migrations in order
   - Check for existing objects
   - Verify extensions are enabled

3. **Storage Issues**:
   - Check bucket policies
   - Verify file size limits
   - Ensure proper CORS configuration

## Support

For issues or questions:
1. Check Supabase documentation: https://supabase.com/docs
2. Review migration files for comments
3. Check audit_logs table for debugging