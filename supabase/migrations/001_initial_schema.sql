-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create custom types
CREATE TYPE subscription_status AS ENUM ('active', 'canceled', 'expired', 'pending');
CREATE TYPE subscription_platform AS ENUM ('ios', 'android', 'web');
CREATE TYPE render_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'canceled');
CREATE TYPE wardrobe_item_type AS ENUM ('shirt', 'pants', 'dress', 'jacket', 'shoes', 'accessory', 'other');

-- Create users table (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    display_name TEXT,
    height_cm INTEGER CHECK (height_cm > 0 AND height_cm < 300),
    gender_presentation TEXT,
    style_prefs JSONB DEFAULT '{}',
    onboarding_completed BOOLEAN DEFAULT FALSE,
    content_filtering BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create subscriptions table
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status subscription_status NOT NULL DEFAULT 'pending',
    platform subscription_platform NOT NULL,
    product_id TEXT NOT NULL,
    latest_receipt TEXT,
    original_transaction_id TEXT,
    price_amount DECIMAL(10, 2),
    price_currency TEXT DEFAULT 'USD',
    renews_at TIMESTAMPTZ,
    canceled_at TIMESTAMPTZ,
    trial_ends_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, platform, original_transaction_id)
);

-- Create base_looks table
CREATE TABLE IF NOT EXISTS public.base_looks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT,
    image_url TEXT NOT NULL,
    thumbnail_url TEXT,
    mask_url TEXT,
    pose_meta JSONB DEFAULT '{}',
    body_measurements JSONB DEFAULT '{}',
    is_primary BOOLEAN DEFAULT FALSE,
    is_archived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create wardrobe_items table
CREATE TABLE IF NOT EXISTS public.wardrobe_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT,
    image_url TEXT NOT NULL,
    thumbnail_url TEXT,
    processed_url TEXT,
    type wardrobe_item_type NOT NULL DEFAULT 'other',
    color TEXT,
    brand TEXT,
    size TEXT,
    price DECIMAL(10, 2),
    source TEXT,
    product_url TEXT,
    metadata JSONB DEFAULT '{}',
    is_favorite BOOLEAN DEFAULT FALSE,
    is_archived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create renders table
CREATE TABLE IF NOT EXISTS public.renders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    base_look_id UUID REFERENCES public.base_looks(id) ON DELETE SET NULL,
    wardrobe_item_id UUID REFERENCES public.wardrobe_items(id) ON DELETE SET NULL,
    status render_status NOT NULL DEFAULT 'pending',
    queue_position INTEGER,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    output_url TEXT,
    thumbnail_url TEXT,
    variations JSONB DEFAULT '[]',
    prompt TEXT,
    settings JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    compute_ms INTEGER,
    error_code TEXT,
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    is_favorite BOOLEAN DEFAULT FALSE,
    is_archived BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create credits_log table
CREATE TABLE IF NOT EXISTS public.credits_log (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    render_id UUID REFERENCES public.renders(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create audit_logs table
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id UUID,
    changes JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create user_preferences table
CREATE TABLE IF NOT EXISTS public.user_preferences (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    notifications_enabled BOOLEAN DEFAULT TRUE,
    email_marketing BOOLEAN DEFAULT FALSE,
    push_notifications BOOLEAN DEFAULT TRUE,
    render_quality TEXT DEFAULT 'high',
    auto_save_renders BOOLEAN DEFAULT TRUE,
    preferred_background TEXT DEFAULT 'original',
    language TEXT DEFAULT 'en',
    timezone TEXT DEFAULT 'UTC',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create collections table for organizing renders
CREATE TABLE IF NOT EXISTS public.collections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    cover_image_url TEXT,
    is_public BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create collection_items table
CREATE TABLE IF NOT EXISTS public.collection_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    collection_id UUID NOT NULL REFERENCES public.collections(id) ON DELETE CASCADE,
    render_id UUID NOT NULL REFERENCES public.renders(id) ON DELETE CASCADE,
    position INTEGER,
    added_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(collection_id, render_id)
);

-- Create indexes for performance
CREATE INDEX idx_profiles_user_id ON public.profiles(user_id);
CREATE INDEX idx_subscriptions_user_id ON public.subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON public.subscriptions(status);
CREATE INDEX idx_base_looks_user_id ON public.base_looks(user_id);
CREATE INDEX idx_base_looks_is_primary ON public.base_looks(is_primary) WHERE is_primary = true;
CREATE INDEX idx_wardrobe_items_user_id ON public.wardrobe_items(user_id);
CREATE INDEX idx_wardrobe_items_type ON public.wardrobe_items(type);
CREATE INDEX idx_renders_user_id ON public.renders(user_id);
CREATE INDEX idx_renders_status ON public.renders(status);
CREATE INDEX idx_renders_created_at ON public.renders(created_at DESC);
CREATE INDEX idx_credits_log_user_id ON public.credits_log(user_id);
CREATE INDEX idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX idx_collections_user_id ON public.collections(user_id);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply updated_at triggers
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_base_looks_updated_at BEFORE UPDATE ON public.base_looks
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_wardrobe_items_updated_at BEFORE UPDATE ON public.wardrobe_items
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_renders_updated_at BEFORE UPDATE ON public.renders
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_user_preferences_updated_at BEFORE UPDATE ON public.user_preferences
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_collections_updated_at BEFORE UPDATE ON public.collections
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Create function to check user credits
CREATE OR REPLACE FUNCTION public.check_user_credits(p_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
    v_balance INTEGER;
BEGIN
    SELECT COALESCE(SUM(delta), 0) INTO v_balance
    FROM public.credits_log
    WHERE user_id = p_user_id;
    
    RETURN v_balance;
END;
$$ LANGUAGE plpgsql;

-- Create function to consume credits
CREATE OR REPLACE FUNCTION public.consume_credits(
    p_user_id UUID,
    p_render_id UUID,
    p_amount INTEGER,
    p_reason TEXT
)
RETURNS BOOLEAN AS $$
DECLARE
    v_current_balance INTEGER;
    v_new_balance INTEGER;
BEGIN
    -- Get current balance
    v_current_balance := public.check_user_credits(p_user_id);
    
    -- Check if user has enough credits
    IF v_current_balance < p_amount THEN
        RETURN FALSE;
    END IF;
    
    -- Calculate new balance
    v_new_balance := v_current_balance - p_amount;
    
    -- Insert credit consumption record
    INSERT INTO public.credits_log (user_id, render_id, reason, delta, balance_after)
    VALUES (p_user_id, p_render_id, p_reason, -p_amount, v_new_balance);
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Create function to grant free credit on signup
CREATE OR REPLACE FUNCTION public.grant_signup_credit()
RETURNS TRIGGER AS $$
BEGIN
    -- Grant 1 free credit for new users
    INSERT INTO public.credits_log (user_id, reason, delta, balance_after)
    VALUES (NEW.user_id, 'Signup bonus', 1, 1);
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to grant credit on profile creation
CREATE TRIGGER grant_signup_credit_trigger
    AFTER INSERT ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.grant_signup_credit();

-- Create function to audit actions
CREATE OR REPLACE FUNCTION public.audit_action(
    p_user_id UUID,
    p_action TEXT,
    p_resource_type TEXT DEFAULT NULL,
    p_resource_id UUID DEFAULT NULL,
    p_changes JSONB DEFAULT '{}',
    p_metadata JSONB DEFAULT '{}'
)
RETURNS VOID AS $$
BEGIN
    INSERT INTO public.audit_logs (
        user_id, action, resource_type, resource_id, changes, metadata
    ) VALUES (
        p_user_id, p_action, p_resource_type, p_resource_id, p_changes, p_metadata
    );
END;
$$ LANGUAGE plpgsql;