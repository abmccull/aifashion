-- Performance Optimization Migration
-- Creates indexes, materialized views, and optimizations for sub-100ms API responses

-- ============================================================================
-- PERFORMANCE INDEXES
-- ============================================================================

-- Index for renders table - user and creation date queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_user_created 
ON public.renders (user_id, created_at DESC);

-- Index for base_looks table - user and primary look queries  
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_looks_user_primary
ON public.base_looks (user_id, is_primary, created_at DESC);

-- Index for wardrobe table - user and favorite items
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_user_favorite
ON public.wardrobe (user_id, is_favorite, created_at DESC);

-- Additional performance indexes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_status_created
ON public.renders (status, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_category_created
ON public.wardrobe (category, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_subscription_status
ON public.users (subscription_status, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_garment_id
ON public.renders (garment_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_looks_image_hash
ON public.base_looks (image_hash);

-- Composite indexes for common query patterns
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_user_status_created
ON public.renders (user_id, status, created_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_user_category_favorite
ON public.wardrobe (user_id, category, is_favorite, created_at DESC);

-- ============================================================================
-- MATERIALIZED VIEWS FOR STATISTICS
-- ============================================================================

-- User statistics materialized view
CREATE MATERIALIZED VIEW IF NOT EXISTS user_stats AS
SELECT 
    u.id as user_id,
    u.email,
    u.subscription_status,
    u.created_at as user_created_at,
    COUNT(DISTINCT r.id) as total_renders,
    COUNT(DISTINCT CASE WHEN r.status = 'completed' THEN r.id END) as completed_renders,
    COUNT(DISTINCT CASE WHEN r.status = 'failed' THEN r.id END) as failed_renders,
    COUNT(DISTINCT w.id) as wardrobe_items,
    COUNT(DISTINCT CASE WHEN w.is_favorite = true THEN w.id END) as favorite_items,
    COUNT(DISTINCT bl.id) as base_looks,
    COUNT(DISTINCT CASE WHEN bl.is_primary = true THEN bl.id END) as primary_looks,
    AVG(CASE WHEN r.processing_time_ms IS NOT NULL THEN r.processing_time_ms END) as avg_processing_time_ms,
    MAX(r.created_at) as last_render_date,
    MAX(w.created_at) as last_wardrobe_addition,
    CURRENT_TIMESTAMP as stats_updated_at
FROM public.users u
LEFT JOIN public.renders r ON u.id = r.user_id
LEFT JOIN public.wardrobe w ON u.id = w.user_id  
LEFT JOIN public.base_looks bl ON u.id = bl.user_id
GROUP BY u.id, u.email, u.subscription_status, u.created_at;

-- Create index on materialized view
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_stats_user_id ON user_stats (user_id);
CREATE INDEX IF NOT EXISTS idx_user_stats_subscription ON user_stats (subscription_status);
CREATE INDEX IF NOT EXISTS idx_user_stats_total_renders ON user_stats (total_renders DESC);

-- Popular garments materialized view
CREATE MATERIALIZED VIEW IF NOT EXISTS popular_garments AS
SELECT 
    w.id as garment_id,
    w.name,
    w.category,
    w.subcategory,
    w.brand,
    w.color,
    w.size,
    COUNT(DISTINCT r.id) as total_renders,
    COUNT(DISTINCT r.user_id) as unique_users,
    COUNT(DISTINCT CASE WHEN r.status = 'completed' THEN r.id END) as successful_renders,
    AVG(CASE WHEN r.processing_time_ms IS NOT NULL THEN r.processing_time_ms END) as avg_processing_time_ms,
    COUNT(DISTINCT CASE WHEN w.is_favorite = true THEN r.user_id END) as favorited_by_users,
    (COUNT(DISTINCT r.id)::float / GREATEST(EXTRACT(days FROM (CURRENT_TIMESTAMP - MIN(r.created_at))), 1)) as renders_per_day,
    CURRENT_TIMESTAMP as stats_updated_at
FROM public.wardrobe w
LEFT JOIN public.renders r ON w.id = r.garment_id
WHERE w.created_at > CURRENT_TIMESTAMP - INTERVAL '30 days'
GROUP BY w.id, w.name, w.category, w.subcategory, w.brand, w.color, w.size
HAVING COUNT(DISTINCT r.id) > 0
ORDER BY total_renders DESC, unique_users DESC;

-- Create indexes on popular garments view
CREATE INDEX IF NOT EXISTS idx_popular_garments_category ON popular_garments (category, total_renders DESC);
CREATE INDEX IF NOT EXISTS idx_popular_garments_renders ON popular_garments (total_renders DESC);
CREATE INDEX IF NOT EXISTS idx_popular_garments_users ON popular_garments (unique_users DESC);

-- System performance metrics materialized view
CREATE MATERIALIZED VIEW IF NOT EXISTS system_performance_stats AS
SELECT 
    DATE_TRUNC('hour', r.created_at) as hour_bucket,
    COUNT(*) as total_renders,
    COUNT(CASE WHEN r.status = 'completed' THEN 1 END) as completed_renders,
    COUNT(CASE WHEN r.status = 'failed' THEN 1 END) as failed_renders,
    COUNT(CASE WHEN r.status = 'processing' THEN 1 END) as processing_renders,
    AVG(CASE WHEN r.processing_time_ms IS NOT NULL THEN r.processing_time_ms END) as avg_processing_time_ms,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY r.processing_time_ms) as median_processing_time_ms,
    PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY r.processing_time_ms) as p95_processing_time_ms,
    PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY r.processing_time_ms) as p99_processing_time_ms,
    MIN(r.processing_time_ms) as min_processing_time_ms,
    MAX(r.processing_time_ms) as max_processing_time_ms,
    (COUNT(CASE WHEN r.status = 'completed' THEN 1 END)::float / NULLIF(COUNT(*), 0)) * 100 as success_rate_percent
FROM public.renders r
WHERE r.created_at > CURRENT_TIMESTAMP - INTERVAL '7 days'
GROUP BY DATE_TRUNC('hour', r.created_at)
ORDER BY hour_bucket DESC;

-- Create index on performance stats
CREATE INDEX IF NOT EXISTS idx_system_performance_hour ON system_performance_stats (hour_bucket DESC);

-- ============================================================================
-- FUNCTIONS FOR MATERIALIZED VIEW REFRESH
-- ============================================================================

-- Function to refresh user stats
CREATE OR REPLACE FUNCTION refresh_user_stats()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY user_stats;
    PERFORM pg_notify('materialized_view_refreshed', 'user_stats');
END;
$$ LANGUAGE plpgsql;

-- Function to refresh popular garments
CREATE OR REPLACE FUNCTION refresh_popular_garments()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY popular_garments;
    PERFORM pg_notify('materialized_view_refreshed', 'popular_garments');
END;
$$ LANGUAGE plpgsql;

-- Function to refresh system performance stats
CREATE OR REPLACE FUNCTION refresh_system_performance_stats()
RETURNS void AS $$
BEGIN
    REFRESH MATERIALIZED VIEW CONCURRENTLY system_performance_stats;
    PERFORM pg_notify('materialized_view_refreshed', 'system_performance_stats');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- CONNECTION POOLING CONFIGURATION
-- ============================================================================

-- Ensure optimal connection settings
ALTER SYSTEM SET max_connections = 200;
ALTER SYSTEM SET shared_buffers = '256MB';
ALTER SYSTEM SET effective_cache_size = '1GB';
ALTER SYSTEM SET maintenance_work_mem = '64MB';
ALTER SYSTEM SET checkpoint_completion_target = 0.9;
ALTER SYSTEM SET wal_buffers = '16MB';
ALTER SYSTEM SET default_statistics_target = 100;
ALTER SYSTEM SET random_page_cost = 1.1;
ALTER SYSTEM SET effective_io_concurrency = 200;

-- ============================================================================
-- QUERY RESULT CACHING VIEWS
-- ============================================================================

-- Fast lookup view for user wardrobe with denormalized data
CREATE OR REPLACE VIEW user_wardrobe_fast AS
SELECT 
    w.*,
    u.subscription_status,
    COUNT(r.id) as render_count,
    MAX(r.created_at) as last_used,
    CASE 
        WHEN COUNT(r.id) > 10 THEN 'high'
        WHEN COUNT(r.id) > 5 THEN 'medium'
        ELSE 'low'
    END as usage_frequency
FROM public.wardrobe w
JOIN public.users u ON w.user_id = u.id
LEFT JOIN public.renders r ON w.id = r.garment_id AND r.status = 'completed'
GROUP BY w.id, w.user_id, w.name, w.category, w.subcategory, w.brand, w.color, w.size, 
         w.image_url, w.thumbnail_url, w.is_favorite, w.metadata, w.created_at, w.updated_at,
         u.subscription_status;

-- Fast lookup view for user renders with enhanced data
CREATE OR REPLACE VIEW user_renders_fast AS
SELECT 
    r.*,
    w.name as garment_name,
    w.category as garment_category,
    bl.image_url as base_look_image,
    u.subscription_status,
    CASE 
        WHEN r.processing_time_ms IS NULL THEN 'unknown'
        WHEN r.processing_time_ms < 1000 THEN 'fast'
        WHEN r.processing_time_ms < 3000 THEN 'medium'
        ELSE 'slow'
    END as processing_speed
FROM public.renders r
JOIN public.users u ON r.user_id = u.id
LEFT JOIN public.wardrobe w ON r.garment_id = w.id
LEFT JOIN public.base_looks bl ON r.base_look_id = bl.id;

-- ============================================================================
-- PERFORMANCE MONITORING TRIGGERS
-- ============================================================================

-- Function to log slow queries
CREATE OR REPLACE FUNCTION log_slow_render()
RETURNS trigger AS $$
BEGIN
    -- Log renders that take longer than 5 seconds
    IF NEW.processing_time_ms IS NOT NULL AND NEW.processing_time_ms > 5000 THEN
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
                'processing_time_ms', NEW.processing_time_ms,
                'garment_id', NEW.garment_id,
                'base_look_id', NEW.base_look_id
            ),
            NOW()
        );
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create performance logs table if it doesn't exist
CREATE TABLE IF NOT EXISTS public.performance_logs (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    event_type VARCHAR(50) NOT NULL,
    user_id UUID REFERENCES public.users(id),
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index on performance logs
CREATE INDEX IF NOT EXISTS idx_performance_logs_type_created 
ON public.performance_logs (event_type, created_at DESC);

-- Create trigger for slow render logging
DROP TRIGGER IF EXISTS trigger_log_slow_render ON public.renders;
CREATE TRIGGER trigger_log_slow_render
    AFTER UPDATE ON public.renders
    FOR EACH ROW
    WHEN (NEW.processing_time_ms IS DISTINCT FROM OLD.processing_time_ms)
    EXECUTE FUNCTION log_slow_render();

-- ============================================================================
-- SCHEDULED JOBS FOR MAINTENANCE
-- ============================================================================

-- Create extension for cron jobs if not exists
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule materialized view refreshes
-- Refresh user stats every 15 minutes
SELECT cron.schedule('refresh-user-stats', '*/15 * * * *', 'SELECT refresh_user_stats();');

-- Refresh popular garments every 30 minutes
SELECT cron.schedule('refresh-popular-garments', '*/30 * * * *', 'SELECT refresh_popular_garments();');

-- Refresh system performance stats every 5 minutes
SELECT cron.schedule('refresh-performance-stats', '*/5 * * * *', 'SELECT refresh_system_performance_stats();');

-- Clean up old performance logs (keep last 7 days)
SELECT cron.schedule('cleanup-performance-logs', '0 2 * * *', 
  'DELETE FROM public.performance_logs WHERE created_at < NOW() - INTERVAL ''7 days'';');

-- ============================================================================
-- VACUUM AND ANALYZE SCHEDULE
-- ============================================================================

-- Schedule regular maintenance
SELECT cron.schedule('vacuum-analyze-renders', '0 3 * * *', 'VACUUM ANALYZE public.renders;');
SELECT cron.schedule('vacuum-analyze-wardrobe', '15 3 * * *', 'VACUUM ANALYZE public.wardrobe;');
SELECT cron.schedule('vacuum-analyze-base-looks', '30 3 * * *', 'VACUUM ANALYZE public.base_looks;');
SELECT cron.schedule('vacuum-analyze-users', '45 3 * * *', 'VACUUM ANALYZE public.users;');

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON INDEX idx_renders_user_created IS 'Optimizes user render history queries';
COMMENT ON INDEX idx_base_looks_user_primary IS 'Optimizes primary base look lookups';
COMMENT ON INDEX idx_wardrobe_user_favorite IS 'Optimizes favorite wardrobe item queries';

COMMENT ON MATERIALIZED VIEW user_stats IS 'Pre-computed user statistics for dashboard performance';
COMMENT ON MATERIALIZED VIEW popular_garments IS 'Trending and popular garment analytics';
COMMENT ON MATERIALIZED VIEW system_performance_stats IS 'System performance metrics by hour';

COMMENT ON FUNCTION refresh_user_stats IS 'Refreshes user statistics materialized view';
COMMENT ON FUNCTION refresh_popular_garments IS 'Refreshes popular garments materialized view';
COMMENT ON FUNCTION refresh_system_performance_stats IS 'Refreshes system performance materialized view';

-- ============================================================================
-- PERFORMANCE VALIDATION
-- ============================================================================

-- Create function to validate query performance
CREATE OR REPLACE FUNCTION validate_query_performance()
RETURNS TABLE(
    query_name TEXT,
    execution_time_ms NUMERIC,
    status TEXT
) AS $$
DECLARE
    start_time TIMESTAMP;
    end_time TIMESTAMP;
BEGIN
    -- Test user renders query
    start_time := clock_timestamp();
    PERFORM COUNT(*) FROM public.renders WHERE user_id = '00000000-0000-0000-0000-000000000001'::UUID;
    end_time := clock_timestamp();
    
    query_name := 'user_renders_lookup';
    execution_time_ms := EXTRACT(epoch FROM (end_time - start_time)) * 1000;
    status := CASE WHEN execution_time_ms < 100 THEN 'PASS' ELSE 'SLOW' END;
    RETURN NEXT;
    
    -- Test wardrobe query
    start_time := clock_timestamp();
    PERFORM COUNT(*) FROM public.wardrobe WHERE user_id = '00000000-0000-0000-0000-000000000001'::UUID AND is_favorite = true;
    end_time := clock_timestamp();
    
    query_name := 'user_favorites_lookup';
    execution_time_ms := EXTRACT(epoch FROM (end_time - start_time)) * 1000;
    status := CASE WHEN execution_time_ms < 100 THEN 'PASS' ELSE 'SLOW' END;
    RETURN NEXT;
    
    -- Test base looks query
    start_time := clock_timestamp();
    PERFORM * FROM public.base_looks WHERE user_id = '00000000-0000-0000-0000-000000000001'::UUID AND is_primary = true LIMIT 1;
    end_time := clock_timestamp();
    
    query_name := 'primary_base_look_lookup';
    execution_time_ms := EXTRACT(epoch FROM (end_time - start_time)) * 1000;
    status := CASE WHEN execution_time_ms < 50 THEN 'PASS' ELSE 'SLOW' END;
    RETURN NEXT;
    
END;
$$ LANGUAGE plpgsql;

-- Initial refresh of materialized views
REFRESH MATERIALIZED VIEW user_stats;
REFRESH MATERIALIZED VIEW popular_garments;  
REFRESH MATERIALIZED VIEW system_performance_stats;

-- Grant permissions
GRANT SELECT ON user_stats TO authenticated;
GRANT SELECT ON popular_garments TO authenticated;
GRANT SELECT ON system_performance_stats TO authenticated;
GRANT SELECT ON user_wardrobe_fast TO authenticated;
GRANT SELECT ON user_renders_fast TO authenticated;