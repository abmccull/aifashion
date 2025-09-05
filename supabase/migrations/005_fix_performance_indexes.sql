-- Fix Performance Optimization Migration
-- Corrects table name mismatches and removes references to non-existent tables

-- ============================================================================
-- DROP INCORRECT INDEXES
-- ============================================================================

-- Drop indexes that reference non-existent tables
DROP INDEX IF EXISTS idx_wardrobe_user_favorite;
DROP INDEX IF EXISTS idx_wardrobe_category_created; 
DROP INDEX IF EXISTS idx_users_subscription_status;
DROP INDEX IF EXISTS idx_renders_garment_id;
DROP INDEX IF EXISTS idx_base_looks_image_hash;
DROP INDEX IF EXISTS idx_wardrobe_user_category_favorite;

-- Drop materialized views that reference non-existent tables/columns
DROP MATERIALIZED VIEW IF EXISTS user_stats;
DROP MATERIALIZED VIEW IF EXISTS popular_garments;
DROP MATERIALIZED VIEW IF EXISTS system_performance_stats;

-- Drop views that reference non-existent tables
DROP VIEW IF EXISTS user_wardrobe_fast;
DROP VIEW IF EXISTS user_renders_fast;

-- Drop non-existent table references
DROP TABLE IF EXISTS performance_logs;

-- ============================================================================
-- CORRECT PERFORMANCE INDEXES
-- ============================================================================

-- Index for wardrobe_items table - user and favorite items
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_user_favorite
ON public.wardrobe_items (user_id, is_favorite, created_at DESC);

-- Index for renders table - wardrobe_item_id queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_wardrobe_item_id
ON public.renders (wardrobe_item_id);

-- Composite indexes for common query patterns
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_user_type_favorite
ON public.wardrobe_items (user_id, type, is_favorite, created_at DESC);

-- ============================================================================
-- CORRECTED MATERIALIZED VIEWS FOR STATISTICS
-- ============================================================================

-- Corrected user statistics materialized view
CREATE MATERIALIZED VIEW IF NOT EXISTS user_stats_corrected AS
SELECT 
    p.user_id,
    p.display_name,
    p.created_at as user_created_at,
    s.status as subscription_status,
    s.platform as subscription_platform,
    s.renews_at,
    COUNT(DISTINCT r.id) as total_renders,
    COUNT(DISTINCT CASE WHEN r.status = 'completed' THEN r.id END) as completed_renders,
    COUNT(DISTINCT CASE WHEN r.status = 'failed' THEN r.id END) as failed_renders,
    COUNT(DISTINCT wi.id) as wardrobe_items,
    COUNT(DISTINCT CASE WHEN wi.is_favorite = true THEN wi.id END) as favorite_items,
    COUNT(DISTINCT bl.id) as base_looks,
    COUNT(DISTINCT CASE WHEN bl.is_primary = true THEN bl.id END) as primary_looks,
    AVG(CASE WHEN r.compute_ms IS NOT NULL THEN r.compute_ms END) as avg_processing_time_ms,
    MAX(r.created_at) as last_render_date,
    MAX(wi.created_at) as last_wardrobe_addition,
    CURRENT_TIMESTAMP as stats_updated_at
FROM public.profiles p
LEFT JOIN public.subscriptions s ON p.user_id = s.user_id AND s.status = 'active'
LEFT JOIN public.renders r ON p.user_id = r.user_id
LEFT JOIN public.wardrobe_items wi ON p.user_id = wi.user_id  
LEFT JOIN public.base_looks bl ON p.user_id = bl.user_id
GROUP BY p.user_id, p.display_name, p.created_at, s.status, s.platform, s.renews_at;

-- Create index on corrected materialized view
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_stats_corrected_user_id ON user_stats_corrected (user_id);
CREATE INDEX IF NOT EXISTS idx_user_stats_corrected_subscription ON user_stats_corrected (subscription_status);
CREATE INDEX IF NOT EXISTS idx_user_stats_corrected_total_renders ON user_stats_corrected (total_renders DESC);

-- Popular wardrobe items materialized view
CREATE MATERIALIZED VIEW IF NOT EXISTS popular_wardrobe_items AS
SELECT 
    wi.id as item_id,
    wi.name,
    wi.type,
    wi.brand,
    wi.color,
    wi.size,
    COUNT(DISTINCT r.id) as total_renders,
    COUNT(DISTINCT r.user_id) as unique_users,
    COUNT(DISTINCT CASE WHEN r.status = 'completed' THEN r.id END) as successful_renders,
    AVG(CASE WHEN r.compute_ms IS NOT NULL THEN r.compute_ms END) as avg_processing_time_ms,
    COUNT(DISTINCT CASE WHEN wi.is_favorite = true THEN r.user_id END) as favorited_by_users,
    (COUNT(DISTINCT r.id)::float / GREATEST(EXTRACT(days FROM (CURRENT_TIMESTAMP - MIN(r.created_at))), 1)) as renders_per_day,
    CURRENT_TIMESTAMP as stats_updated_at
FROM public.wardrobe_items wi
LEFT JOIN public.renders r ON wi.id = r.wardrobe_item_id
WHERE wi.created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
GROUP BY wi.id, wi.name, wi.type, wi.brand, wi.color, wi.size
HAVING COUNT(DISTINCT r.id) > 0
ORDER BY total_renders DESC, unique_users DESC;

-- Create indexes on popular items view
CREATE INDEX IF NOT EXISTS idx_popular_wardrobe_items_type ON popular_wardrobe_items (type, total_renders DESC);
CREATE INDEX IF NOT EXISTS idx_popular_wardrobe_items_renders ON popular_wardrobe_items (total_renders DESC);
CREATE INDEX IF NOT EXISTS idx_popular_wardrobe_items_users ON popular_wardrobe_items (unique_users DESC);

-- System performance metrics materialized view (corrected)
CREATE MATERIALIZED VIEW IF NOT EXISTS system_performance_stats_corrected AS
SELECT 
    DATE_TRUNC('hour', r.created_at) as hour_bucket,
    COUNT(*) as total_renders,
    COUNT(CASE WHEN r.status = 'completed' THEN 1 END) as completed_renders,
    COUNT(CASE WHEN r.status = 'failed' THEN 1 END) as failed_renders,
    COUNT(CASE WHEN r.status = 'processing' THEN 1 END) as processing_renders,
    AVG(CASE WHEN r.compute_ms IS NOT NULL THEN r.compute_ms END) as avg_processing_time_ms,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY r.compute_ms) as median_processing_time_ms,
    PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY r.compute_ms) as p95_processing_time_ms,
    PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY r.compute_ms) as p99_processing_time_ms,
    MIN(r.compute_ms) as min_processing_time_ms,
    MAX(r.compute_ms) as max_processing_time_ms,
    (COUNT(CASE WHEN r.status = 'completed' THEN 1 END)::float / NULLIF(COUNT(*), 0)) * 100 as success_rate_percent
FROM public.renders r
WHERE r.created_at > CURRENT_TIMESTAMP - INTERVAL '7 days'
GROUP BY DATE_TRUNC('hour', r.created_at)
ORDER BY hour_bucket DESC;

-- Create index on performance stats
CREATE INDEX IF NOT EXISTS idx_system_performance_corrected_hour ON system_performance_stats_corrected (hour_bucket DESC);

-- ============================================================================
-- CORRECTED FUNCTIONS FOR MATERIALIZED VIEW REFRESH
-- ============================================================================

-- Function to refresh corrected user stats
CREATE OR REPLACE FUNCTION refresh_user_stats_corrected()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY user_stats_corrected;
    PERFORM pg_notify('materialized_view_refreshed', 'user_stats_corrected');
END;
$$ LANGUAGE plpgsql;

-- Function to refresh popular wardrobe items
CREATE OR REPLACE FUNCTION refresh_popular_wardrobe_items()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY popular_wardrobe_items;
    PERFORM pg_notify('materialized_view_refreshed', 'popular_wardrobe_items');
END;
$$ LANGUAGE plpgsql;

-- Function to refresh system performance stats (corrected)
CREATE OR REPLACE FUNCTION refresh_system_performance_stats_corrected()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY system_performance_stats_corrected;
    PERFORM pg_notify('materialized_view_refreshed', 'system_performance_stats_corrected');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- CORRECTED QUERY RESULT CACHING VIEWS
-- ============================================================================

-- Fast lookup view for user wardrobe with corrected data
CREATE OR REPLACE VIEW user_wardrobe_fast_corrected AS
SELECT 
    wi.*,
    COALESCE(s.status, 'free') as subscription_status,
    COUNT(r.id) as render_count,
    MAX(r.created_at) as last_used,
    CASE 
        WHEN COUNT(r.id) > 10 THEN 'high'
        WHEN COUNT(r.id) > 5 THEN 'medium'
        ELSE 'low'
    END as usage_frequency
FROM public.wardrobe_items wi
LEFT JOIN public.profiles p ON wi.user_id = p.user_id
LEFT JOIN public.subscriptions s ON p.user_id = s.user_id AND s.status = 'active'
LEFT JOIN public.renders r ON wi.id = r.wardrobe_item_id AND r.status = 'completed'
GROUP BY wi.id, wi.user_id, wi.name, wi.type, wi.color, wi.brand, wi.size, 
         wi.image_url, wi.thumbnail_url, wi.processed_url, wi.is_favorite, 
         wi.metadata, wi.created_at, wi.updated_at, s.status;

-- Fast lookup view for user renders with corrected data
CREATE OR REPLACE VIEW user_renders_fast_corrected AS
SELECT 
    r.*,
    wi.name as wardrobe_item_name,
    wi.type as wardrobe_item_type,
    bl.image_url as base_look_image,
    COALESCE(s.status, 'free') as subscription_status,
    CASE 
        WHEN r.compute_ms IS NULL THEN 'unknown'
        WHEN r.compute_ms < 1000 THEN 'fast'
        WHEN r.compute_ms < 3000 THEN 'medium'
        ELSE 'slow'
    END as processing_speed
FROM public.renders r
LEFT JOIN public.profiles p ON r.user_id = p.user_id
LEFT JOIN public.subscriptions s ON p.user_id = s.user_id AND s.status = 'active'
LEFT JOIN public.wardrobe_items wi ON r.wardrobe_item_id = wi.id
LEFT JOIN public.base_looks bl ON r.base_look_id = bl.id;

-- ============================================================================
-- PERFORMANCE MONITORING TRIGGERS (CORRECTED)
-- ============================================================================

-- Create performance logs table with correct structure
CREATE TABLE IF NOT EXISTS public.performance_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    event_type VARCHAR(50) NOT NULL,
    user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index on performance logs
CREATE INDEX IF NOT EXISTS idx_performance_logs_type_created 
ON public.performance_logs (event_type, created_at DESC);

-- Function to log slow renders (corrected)
CREATE OR REPLACE FUNCTION log_slow_render_corrected()
RETURNS trigger AS $$
BEGIN
    -- Log renders that take longer than 5 seconds
    IF NEW.compute_ms IS NOT NULL AND NEW.compute_ms > 5000 THEN
        INSERT INTO public.performance_logs (
            event_type,
            user_id,
            metadata,
            created_at
        ) VALUES (
            'slow_render',
            NEW.user_id,
            jsonb_build_object(
                'render_id', NEW.id,
                'processing_time_ms', NEW.compute_ms,
                'wardrobe_item_id', NEW.wardrobe_item_id,
                'base_look_id', NEW.base_look_id
            ),
            NOW()
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for slow render logging (corrected)
DROP TRIGGER IF EXISTS trigger_log_slow_render ON public.renders;
DROP TRIGGER IF EXISTS trigger_log_slow_render_corrected ON public.renders;
CREATE TRIGGER trigger_log_slow_render_corrected
    AFTER UPDATE ON public.renders
    FOR EACH ROW
    WHEN (NEW.compute_ms IS DISTINCT FROM OLD.compute_ms)
    EXECUTE FUNCTION log_slow_render_corrected();

-- ============================================================================
-- REMOVE INCORRECT CRON JOBS AND CREATE CORRECTED ONES
-- ============================================================================

-- Remove old cron jobs
SELECT cron.unschedule('refresh-user-stats');
SELECT cron.unschedule('refresh-popular-garments');
SELECT cron.unschedule('refresh-performance-stats');

-- Schedule corrected materialized view refreshes
-- Refresh user stats every 15 minutes
SELECT cron.schedule('refresh-user-stats-corrected', '*/15 * * * *', 'SELECT refresh_user_stats_corrected();');

-- Refresh popular wardrobe items every 30 minutes
SELECT cron.schedule('refresh-popular-wardrobe-items', '*/30 * * * *', 'SELECT refresh_popular_wardrobe_items();');

-- Refresh system performance stats every 5 minutes
SELECT cron.schedule('refresh-performance-stats-corrected', '*/5 * * * *', 'SELECT refresh_system_performance_stats_corrected();');

-- ============================================================================
-- CORRECTED VACUUM AND ANALYZE SCHEDULE
-- ============================================================================

-- Remove old vacuum jobs
SELECT cron.unschedule('vacuum-analyze-wardrobe');
SELECT cron.unschedule('vacuum-analyze-users');

-- Schedule regular maintenance with correct table names
SELECT cron.schedule('vacuum-analyze-wardrobe-items', '15 3 * * *', 'VACUUM ANALYZE public.wardrobe_items;');
SELECT cron.schedule('vacuum-analyze-profiles', '45 3 * * *', 'VACUUM ANALYZE public.profiles;');

-- ============================================================================
-- PERFORMANCE VALIDATION (CORRECTED)
-- ============================================================================

-- Create function to validate query performance (corrected)
CREATE OR REPLACE FUNCTION validate_query_performance_corrected()
RETURNS TABLE(
    query_name TEXT,
    execution_time_ms NUMERIC,
    status TEXT
) AS $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
    test_user_id UUID := '00000000-0000-0000-0000-000000000001'::UUID;
BEGIN
    -- Test user renders query
    start_time := clock_timestamp();
    PERFORM COUNT(*) FROM public.renders WHERE user_id = test_user_id;
    end_time := clock_timestamp();
    
    query_name := 'user_renders_lookup';
    execution_time_ms := EXTRACT(epoch FROM (end_time - start_time)) * 1000;
    status := CASE WHEN execution_time_ms < 100 THEN 'PASS' ELSE 'SLOW' END;
    RETURN NEXT;
    
    -- Test wardrobe query
    start_time := clock_timestamp();
    PERFORM COUNT(*) FROM public.wardrobe_items WHERE user_id = test_user_id AND is_favorite = true;
    end_time := clock_timestamp();
    
    query_name := 'user_favorites_lookup';
    execution_time_ms := EXTRACT(epoch FROM (end_time - start_time)) * 1000;
    status := CASE WHEN execution_time_ms < 100 THEN 'PASS' ELSE 'SLOW' END;
    RETURN NEXT;
    
    -- Test base looks query
    start_time := clock_timestamp();
    PERFORM * FROM public.base_looks WHERE user_id = test_user_id AND is_primary = true LIMIT 1;
    end_time := clock_timestamp();
    
    query_name := 'primary_base_look_lookup';
    execution_time_ms := EXTRACT(epoch FROM (end_time - start_time)) * 1000;
    status := CASE WHEN execution_time_ms < 50 THEN 'PASS' ELSE 'SLOW' END;
    RETURN NEXT;
    
END;
$$ LANGUAGE plpgsql;

-- Initial refresh of corrected materialized views
REFRESH MATERIALIZED VIEW user_stats_corrected;
REFRESH MATERIALIZED VIEW popular_wardrobe_items;  
REFRESH MATERIALIZED VIEW system_performance_stats_corrected;

-- Grant permissions
GRANT SELECT ON user_stats_corrected TO authenticated;
GRANT SELECT ON popular_wardrobe_items TO authenticated;
GRANT SELECT ON system_performance_stats_corrected TO authenticated;
GRANT SELECT ON user_wardrobe_fast_corrected TO authenticated;
GRANT SELECT ON user_renders_fast_corrected TO authenticated;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON INDEX idx_wardrobe_items_user_favorite IS 'Optimizes favorite wardrobe item queries (corrected)';
COMMENT ON INDEX idx_renders_wardrobe_item_id IS 'Optimizes render lookup by wardrobe item';
COMMENT ON INDEX idx_wardrobe_items_user_type_favorite IS 'Composite index for wardrobe filtering queries';

COMMENT ON MATERIALIZED VIEW user_stats_corrected IS 'Pre-computed user statistics for dashboard performance (corrected schema)';
COMMENT ON MATERIALIZED VIEW popular_wardrobe_items IS 'Trending and popular wardrobe item analytics';
COMMENT ON MATERIALIZED VIEW system_performance_stats_corrected IS 'System performance metrics by hour (corrected schema)';

COMMENT ON FUNCTION refresh_user_stats_corrected IS 'Refreshes corrected user statistics materialized view';
COMMENT ON FUNCTION refresh_popular_wardrobe_items IS 'Refreshes popular wardrobe items materialized view';
COMMENT ON FUNCTION refresh_system_performance_stats_corrected IS 'Refreshes corrected system performance materialized view';