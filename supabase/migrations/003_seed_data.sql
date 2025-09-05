-- This migration adds initial seed data for development and testing
-- Only run this in development environments

-- Create test user (if not exists)
-- Note: In production, users will be created through Supabase Auth
DO $$
BEGIN
    -- Check if we're in a development environment
    IF current_database() LIKE '%staging%' OR current_database() LIKE '%dev%' OR current_database() LIKE '%local%' THEN
        
        -- Insert sample wardrobe item types metadata
        INSERT INTO public.wardrobe_items (
            id,
            user_id,
            name,
            image_url,
            type,
            color,
            metadata
        )
        SELECT
            uuid_generate_v4(),
            auth.uid(),
            'Sample ' || type::text,
            'https://via.placeholder.com/400x600',
            type,
            'neutral',
            jsonb_build_object(
                'sample', true,
                'created_by', 'seed_migration'
            )
        FROM unnest(enum_range(NULL::wardrobe_item_type)) AS type
        WHERE auth.uid() IS NOT NULL
        ON CONFLICT DO NOTHING;
        
    END IF;
END $$;

-- Create function to generate sample data for a user
CREATE OR REPLACE FUNCTION public.generate_sample_data(p_user_id UUID)
RETURNS VOID AS $$
BEGIN
    -- Create sample base look
    INSERT INTO public.base_looks (user_id, name, image_url, is_primary, pose_meta)
    VALUES (
        p_user_id,
        'Primary Look',
        'https://via.placeholder.com/400x600/FF6B35/FFFFFF?text=Base+Look',
        true,
        jsonb_build_object(
            'pose_type', 'standing',
            'confidence', 0.95,
            'keypoints', jsonb_build_array()
        )
    );
    
    -- Create sample wardrobe items
    INSERT INTO public.wardrobe_items (user_id, name, image_url, type, color, brand)
    VALUES 
        (p_user_id, 'Classic White Shirt', 'https://via.placeholder.com/400x600/FFFFFF/000000?text=White+Shirt', 'shirt', 'white', 'Sample Brand'),
        (p_user_id, 'Blue Jeans', 'https://via.placeholder.com/400x600/4169E1/FFFFFF?text=Blue+Jeans', 'pants', 'blue', 'Sample Brand'),
        (p_user_id, 'Black Dress', 'https://via.placeholder.com/400x600/000000/FFFFFF?text=Black+Dress', 'dress', 'black', 'Sample Brand');
    
    -- Create sample collection
    INSERT INTO public.collections (user_id, name, description)
    VALUES (p_user_id, 'My Favorites', 'A collection of my favorite outfits');
    
    -- Set user preferences
    INSERT INTO public.user_preferences (user_id)
    VALUES (p_user_id)
    ON CONFLICT (user_id) DO NOTHING;
    
END;
$$ LANGUAGE plpgsql;

-- Create function to clean up test data
CREATE OR REPLACE FUNCTION public.cleanup_test_data()
RETURNS VOID AS $$
BEGIN
    -- Delete all data marked as sample
    DELETE FROM public.wardrobe_items WHERE metadata->>'sample' = 'true';
    DELETE FROM public.renders WHERE metadata->>'test' = 'true';
    
    -- Reset sequences if needed
    -- ALTER SEQUENCE renders_id_seq RESTART WITH 1;
    
    RAISE NOTICE 'Test data cleaned up successfully';
END;
$$ LANGUAGE plpgsql;

-- Create development helper functions
CREATE OR REPLACE FUNCTION public.grant_test_credits(p_user_id UUID, p_amount INTEGER DEFAULT 10)
RETURNS VOID AS $$
BEGIN
    INSERT INTO public.credits_log (user_id, reason, delta, balance_after)
    VALUES (
        p_user_id, 
        'Test credits granted', 
        p_amount, 
        public.check_user_credits(p_user_id) + p_amount
    );
END;
$$ LANGUAGE plpgsql;

-- Create function to simulate subscription
CREATE OR REPLACE FUNCTION public.grant_test_subscription(p_user_id UUID, p_days INTEGER DEFAULT 30)
RETURNS VOID AS $$
BEGIN
    INSERT INTO public.subscriptions (
        user_id,
        status,
        platform,
        product_id,
        price_amount,
        renews_at
    ) VALUES (
        p_user_id,
        'active',
        'web',
        'test_subscription',
        9.99,
        NOW() + (p_days || ' days')::INTERVAL
    )
    ON CONFLICT (user_id, platform, original_transaction_id) 
    DO UPDATE SET
        status = 'active',
        renews_at = NOW() + (p_days || ' days')::INTERVAL,
        updated_at = NOW();
END;
$$ LANGUAGE plpgsql;

-- Comments for documentation
COMMENT ON FUNCTION public.generate_sample_data IS 'Generates sample data for a user in development environment';
COMMENT ON FUNCTION public.cleanup_test_data IS 'Removes all test/sample data from the database';
COMMENT ON FUNCTION public.grant_test_credits IS 'Grants test credits to a user for development testing';
COMMENT ON FUNCTION public.grant_test_subscription IS 'Grants a test subscription to a user for development testing';
COMMENT ON TABLE public.profiles IS 'User profiles extending Supabase auth.users';
COMMENT ON TABLE public.subscriptions IS 'User subscription and billing information';
COMMENT ON TABLE public.base_looks IS 'User base photos for virtual try-on';
COMMENT ON TABLE public.wardrobe_items IS 'Clothing items in user wardrobe';
COMMENT ON TABLE public.renders IS 'AI-generated try-on renders';
COMMENT ON TABLE public.credits_log IS 'Credit transaction history for free users';
COMMENT ON TABLE public.audit_logs IS 'Audit trail for user actions';
COMMENT ON TABLE public.collections IS 'User-created collections of renders';
COMMENT ON VIEW public.user_stats IS 'Aggregated user statistics and metrics';