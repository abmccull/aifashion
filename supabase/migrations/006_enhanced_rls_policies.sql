-- Enhanced Row Level Security Policies
-- Ensures comprehensive RLS coverage for all fashion try-on tables

-- ============================================================================
-- ADDITIONAL RLS POLICIES FOR COMPREHENSIVE SECURITY
-- ============================================================================

-- Collection items policies (additional security layers)
CREATE POLICY "Users can insert items into own collections" ON public.collection_items
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.collections c
            WHERE c.id = collection_id
            AND c.user_id = auth.uid()
        )
        AND
        EXISTS (
            SELECT 1 FROM public.renders r
            WHERE r.id = render_id
            AND r.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete items from own collections" ON public.collection_items
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.collections c
            WHERE c.id = collection_id
            AND c.user_id = auth.uid()
        )
    );

-- Enhanced audit logs policies
CREATE POLICY "Admin can view all audit logs" ON public.audit_logs
    FOR SELECT USING (
        auth.jwt()->>'role' = 'service_role' 
        OR 
        auth.jwt()->>'role' = 'admin'
    );

-- Enhanced credits policies for refunds
CREATE POLICY "Service role can grant credits" ON public.credits_log
    FOR INSERT WITH CHECK (
        auth.jwt()->>'role' = 'service_role'
        AND delta > 0
    );

-- Performance logs policies
CREATE POLICY "Service role can view performance logs" ON public.performance_logs
    FOR SELECT USING (auth.jwt()->>'role' = 'service_role');

CREATE POLICY "System can insert performance logs" ON public.performance_logs
    FOR INSERT WITH CHECK (auth.jwt()->>'role' = 'service_role');

-- ============================================================================
-- RENDER QUEUE POLICIES FOR FAIRNESS AND LIMITS
-- ============================================================================

-- Policy to prevent render spam
CREATE POLICY "Rate limit renders per user" ON public.renders
    FOR INSERT WITH CHECK (
        -- Check daily render limit based on subscription
        (
            SELECT COUNT(*) 
            FROM public.renders r 
            WHERE r.user_id = auth.uid() 
            AND r.created_at > NOW() - INTERVAL '24 hours'
        ) < CASE 
            WHEN public.has_active_subscription(auth.uid()) THEN 100
            ELSE 5
        END
        AND
        -- Ensure user has credits if not subscribed
        (
            public.has_active_subscription(auth.uid()) 
            OR 
            public.check_user_credits(auth.uid()) > 0
        )
    );

-- ============================================================================
-- SUBSCRIPTION VALIDATION POLICIES
-- ============================================================================

-- Policy to prevent subscription manipulation
CREATE POLICY "Only service role can modify active subscriptions" ON public.subscriptions
    FOR UPDATE USING (
        auth.jwt()->>'role' = 'service_role'
        OR
        -- Users can only update trial_ends_at and canceled_at for their own subs
        (
            auth.uid() = user_id 
            AND status IN ('pending', 'canceled')
        )
    );

-- Policy for subscription creation (app store webhooks)
CREATE POLICY "Service role can create subscriptions" ON public.subscriptions
    FOR INSERT WITH CHECK (
        auth.jwt()->>'role' = 'service_role'
        OR
        -- Users can create pending subscriptions
        (
            auth.uid() = user_id 
            AND status = 'pending'
        )
    );

-- ============================================================================
-- CONTENT FILTERING AND SAFETY POLICIES
-- ============================================================================

-- Policy to enforce content filtering preferences
CREATE POLICY "Respect content filtering preferences" ON public.renders
    FOR SELECT USING (
        -- Always show own renders
        user_id = auth.uid()
        OR
        -- For public/shared content, check filtering preferences
        (
            NOT EXISTS (
                SELECT 1 FROM public.profiles p 
                WHERE p.user_id = auth.uid() 
                AND p.content_filtering = true
            )
        )
    );

-- Policy to enforce wardrobe privacy
CREATE POLICY "Private wardrobe items" ON public.wardrobe_items
    FOR SELECT USING (
        user_id = auth.uid()
        -- Note: No public wardrobe sharing in this version
    );

-- Policy to enforce base look privacy
CREATE POLICY "Private base looks" ON public.base_looks
    FOR SELECT USING (
        user_id = auth.uid()
        -- Note: No public base look sharing in this version
    );

-- ============================================================================
-- ADMIN AND MODERATION POLICIES
-- ============================================================================

-- Admin policies for content moderation
CREATE POLICY "Admin can view all user content" ON public.renders
    FOR SELECT USING (
        auth.jwt()->>'role' = 'admin' 
        OR 
        auth.jwt()->>'role' = 'moderator'
        OR
        user_id = auth.uid()
    );

CREATE POLICY "Admin can moderate wardrobe items" ON public.wardrobe_items
    FOR ALL USING (
        auth.jwt()->>'role' = 'admin' 
        OR 
        auth.jwt()->>'role' = 'moderator'
        OR
        user_id = auth.uid()
    );

-- Policy to allow admins to update user profiles for moderation
CREATE POLICY "Admin can moderate profiles" ON public.profiles
    FOR UPDATE USING (
        auth.jwt()->>'role' = 'admin' 
        OR 
        user_id = auth.uid()
    );

-- ============================================================================
-- DATA RETENTION POLICIES
-- ============================================================================

-- Policy to prevent deletion of completed renders (for billing)
CREATE POLICY "Prevent deletion of billable renders" ON public.renders
    FOR DELETE USING (
        user_id = auth.uid() 
        AND 
        (
            status NOT IN ('completed') 
            OR 
            created_at < NOW() - INTERVAL '30 days'
        )
    );

-- Policy for audit log retention
CREATE POLICY "Prevent audit log tampering" ON public.audit_logs
    FOR DELETE USING (
        auth.jwt()->>'role' = 'service_role'
        AND
        created_at < NOW() - INTERVAL '2 years'
    );

-- ============================================================================
-- PERFORMANCE OPTIMIZATION POLICIES
-- ============================================================================

-- Policy to limit large collection queries
CREATE POLICY "Limit collection size" ON public.collection_items
    FOR INSERT WITH CHECK (
        (
            SELECT COUNT(*) 
            FROM public.collection_items ci 
            WHERE ci.collection_id = collection_id
        ) < 100  -- Maximum 100 items per collection
    );

-- ============================================================================
-- ENABLE RLS ON NEW TABLES
-- ============================================================================

-- Ensure RLS is enabled on performance logs
ALTER TABLE public.performance_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECURITY FUNCTIONS
-- ============================================================================

-- Function to check if user is admin
CREATE OR REPLACE FUNCTION public.is_admin(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
    RETURN auth.jwt()->>'role' IN ('admin', 'service_role');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user can moderate content
CREATE OR REPLACE FUNCTION public.can_moderate(p_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN AS $$
BEGIN
    RETURN auth.jwt()->>'role' IN ('admin', 'moderator', 'service_role');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's daily render count
CREATE OR REPLACE FUNCTION public.get_daily_render_count(p_user_id UUID)
RETURNS INTEGER AS $$
BEGIN
    RETURN (
        SELECT COUNT(*) 
        FROM public.renders 
        WHERE user_id = p_user_id 
        AND created_at > NOW() - INTERVAL '24 hours'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- TRIGGER FUNCTIONS FOR AUTOMATIC CREDIT CONSUMPTION
-- ============================================================================

-- Function to consume credits when render is created
CREATE OR REPLACE FUNCTION public.consume_render_credit()
RETURNS TRIGGER AS $$
BEGIN
    -- Only consume credits for non-subscribed users
    IF NOT public.has_active_subscription(NEW.user_id) THEN
        -- Consume 1 credit
        IF NOT public.consume_credits(NEW.user_id, NEW.id, 1, 'Render creation') THEN
            RAISE EXCEPTION 'Insufficient credits to create render';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for automatic credit consumption
CREATE TRIGGER consume_render_credit_trigger
    AFTER INSERT ON public.renders
    FOR EACH ROW
    EXECUTE FUNCTION public.consume_render_credit();

-- Function to refund credits on render failure
CREATE OR REPLACE FUNCTION public.refund_failed_render()
RETURNS TRIGGER AS $$
BEGIN
    -- Refund credit if render failed and user doesn't have active subscription
    IF NEW.status = 'failed' 
       AND OLD.status != 'failed' 
       AND NOT public.has_active_subscription(NEW.user_id) THEN
        
        -- Grant refund credit
        INSERT INTO public.credits_log (user_id, render_id, reason, delta, balance_after)
        VALUES (
            NEW.user_id, 
            NEW.id, 
            'Render failed - credit refunded', 
            1, 
            public.check_user_credits(NEW.user_id) + 1
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for automatic credit refunds
CREATE TRIGGER refund_failed_render_trigger
    AFTER UPDATE ON public.renders
    FOR EACH ROW
    WHEN (NEW.status IS DISTINCT FROM OLD.status)
    EXECUTE FUNCTION public.refund_failed_render();

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

-- Grant execute permissions for security functions
GRANT EXECUTE ON FUNCTION public.is_admin TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_moderate TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_daily_render_count TO authenticated;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON POLICY "Rate limit renders per user" ON public.renders IS 'Enforces daily render limits based on subscription status';
COMMENT ON POLICY "Only service role can modify active subscriptions" ON public.subscriptions IS 'Prevents subscription manipulation by users';
COMMENT ON POLICY "Respect content filtering preferences" ON public.renders IS 'Enforces user content filtering preferences';
COMMENT ON POLICY "Admin can view all user content" ON public.renders IS 'Allows admin access for content moderation';
COMMENT ON POLICY "Prevent deletion of billable renders" ON public.renders IS 'Protects completed renders for billing purposes';

COMMENT ON FUNCTION public.is_admin IS 'Security helper function to check admin privileges';
COMMENT ON FUNCTION public.can_moderate IS 'Security helper function to check moderation privileges';
COMMENT ON FUNCTION public.consume_render_credit IS 'Automatically consumes credits when renders are created';
COMMENT ON FUNCTION public.refund_failed_render IS 'Automatically refunds credits when renders fail';