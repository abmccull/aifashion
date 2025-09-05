-- Enable Row Level Security on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.base_looks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wardrobe_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.renders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credits_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_items ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "Users can view own profile" ON public.profiles
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Subscriptions policies
CREATE POLICY "Users can view own subscriptions" ON public.subscriptions
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage subscriptions" ON public.subscriptions
    FOR ALL USING (auth.jwt()->>'role' = 'service_role');

-- Base looks policies
CREATE POLICY "Users can view own base looks" ON public.base_looks
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own base looks" ON public.base_looks
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own base looks" ON public.base_looks
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own base looks" ON public.base_looks
    FOR DELETE USING (auth.uid() = user_id);

-- Wardrobe items policies
CREATE POLICY "Users can view own wardrobe items" ON public.wardrobe_items
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own wardrobe items" ON public.wardrobe_items
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own wardrobe items" ON public.wardrobe_items
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own wardrobe items" ON public.wardrobe_items
    FOR DELETE USING (auth.uid() = user_id);

-- Renders policies
CREATE POLICY "Users can view own renders" ON public.renders
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own renders" ON public.renders
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own renders" ON public.renders
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own renders" ON public.renders
    FOR DELETE USING (auth.uid() = user_id);

-- Credits log policies
CREATE POLICY "Users can view own credits" ON public.credits_log
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage credits" ON public.credits_log
    FOR ALL USING (auth.jwt()->>'role' = 'service_role');

-- Audit logs policies
CREATE POLICY "Users can view own audit logs" ON public.audit_logs
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Service role can insert audit logs" ON public.audit_logs
    FOR INSERT WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- User preferences policies
CREATE POLICY "Users can view own preferences" ON public.user_preferences
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own preferences" ON public.user_preferences
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own preferences" ON public.user_preferences
    FOR UPDATE USING (auth.uid() = user_id);

-- Collections policies
CREATE POLICY "Users can view own collections" ON public.collections
    FOR SELECT USING (auth.uid() = user_id OR is_public = true);

CREATE POLICY "Users can insert own collections" ON public.collections
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own collections" ON public.collections
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own collections" ON public.collections
    FOR DELETE USING (auth.uid() = user_id);

-- Collection items policies
CREATE POLICY "Users can view collection items" ON public.collection_items
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM public.collections c
            WHERE c.id = collection_id
            AND (c.user_id = auth.uid() OR c.is_public = true)
        )
    );

CREATE POLICY "Users can manage own collection items" ON public.collection_items
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM public.collections c
            WHERE c.id = collection_id
            AND c.user_id = auth.uid()
        )
    );

-- Create function to check subscription status
CREATE OR REPLACE FUNCTION public.has_active_subscription(p_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.subscriptions
        WHERE user_id = p_user_id
        AND status = 'active'
        AND (renews_at IS NULL OR renews_at > NOW())
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create function to check render limits
CREATE OR REPLACE FUNCTION public.check_render_limit(p_user_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
    v_render_count INTEGER;
    v_has_subscription BOOLEAN;
    v_free_credit INTEGER;
BEGIN
    -- Check if user has active subscription
    v_has_subscription := public.has_active_subscription(p_user_id);
    
    IF v_has_subscription THEN
        -- Check 24-hour render limit for subscribers (100 renders)
        SELECT COUNT(*) INTO v_render_count
        FROM public.renders
        WHERE user_id = p_user_id
        AND created_at > NOW() - INTERVAL '24 hours'
        AND status IN ('completed', 'processing', 'pending');
        
        RETURN v_render_count < 100;
    ELSE
        -- Check if user has free credits
        v_free_credit := public.check_user_credits(p_user_id);
        RETURN v_free_credit > 0;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add policy to enforce render limits
CREATE POLICY "Enforce render limits" ON public.renders
    FOR INSERT WITH CHECK (
        public.check_render_limit(auth.uid())
    );

-- Create view for user statistics
CREATE OR REPLACE VIEW public.user_stats AS
SELECT 
    u.id as user_id,
    p.display_name,
    p.height_cm,
    p.created_at as joined_at,
    COALESCE(s.status, 'free') as subscription_status,
    s.platform as subscription_platform,
    s.renews_at,
    (SELECT COUNT(*) FROM public.base_looks bl WHERE bl.user_id = u.id AND NOT bl.is_archived) as base_looks_count,
    (SELECT COUNT(*) FROM public.wardrobe_items wi WHERE wi.user_id = u.id AND NOT wi.is_archived) as wardrobe_items_count,
    (SELECT COUNT(*) FROM public.renders r WHERE r.user_id = u.id AND r.status = 'completed') as renders_completed,
    (SELECT COUNT(*) FROM public.renders r WHERE r.user_id = u.id AND r.created_at > NOW() - INTERVAL '24 hours') as renders_24h,
    public.check_user_credits(u.id) as credit_balance,
    public.has_active_subscription(u.id) as has_active_subscription
FROM auth.users u
LEFT JOIN public.profiles p ON u.id = p.user_id
LEFT JOIN public.subscriptions s ON u.id = s.user_id AND s.status = 'active';

-- Grant access to the view
GRANT SELECT ON public.user_stats TO authenticated;

-- Create policy for user stats view
CREATE POLICY "Users can view own stats" ON public.user_stats
    FOR SELECT USING (user_id = auth.uid());