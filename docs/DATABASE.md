# Nano-Banana App Database Schema Documentation

## Overview
This document provides the complete database schema for the Nano-Banana App, a virtual try-on application that allows users to visualize clothing items on their uploaded photos. The schema is designed for PostgreSQL with Supabase, featuring comprehensive security policies, performance optimizations, and audit logging.

## Database Architecture

### Core Design Principles
- **Security First**: All tables implement Row Level Security (RLS) with strict access controls
- **Performance Optimized**: Strategic indexing for sub-50ms query response times
- **Audit Trail**: Comprehensive logging of all user actions and system events
- **Data Integrity**: Foreign key constraints and validation triggers
- **Scalability**: Designed to handle millions of users and renders

## Table Schemas

### 1. Users Table
Primary authentication and user management table.

```sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create users table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_active BOOLEAN NOT NULL DEFAULT true,
    email_verified BOOLEAN NOT NULL DEFAULT false,
    last_login_at TIMESTAMPTZ,
    CONSTRAINT email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$')
);

-- Indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_created_at ON users(created_at DESC);
CREATE INDEX idx_users_is_active ON users(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Users can only read their own record
CREATE POLICY "Users can view own record" ON users
    FOR SELECT USING (auth.uid() = id);

-- Users can update their own record (except id and created_at)
CREATE POLICY "Users can update own record" ON users
    FOR UPDATE USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Service role can manage all users
CREATE POLICY "Service role full access" ON users
    FOR ALL USING (auth.role() = 'service_role');
```

### 2. Profiles Table
Extended user profile information and preferences.

```sql
CREATE TABLE profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(100),
    height_cm INTEGER,
    style_prefs_json JSONB DEFAULT '{}',
    avatar_url TEXT,
    bio TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT height_range CHECK (height_cm IS NULL OR (height_cm >= 50 AND height_cm <= 300)),
    CONSTRAINT unique_user_profile UNIQUE (user_id)
);

-- Indexes
CREATE INDEX idx_profiles_user_id ON profiles(user_id);
CREATE INDEX idx_profiles_style_prefs ON profiles USING GIN (style_prefs_json);
CREATE INDEX idx_profiles_display_name ON profiles(display_name) WHERE display_name IS NOT NULL;

-- RLS Policies
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Users can view their own profile
CREATE POLICY "Users can view own profile" ON profiles
    FOR SELECT USING (auth.uid() = user_id);

-- Users can update their own profile
CREATE POLICY "Users can update own profile" ON profiles
    FOR UPDATE USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Users can insert their own profile
CREATE POLICY "Users can create own profile" ON profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);
```

### 3. Subscriptions Table
Manages user subscription status and billing information.

```sql
CREATE TYPE subscription_status AS ENUM ('trial', 'active', 'past_due', 'canceled', 'expired');
CREATE TYPE subscription_platform AS ENUM ('ios', 'android', 'web', 'stripe');

CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status subscription_status NOT NULL DEFAULT 'trial',
    platform subscription_platform NOT NULL,
    product_id VARCHAR(100),
    latest_receipt TEXT,
    renews_at TIMESTAMPTZ,
    canceled_at TIMESTAMPTZ,
    trial_ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    CONSTRAINT unique_active_subscription UNIQUE (user_id, status) WHERE status IN ('active', 'trial')
);

-- Indexes
CREATE INDEX idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_renews_at ON subscriptions(renews_at) WHERE renews_at IS NOT NULL;
CREATE INDEX idx_subscriptions_platform ON subscriptions(platform);

-- RLS Policies
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;

-- Users can view their own subscriptions
CREATE POLICY "Users can view own subscriptions" ON subscriptions
    FOR SELECT USING (auth.uid() = user_id);

-- Only service role can modify subscriptions
CREATE POLICY "Service role manages subscriptions" ON subscriptions
    FOR ALL USING (auth.role() = 'service_role');
```

### 4. Base Looks Table
Stores user-uploaded base images for virtual try-on.

```sql
CREATE TABLE base_looks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    mask_url TEXT,
    pose_meta_json JSONB DEFAULT '{}',
    is_primary BOOLEAN DEFAULT false,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    file_size_bytes INTEGER,
    image_width INTEGER,
    image_height INTEGER,
    processing_status VARCHAR(50) DEFAULT 'pending',
    CONSTRAINT image_url_format CHECK (image_url ~ '^https?://.*'),
    CONSTRAINT mask_url_format CHECK (mask_url IS NULL OR mask_url ~ '^https?://.*')
);

-- Indexes
CREATE INDEX idx_base_looks_user_id ON base_looks(user_id);
CREATE INDEX idx_base_looks_created_at ON base_looks(created_at DESC);
CREATE INDEX idx_base_looks_is_primary ON base_looks(user_id, is_primary) WHERE is_primary = true;
CREATE INDEX idx_base_looks_is_active ON base_looks(is_active) WHERE is_active = true;
CREATE INDEX idx_base_looks_pose_meta ON base_looks USING GIN (pose_meta_json);

-- RLS Policies
ALTER TABLE base_looks ENABLE ROW LEVEL SECURITY;

-- Users can view their own base looks
CREATE POLICY "Users can view own base looks" ON base_looks
    FOR SELECT USING (auth.uid() = user_id);

-- Users can insert their own base looks
CREATE POLICY "Users can create base looks" ON base_looks
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own base looks
CREATE POLICY "Users can update own base looks" ON base_looks
    FOR UPDATE USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Users can delete their own base looks
CREATE POLICY "Users can delete own base looks" ON base_looks
    FOR DELETE USING (auth.uid() = user_id);
```

### 5. Wardrobe Items Table
Stores clothing items for virtual try-on.

```sql
CREATE TYPE wardrobe_item_type AS ENUM ('top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory', 'other');
CREATE TYPE wardrobe_item_source AS ENUM ('upload', 'catalog', 'generated', 'partner');

CREATE TABLE wardrobe_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    image_url TEXT NOT NULL,
    type wardrobe_item_type NOT NULL,
    color VARCHAR(50),
    brand VARCHAR(100),
    source wardrobe_item_source NOT NULL DEFAULT 'upload',
    tags TEXT[] DEFAULT '{}',
    is_favorite BOOLEAN DEFAULT false,
    is_archived BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    external_id VARCHAR(255),
    CONSTRAINT image_url_format CHECK (image_url ~ '^https?://.*')
);

-- Indexes
CREATE INDEX idx_wardrobe_items_user_id ON wardrobe_items(user_id);
CREATE INDEX idx_wardrobe_items_type ON wardrobe_items(type);
CREATE INDEX idx_wardrobe_items_source ON wardrobe_items(source);
CREATE INDEX idx_wardrobe_items_created_at ON wardrobe_items(created_at DESC);
CREATE INDEX idx_wardrobe_items_is_favorite ON wardrobe_items(user_id, is_favorite) WHERE is_favorite = true;
CREATE INDEX idx_wardrobe_items_is_archived ON wardrobe_items(is_archived) WHERE is_archived = false;
CREATE INDEX idx_wardrobe_items_tags ON wardrobe_items USING GIN (tags);
CREATE INDEX idx_wardrobe_items_metadata ON wardrobe_items USING GIN (metadata);
CREATE INDEX idx_wardrobe_items_external_id ON wardrobe_items(external_id) WHERE external_id IS NOT NULL;

-- RLS Policies
ALTER TABLE wardrobe_items ENABLE ROW LEVEL SECURITY;

-- Users can view their own wardrobe items
CREATE POLICY "Users can view own wardrobe" ON wardrobe_items
    FOR SELECT USING (auth.uid() = user_id);

-- Users can insert their own wardrobe items
CREATE POLICY "Users can add wardrobe items" ON wardrobe_items
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own wardrobe items
CREATE POLICY "Users can update own wardrobe" ON wardrobe_items
    FOR UPDATE USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- Users can delete their own wardrobe items
CREATE POLICY "Users can delete own wardrobe" ON wardrobe_items
    FOR DELETE USING (auth.uid() = user_id);
```

### 6. Renders Table
Tracks virtual try-on rendering jobs and results.

```sql
CREATE TYPE render_status AS ENUM ('queued', 'processing', 'completed', 'failed', 'canceled');

CREATE TABLE renders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    base_look_id UUID NOT NULL REFERENCES base_looks(id) ON DELETE CASCADE,
    wardrobe_item_id UUID NOT NULL REFERENCES wardrobe_items(id) ON DELETE CASCADE,
    status render_status NOT NULL DEFAULT 'queued',
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    output_url TEXT,
    meta_json JSONB DEFAULT '{}',
    compute_ms INTEGER,
    error_code VARCHAR(50),
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    quality_score DECIMAL(3,2),
    credits_used INTEGER DEFAULT 1,
    CONSTRAINT output_url_format CHECK (output_url IS NULL OR output_url ~ '^https?://.*'),
    CONSTRAINT compute_ms_positive CHECK (compute_ms IS NULL OR compute_ms >= 0),
    CONSTRAINT quality_score_range CHECK (quality_score IS NULL OR (quality_score >= 0 AND quality_score <= 1))
);

-- Indexes
CREATE INDEX idx_renders_user_id ON renders(user_id);
CREATE INDEX idx_renders_base_look_id ON renders(base_look_id);
CREATE INDEX idx_renders_wardrobe_item_id ON renders(wardrobe_item_id);
CREATE INDEX idx_renders_status ON renders(status);
CREATE INDEX idx_renders_created_at ON renders(created_at DESC);
CREATE INDEX idx_renders_completed_at ON renders(completed_at DESC) WHERE completed_at IS NOT NULL;
CREATE INDEX idx_renders_user_status ON renders(user_id, status);
CREATE INDEX idx_renders_meta ON renders USING GIN (meta_json);

-- RLS Policies
ALTER TABLE renders ENABLE ROW LEVEL SECURITY;

-- Users can view their own renders
CREATE POLICY "Users can view own renders" ON renders
    FOR SELECT USING (auth.uid() = user_id);

-- Users can create renders
CREATE POLICY "Users can create renders" ON renders
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can cancel their own pending renders
CREATE POLICY "Users can cancel own renders" ON renders
    FOR UPDATE USING (auth.uid() = user_id AND status IN ('queued', 'processing'))
    WITH CHECK (auth.uid() = user_id AND status = 'canceled');
```

### 7. Credits Log Table
Tracks credit transactions and balances.

```sql
CREATE TYPE credit_reason AS ENUM (
    'initial_grant', 
    'purchase', 
    'subscription_renewal', 
    'render_consumed', 
    'refund', 
    'promotional', 
    'referral_bonus',
    'expired',
    'admin_adjustment'
);

CREATE TABLE credits_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason credit_reason NOT NULL,
    delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    reference_id UUID,
    expires_at TIMESTAMPTZ,
    description TEXT,
    CONSTRAINT balance_non_negative CHECK (balance_after >= 0)
);

-- Indexes
CREATE INDEX idx_credits_log_user_id ON credits_log(user_id);
CREATE INDEX idx_credits_log_created_at ON credits_log(created_at DESC);
CREATE INDEX idx_credits_log_reason ON credits_log(reason);
CREATE INDEX idx_credits_log_reference_id ON credits_log(reference_id) WHERE reference_id IS NOT NULL;
CREATE INDEX idx_credits_log_expires_at ON credits_log(expires_at) WHERE expires_at IS NOT NULL;

-- RLS Policies
ALTER TABLE credits_log ENABLE ROW LEVEL SECURITY;

-- Users can view their own credit history
CREATE POLICY "Users can view own credits" ON credits_log
    FOR SELECT USING (auth.uid() = user_id);

-- Only service role can modify credits
CREATE POLICY "Service role manages credits" ON credits_log
    FOR ALL USING (auth.role() = 'service_role');
```

### 8. Audit Logs Table
Comprehensive audit trail for all user actions.

```sql
CREATE TYPE audit_action AS ENUM (
    'user_signup',
    'user_login',
    'user_logout',
    'profile_update',
    'subscription_created',
    'subscription_updated',
    'subscription_canceled',
    'base_look_uploaded',
    'base_look_deleted',
    'wardrobe_item_added',
    'wardrobe_item_deleted',
    'render_initiated',
    'render_completed',
    'render_failed',
    'credits_purchased',
    'credits_consumed',
    'settings_changed',
    'account_deleted'
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action audit_action NOT NULL,
    payload_json JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ip_address INET,
    user_agent TEXT,
    session_id UUID,
    request_id UUID,
    environment VARCHAR(20) DEFAULT 'production'
);

-- Indexes
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_session_id ON audit_logs(session_id) WHERE session_id IS NOT NULL;
CREATE INDEX idx_audit_logs_payload ON audit_logs USING GIN (payload_json);

-- RLS Policies
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Users can view their own audit logs
CREATE POLICY "Users can view own audit logs" ON audit_logs
    FOR SELECT USING (auth.uid() = user_id);

-- Service role has full access
CREATE POLICY "Service role full access" ON audit_logs
    FOR ALL USING (auth.role() = 'service_role');
```

## Database Functions and Triggers

### Auto-update Timestamps
```sql
-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tables with updated_at column
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON subscriptions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_base_looks_updated_at BEFORE UPDATE ON base_looks
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_wardrobe_items_updated_at BEFORE UPDATE ON wardrobe_items
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_renders_updated_at BEFORE UPDATE ON renders
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
```

### Audit Logging Triggers
```sql
-- Function to log user actions
CREATE OR REPLACE FUNCTION log_user_action()
RETURNS TRIGGER AS $$
DECLARE
    action_type audit_action;
    payload JSONB;
BEGIN
    -- Determine action type based on table and operation
    CASE TG_TABLE_NAME
        WHEN 'users' THEN
            CASE TG_OP
                WHEN 'INSERT' THEN action_type := 'user_signup';
                WHEN 'UPDATE' THEN action_type := 'profile_update';
                WHEN 'DELETE' THEN action_type := 'account_deleted';
            END CASE;
        WHEN 'base_looks' THEN
            CASE TG_OP
                WHEN 'INSERT' THEN action_type := 'base_look_uploaded';
                WHEN 'DELETE' THEN action_type := 'base_look_deleted';
            END CASE;
        WHEN 'wardrobe_items' THEN
            CASE TG_OP
                WHEN 'INSERT' THEN action_type := 'wardrobe_item_added';
                WHEN 'DELETE' THEN action_type := 'wardrobe_item_deleted';
            END CASE;
        WHEN 'renders' THEN
            IF TG_OP = 'INSERT' THEN
                action_type := 'render_initiated';
            ELSIF TG_OP = 'UPDATE' AND NEW.status = 'completed' AND OLD.status != 'completed' THEN
                action_type := 'render_completed';
            ELSIF TG_OP = 'UPDATE' AND NEW.status = 'failed' AND OLD.status != 'failed' THEN
                action_type := 'render_failed';
            END IF;
    END CASE;

    -- Create payload based on operation
    IF TG_OP = 'DELETE' THEN
        payload := to_jsonb(OLD);
    ELSE
        payload := jsonb_build_object(
            'old', to_jsonb(OLD),
            'new', to_jsonb(NEW),
            'changed_fields', (
                SELECT jsonb_object_agg(key, value)
                FROM jsonb_each(to_jsonb(NEW))
                WHERE to_jsonb(OLD) -> key IS DISTINCT FROM value
            )
        );
    END IF;

    -- Insert audit log
    IF action_type IS NOT NULL THEN
        INSERT INTO audit_logs (user_id, action, payload_json)
        VALUES (
            COALESCE(NEW.user_id, NEW.id, OLD.user_id, OLD.id),
            action_type,
            payload
        );
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply audit triggers to relevant tables
CREATE TRIGGER audit_users_changes
    AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION log_user_action();

CREATE TRIGGER audit_base_looks_changes
    AFTER INSERT OR DELETE ON base_looks
    FOR EACH ROW EXECUTE FUNCTION log_user_action();

CREATE TRIGGER audit_wardrobe_items_changes
    AFTER INSERT OR DELETE ON wardrobe_items
    FOR EACH ROW EXECUTE FUNCTION log_user_action();

CREATE TRIGGER audit_renders_changes
    AFTER INSERT OR UPDATE ON renders
    FOR EACH ROW EXECUTE FUNCTION log_user_action();
```

### Credit Management Functions
```sql
-- Function to get user's current credit balance
CREATE OR REPLACE FUNCTION get_user_credit_balance(user_uuid UUID)
RETURNS INTEGER AS $$
DECLARE
    current_balance INTEGER;
BEGIN
    SELECT balance_after INTO current_balance
    FROM credits_log
    WHERE user_id = user_uuid
    ORDER BY created_at DESC
    LIMIT 1;
    
    RETURN COALESCE(current_balance, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to consume credits for render
CREATE OR REPLACE FUNCTION consume_render_credits(
    user_uuid UUID,
    render_uuid UUID,
    credits_to_consume INTEGER DEFAULT 1
)
RETURNS BOOLEAN AS $$
DECLARE
    current_balance INTEGER;
    new_balance INTEGER;
BEGIN
    -- Get current balance
    current_balance := get_user_credit_balance(user_uuid);
    
    -- Check if user has enough credits
    IF current_balance < credits_to_consume THEN
        RETURN FALSE;
    END IF;
    
    -- Calculate new balance
    new_balance := current_balance - credits_to_consume;
    
    -- Log the transaction
    INSERT INTO credits_log (user_id, reason, delta, balance_after, reference_id, metadata)
    VALUES (
        user_uuid,
        'render_consumed',
        -credits_to_consume,
        new_balance,
        render_uuid,
        jsonb_build_object('render_id', render_uuid, 'credits_consumed', credits_to_consume)
    );
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to grant credits to user
CREATE OR REPLACE FUNCTION grant_user_credits(
    user_uuid UUID,
    credits_to_grant INTEGER,
    grant_reason credit_reason,
    description_text TEXT DEFAULT NULL,
    expires_in_days INTEGER DEFAULT NULL
)
RETURNS INTEGER AS $$
DECLARE
    current_balance INTEGER;
    new_balance INTEGER;
    expiry_date TIMESTAMPTZ;
BEGIN
    -- Get current balance
    current_balance := get_user_credit_balance(user_uuid);
    
    -- Calculate new balance
    new_balance := current_balance + credits_to_grant;
    
    -- Calculate expiry date if provided
    IF expires_in_days IS NOT NULL THEN
        expiry_date := NOW() + (expires_in_days || ' days')::INTERVAL;
    END IF;
    
    -- Log the transaction
    INSERT INTO credits_log (user_id, reason, delta, balance_after, description, expires_at)
    VALUES (
        user_uuid,
        grant_reason,
        credits_to_grant,
        new_balance,
        description_text,
        expiry_date
    );
    
    RETURN new_balance;
END;
$$ LANGUAGE plpgsql;
```

### Render Queue Management
```sql
-- Function to queue a new render
CREATE OR REPLACE FUNCTION queue_render(
    p_user_id UUID,
    p_base_look_id UUID,
    p_wardrobe_item_id UUID,
    p_metadata JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
    v_render_id UUID;
    v_has_credits BOOLEAN;
BEGIN
    -- Check if user has credits
    v_has_credits := consume_render_credits(p_user_id, NULL, 1);
    
    IF NOT v_has_credits THEN
        RAISE EXCEPTION 'Insufficient credits for render';
    END IF;
    
    -- Create render record
    INSERT INTO renders (user_id, base_look_id, wardrobe_item_id, status, meta_json)
    VALUES (p_user_id, p_base_look_id, p_wardrobe_item_id, 'queued', p_metadata)
    RETURNING id INTO v_render_id;
    
    -- Update credits with actual render ID
    UPDATE credits_log
    SET reference_id = v_render_id
    WHERE user_id = p_user_id
    AND reference_id IS NULL
    AND reason = 'render_consumed'
    ORDER BY created_at DESC
    LIMIT 1;
    
    RETURN v_render_id;
END;
$$ LANGUAGE plpgsql;

-- Function to update render status
CREATE OR REPLACE FUNCTION update_render_status(
    p_render_id UUID,
    p_status render_status,
    p_output_url TEXT DEFAULT NULL,
    p_error_code VARCHAR(50) DEFAULT NULL,
    p_error_message TEXT DEFAULT NULL,
    p_compute_ms INTEGER DEFAULT NULL
)
RETURNS VOID AS $$
BEGIN
    UPDATE renders
    SET 
        status = p_status,
        output_url = COALESCE(p_output_url, output_url),
        error_code = COALESCE(p_error_code, error_code),
        error_message = COALESCE(p_error_message, error_message),
        compute_ms = COALESCE(p_compute_ms, compute_ms),
        started_at = CASE 
            WHEN p_status = 'processing' AND started_at IS NULL 
            THEN NOW() 
            ELSE started_at 
        END,
        completed_at = CASE 
            WHEN p_status IN ('completed', 'failed', 'canceled') 
            THEN NOW() 
            ELSE completed_at 
        END
    WHERE id = p_render_id;
    
    -- Refund credits if render failed
    IF p_status = 'failed' THEN
        PERFORM grant_user_credits(
            (SELECT user_id FROM renders WHERE id = p_render_id),
            1,
            'refund',
            'Render failed - credit refunded',
            NULL
        );
    END IF;
END;
$$ LANGUAGE plpgsql;
```

## Migration Scripts

### Initial Schema Migration
```sql
-- Migration: 001_initial_schema.sql
BEGIN;

-- Create all tables, indexes, and constraints as defined above
-- [Include all CREATE TABLE statements from sections above]

-- Create functions and triggers
-- [Include all function and trigger definitions from above]

-- Grant initial credits to new users on signup
CREATE OR REPLACE FUNCTION grant_initial_credits()
RETURNS TRIGGER AS $$
BEGIN
    PERFORM grant_user_credits(
        NEW.id,
        10,
        'initial_grant',
        'Welcome bonus credits',
        30
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER grant_initial_credits_on_signup
    AFTER INSERT ON users
    FOR EACH ROW EXECUTE FUNCTION grant_initial_credits();

COMMIT;
```

### Rollback Script
```sql
-- Rollback: 001_initial_schema_rollback.sql
BEGIN;

-- Drop triggers
DROP TRIGGER IF EXISTS grant_initial_credits_on_signup ON users;
DROP TRIGGER IF EXISTS audit_renders_changes ON renders;
DROP TRIGGER IF EXISTS audit_wardrobe_items_changes ON wardrobe_items;
DROP TRIGGER IF EXISTS audit_base_looks_changes ON base_looks;
DROP TRIGGER IF EXISTS audit_users_changes ON users;
DROP TRIGGER IF EXISTS update_renders_updated_at ON renders;
DROP TRIGGER IF EXISTS update_wardrobe_items_updated_at ON wardrobe_items;
DROP TRIGGER IF EXISTS update_base_looks_updated_at ON base_looks;
DROP TRIGGER IF EXISTS update_subscriptions_updated_at ON subscriptions;
DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
DROP TRIGGER IF EXISTS update_users_updated_at ON users;

-- Drop functions
DROP FUNCTION IF EXISTS update_render_status;
DROP FUNCTION IF EXISTS queue_render;
DROP FUNCTION IF EXISTS grant_user_credits;
DROP FUNCTION IF EXISTS consume_render_credits;
DROP FUNCTION IF EXISTS get_user_credit_balance;
DROP FUNCTION IF EXISTS log_user_action;
DROP FUNCTION IF EXISTS update_updated_at_column;
DROP FUNCTION IF EXISTS grant_initial_credits;

-- Drop tables in reverse dependency order
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS credits_log;
DROP TABLE IF EXISTS renders;
DROP TABLE IF EXISTS wardrobe_items;
DROP TABLE IF EXISTS base_looks;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS profiles;
DROP TABLE IF EXISTS users;

-- Drop custom types
DROP TYPE IF EXISTS audit_action;
DROP TYPE IF EXISTS credit_reason;
DROP TYPE IF EXISTS render_status;
DROP TYPE IF EXISTS wardrobe_item_source;
DROP TYPE IF EXISTS wardrobe_item_type;
DROP TYPE IF EXISTS subscription_platform;
DROP TYPE IF EXISTS subscription_status;

COMMIT;
```

## Sample Data

### Test Data for Development
```sql
-- Sample data insertion script
BEGIN;

-- Insert test users
INSERT INTO users (id, email, email_verified, is_active) VALUES
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'alice@example.com', true, true),
    ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'bob@example.com', true, true),
    ('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', 'charlie@example.com', false, true);

-- Insert profiles
INSERT INTO profiles (user_id, display_name, height_cm, style_prefs_json) VALUES
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Alice Johnson', 165, '{"preferred_styles": ["casual", "business"], "size": "M"}'),
    ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'Bob Smith', 180, '{"preferred_styles": ["sporty"], "size": "L"}'),
    ('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', 'Charlie Brown', 175, '{"preferred_styles": ["formal"], "size": "M"}');

-- Insert subscriptions
INSERT INTO subscriptions (user_id, status, platform, product_id, renews_at) VALUES
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'active', 'ios', 'com.nanobana.premium.monthly', NOW() + INTERVAL '30 days'),
    ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'trial', 'web', NULL, NOW() + INTERVAL '7 days'),
    ('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', 'expired', 'android', 'premium_monthly', NOW() - INTERVAL '5 days');

-- Insert base looks
INSERT INTO base_looks (id, user_id, image_url, mask_url, pose_meta_json, is_primary) VALUES
    ('d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 
     'https://storage.example.com/base/alice_001.jpg', 
     'https://storage.example.com/masks/alice_001_mask.png',
     '{"pose_type": "standing", "angle": "front", "confidence": 0.95}', true),
    ('e0eebc99-9c0b-4ef8-bb6d-6bb9bd380a15', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 
     'https://storage.example.com/base/bob_001.jpg', 
     NULL,
     '{"pose_type": "standing", "angle": "side", "confidence": 0.88}', true);

-- Insert wardrobe items
INSERT INTO wardrobe_items (id, user_id, image_url, type, color, brand, source, tags) VALUES
    ('f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a16', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
     'https://storage.example.com/wardrobe/shirt_001.jpg', 'top', 'blue', 'Nike', 'catalog', 
     ARRAY['casual', 'summer', 'cotton']),
    ('f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a17', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
     'https://storage.example.com/wardrobe/jeans_001.jpg', 'bottom', 'denim', 'Levis', 'upload',
     ARRAY['casual', 'denim', 'classic']),
    ('f2eebc99-9c0b-4ef8-bb6d-6bb9bd380a18', 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12',
     'https://storage.example.com/wardrobe/jacket_001.jpg', 'outerwear', 'black', 'Adidas', 'catalog',
     ARRAY['sporty', 'winter', 'waterproof']);

-- Insert sample renders
INSERT INTO renders (user_id, base_look_id, wardrobe_item_id, status, output_url, compute_ms, started_at, completed_at) VALUES
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 
     'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14',
     'f0eebc99-9c0b-4ef8-bb6d-6bb9bd380a16',
     'completed',
     'https://storage.example.com/renders/alice_render_001.jpg',
     2500,
     NOW() - INTERVAL '1 hour',
     NOW() - INTERVAL '59 minutes'),
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
     'd0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14',
     'f1eebc99-9c0b-4ef8-bb6d-6bb9bd380a17',
     'processing',
     NULL,
     NULL,
     NOW() - INTERVAL '2 minutes',
     NULL);

-- Insert credit transactions
INSERT INTO credits_log (user_id, reason, delta, balance_after, description) VALUES
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'initial_grant', 10, 10, 'Welcome bonus'),
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'purchase', 50, 60, 'Credit pack purchase'),
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'render_consumed', -1, 59, 'Render completed'),
    ('b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a12', 'initial_grant', 10, 10, 'Welcome bonus'),
    ('c0eebc99-9c0b-4ef8-bb6d-6bb9bd380a13', 'initial_grant', 10, 10, 'Welcome bonus');

-- Insert audit logs
INSERT INTO audit_logs (user_id, action, payload_json, ip_address, user_agent) VALUES
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'user_signup', 
     '{"email": "alice@example.com", "signup_source": "ios"}',
     '192.168.1.100', 'NanoBanana/1.0 iOS/17.0'),
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'base_look_uploaded',
     '{"base_look_id": "d0eebc99-9c0b-4ef8-bb6d-6bb9bd380a14", "file_size": 2048000}',
     '192.168.1.100', 'NanoBanana/1.0 iOS/17.0'),
    ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'render_completed',
     '{"render_id": "render_001", "compute_time_ms": 2500}',
     '192.168.1.100', 'NanoBanana/1.0 iOS/17.0');

COMMIT;
```

## Performance Optimization Guidelines

### Query Optimization
1. **Index Strategy**
   - Primary indexes on foreign keys for JOIN operations
   - Composite indexes for frequently queried column combinations
   - Partial indexes for filtered queries (e.g., active records only)
   - GIN indexes for JSONB columns that require searching

2. **Query Patterns**
   ```sql
   -- Efficient user dashboard query
   CREATE OR REPLACE VIEW user_dashboard AS
   SELECT 
       u.id,
       u.email,
       p.display_name,
       s.status as subscription_status,
       (SELECT balance_after FROM credits_log 
        WHERE user_id = u.id 
        ORDER BY created_at DESC LIMIT 1) as credit_balance,
       (SELECT COUNT(*) FROM base_looks 
        WHERE user_id = u.id AND is_active = true) as active_looks,
       (SELECT COUNT(*) FROM wardrobe_items 
        WHERE user_id = u.id AND is_archived = false) as wardrobe_count,
       (SELECT COUNT(*) FROM renders 
        WHERE user_id = u.id AND status = 'completed') as completed_renders
   FROM users u
   LEFT JOIN profiles p ON u.id = p.user_id
   LEFT JOIN LATERAL (
       SELECT status FROM subscriptions 
       WHERE user_id = u.id 
       AND status IN ('active', 'trial')
       ORDER BY created_at DESC LIMIT 1
   ) s ON true;
   ```

3. **Connection Pooling**
   ```sql
   -- Recommended Supabase connection pool settings
   -- Max connections: 100
   -- Pool size: 25
   -- Statement timeout: 60s
   -- Idle in transaction timeout: 60s
   ```

### Monitoring and Maintenance

1. **Performance Monitoring Queries**
   ```sql
   -- Monitor slow queries
   SELECT 
       query,
       calls,
       mean_exec_time,
       total_exec_time,
       stddev_exec_time
   FROM pg_stat_statements
   WHERE mean_exec_time > 100
   ORDER BY mean_exec_time DESC
   LIMIT 20;

   -- Table size monitoring
   SELECT 
       schemaname,
       tablename,
       pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size,
       pg_size_pretty(pg_relation_size(schemaname||'.'||tablename)) as table_size,
       pg_size_pretty(pg_indexes_size(schemaname||'.'||tablename)) as indexes_size
   FROM pg_tables
   WHERE schemaname = 'public'
   ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

   -- Index usage statistics
   SELECT 
       schemaname,
       tablename,
       indexname,
       idx_scan,
       idx_tup_read,
       idx_tup_fetch
   FROM pg_stat_user_indexes
   ORDER BY idx_scan DESC;
   ```

2. **Maintenance Tasks**
   ```sql
   -- Regular VACUUM and ANALYZE
   VACUUM ANALYZE users;
   VACUUM ANALYZE profiles;
   VACUUM ANALYZE renders;
   VACUUM ANALYZE wardrobe_items;
   VACUUM ANALYZE base_looks;
   
   -- Reindex for performance
   REINDEX TABLE renders;
   REINDEX TABLE wardrobe_items;
   ```

## Security Best Practices

### RLS Policy Testing
```sql
-- Test RLS policies for security gaps
-- Run as different user roles to verify access control

-- Test user can only see their own data
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
SELECT * FROM users; -- Should only return one record

-- Test service role has full access
SET LOCAL ROLE service_role;
SELECT COUNT(*) FROM users; -- Should return all records

-- Test unauthorized access is blocked
SET LOCAL ROLE anon;
SELECT * FROM users; -- Should return empty result
```

### Data Encryption
```sql
-- Enable transparent data encryption for sensitive columns
-- Note: This requires pgcrypto extension
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Example: Encrypt sensitive data
ALTER TABLE users ADD COLUMN email_encrypted BYTEA;

UPDATE users 
SET email_encrypted = pgp_sym_encrypt(email, 'encryption_key');

-- Create view for decrypted access
CREATE VIEW users_decrypted AS
SELECT 
    id,
    pgp_sym_decrypt(email_encrypted, 'encryption_key')::TEXT as email,
    created_at
FROM users;
```

## Backup and Recovery Strategy

### Backup Configuration
```sql
-- Point-in-time recovery setup
-- Configure in Supabase dashboard:
-- - Daily backups retained for 30 days
-- - Transaction logs for point-in-time recovery
-- - Cross-region backup replication

-- Manual backup command (via Supabase CLI)
-- supabase db dump -f backup_$(date +%Y%m%d_%H%M%S).sql

-- Restore from backup
-- supabase db restore -f backup_20240101_120000.sql
```

### Disaster Recovery Plan
1. **RPO (Recovery Point Objective)**: < 1 hour
2. **RTO (Recovery Time Objective)**: < 4 hours
3. **Backup Testing**: Monthly restore tests
4. **Failover Strategy**: Multi-region deployment with automatic failover

## Supabase-Specific Configuration

### Real-time Configuration
```sql
-- Enable real-time for specific tables
ALTER PUBLICATION supabase_realtime ADD TABLE renders;
ALTER PUBLICATION supabase_realtime ADD TABLE wardrobe_items;

-- Configure real-time filters
CREATE POLICY "Users can subscribe to own renders" ON renders
    FOR SELECT USING (auth.uid() = user_id);
```

### Edge Functions Integration
```sql
-- Function to be called from Edge Functions
CREATE OR REPLACE FUNCTION api_queue_render(
    p_base_look_id UUID,
    p_wardrobe_item_id UUID
)
RETURNS JSON AS $$
DECLARE
    v_user_id UUID;
    v_render_id UUID;
    v_result JSON;
BEGIN
    -- Get authenticated user
    v_user_id := auth.uid();
    
    IF v_user_id IS NULL THEN
        RETURN json_build_object('error', 'Unauthorized');
    END IF;
    
    -- Queue the render
    v_render_id := queue_render(v_user_id, p_base_look_id, p_wardrobe_item_id);
    
    -- Return success response
    RETURN json_build_object(
        'success', true,
        'render_id', v_render_id,
        'status', 'queued'
    );
EXCEPTION
    WHEN OTHERS THEN
        RETURN json_build_object(
            'error', SQLERRM,
            'success', false
        );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

## Deployment Checklist

### Pre-deployment
- [ ] Review all table schemas and constraints
- [ ] Verify all RLS policies are in place
- [ ] Test all functions and triggers
- [ ] Run performance benchmarks
- [ ] Backup existing data (if applicable)

### Deployment Steps
1. Run migration scripts in order
2. Verify table creation
3. Apply RLS policies
4. Create indexes
5. Install functions and triggers
6. Load initial/sample data
7. Run validation tests

### Post-deployment
- [ ] Verify RLS policies are working
- [ ] Check query performance
- [ ] Monitor error logs
- [ ] Test real-time subscriptions
- [ ] Validate backup procedures

## Conclusion

This database schema provides a robust, secure, and scalable foundation for the Nano-Banana App. The design emphasizes:
- **Security**: Comprehensive RLS policies and audit logging
- **Performance**: Strategic indexing and query optimization
- **Scalability**: Designed for millions of users and renders
- **Maintainability**: Clear structure with extensive documentation
- **Reliability**: Triggers, constraints, and validation ensure data integrity

Regular monitoring, maintenance, and optimization will ensure the database continues to meet performance targets as the application scales.