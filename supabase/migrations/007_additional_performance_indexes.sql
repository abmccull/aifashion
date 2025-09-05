-- Additional Performance Indexes
-- Creates composite indexes for optimal query performance based on application patterns

-- ============================================================================
-- COMPOSITE INDEXES FOR COMMON QUERY PATTERNS
-- ============================================================================

-- Index for user dashboard queries (renders by status and date)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_user_status_date
ON public.renders (user_id, status, created_at DESC)
WHERE NOT is_archived;

-- Index for wardrobe filtering by type and favorites
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_user_type_favorite_date
ON public.wardrobe_items (user_id, type, is_favorite DESC, created_at DESC)
WHERE NOT is_archived;

-- Index for base looks with primary flag
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_looks_user_primary_date
ON public.base_looks (user_id, is_primary DESC, created_at DESC)
WHERE NOT is_archived;

-- Index for render queue management
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_status_queue_position
ON public.renders (status, queue_position ASC, created_at ASC)
WHERE status IN ('pending', 'processing');

-- Index for credit balance calculations
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_credits_log_user_date
ON public.credits_log (user_id, created_at DESC);

-- Index for subscription lookups
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_subscriptions_user_status_renews
ON public.subscriptions (user_id, status, renews_at DESC)
WHERE status = 'active';

-- Index for audit trail queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_user_action_date
ON public.audit_logs (user_id, action, created_at DESC);

-- Index for collection management
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_collections_user_public_date
ON public.collections (user_id, is_public, created_at DESC);

-- Index for collection items by position
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_collection_items_collection_position
ON public.collection_items (collection_id, position ASC, added_at DESC);

-- Index for user preferences lookup
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_user_preferences_user_updated
ON public.user_preferences (user_id, updated_at DESC);

-- ============================================================================
-- PARTIAL INDEXES FOR FILTERED QUERIES
-- ============================================================================

-- Index for active renders only
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_active_user_date
ON public.renders (user_id, created_at DESC)
WHERE status IN ('completed', 'processing') AND NOT is_archived;

-- Index for favorite items only
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_favorites_user_date
ON public.wardrobe_items (user_id, type, created_at DESC)
WHERE is_favorite = true AND NOT is_archived;

-- Index for primary base looks only
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_looks_primary_user
ON public.base_looks (user_id)
WHERE is_primary = true AND NOT is_archived;

-- Index for failed renders (for retry logic)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_failed_user_date
ON public.renders (user_id, created_at DESC, retry_count)
WHERE status = 'failed';

-- Index for recent renders (last 24 hours)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_recent_user
ON public.renders (user_id, created_at DESC)
WHERE created_at > NOW() - INTERVAL '24 hours';

-- Index for public collections
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_collections_public_date
ON public.collections (created_at DESC)
WHERE is_public = true;

-- ============================================================================
-- INDEXES FOR REAL-TIME SUBSCRIPTIONS
-- ============================================================================

-- Index for render status changes (real-time updates)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_realtime_status
ON public.renders (user_id, status, updated_at DESC);

-- Index for wardrobe item updates (real-time sync)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_realtime_updates
ON public.wardrobe_items (user_id, updated_at DESC);

-- Index for collection changes (real-time updates)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_collections_realtime_updates
ON public.collections (user_id, updated_at DESC);

-- ============================================================================
-- INDEXES FOR ANALYTICS AND REPORTING
-- ============================================================================

-- Index for render analytics by date
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_analytics_date_status
ON public.renders (created_at DESC, status, compute_ms)
WHERE created_at > NOW() - INTERVAL '30 days';

-- Index for user activity analytics
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_analytics_created_onboarding
ON public.profiles (created_at DESC, onboarding_completed);

-- Index for subscription analytics
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_subscriptions_analytics_platform_status
ON public.subscriptions (platform, status, created_at DESC);

-- Index for wardrobe item popularity
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_analytics_type_created
ON public.wardrobe_items (type, created_at DESC, is_favorite);

-- ============================================================================
-- FUNCTIONAL INDEXES FOR JSON QUERIES
-- ============================================================================

-- Index for style preferences in profiles
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_style_prefs_gin
ON public.profiles USING gin (style_prefs);

-- Index for render metadata queries
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_metadata_gin
ON public.renders USING gin (metadata);

-- Index for wardrobe item metadata
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_metadata_gin
ON public.wardrobe_items USING gin (metadata);

-- Index for render settings
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_settings_gin
ON public.renders USING gin (settings);

-- Index for base look pose metadata
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_looks_pose_meta_gin
ON public.base_looks USING gin (pose_meta);

-- Index for audit log changes
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_changes_gin
ON public.audit_logs USING gin (changes);

-- ============================================================================
-- TEXT SEARCH INDEXES
-- ============================================================================

-- Full-text search index for wardrobe items
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_search
ON public.wardrobe_items USING gin (
    to_tsvector('english', 
        COALESCE(name, '') || ' ' || 
        COALESCE(brand, '') || ' ' || 
        COALESCE(color, '')
    )
);

-- Full-text search index for collections
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_collections_search
ON public.collections USING gin (
    to_tsvector('english', 
        COALESCE(name, '') || ' ' || 
        COALESCE(description, '')
    )
);

-- ============================================================================
-- COVERING INDEXES FOR COMMON QUERIES
-- ============================================================================

-- Covering index for user render summary
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_user_summary
ON public.renders (user_id, status)
INCLUDE (created_at, compute_ms, is_favorite);

-- Covering index for wardrobe item summary
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_user_summary
ON public.wardrobe_items (user_id, is_archived)
INCLUDE (type, is_favorite, created_at, thumbnail_url);

-- Covering index for base look summary
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_base_looks_user_summary
ON public.base_looks (user_id, is_archived)
INCLUDE (is_primary, thumbnail_url, created_at);

-- ============================================================================
-- UNIQUE INDEXES FOR DATA INTEGRITY
-- ============================================================================

-- Ensure only one primary base look per user
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS idx_base_looks_user_primary_unique
ON public.base_looks (user_id)
WHERE is_primary = true AND NOT is_archived;

-- Ensure unique subscription per user per platform
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS idx_subscriptions_user_platform_unique
ON public.subscriptions (user_id, platform)
WHERE status = 'active';

-- Ensure unique user preferences
CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS idx_user_preferences_user_unique
ON public.user_preferences (user_id);

-- ============================================================================
-- HASH INDEXES FOR EQUALITY LOOKUPS
-- ============================================================================

-- Hash index for render status lookups
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_renders_status_hash
ON public.renders USING hash (status);

-- Hash index for wardrobe item type lookups
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_wardrobe_items_type_hash
ON public.wardrobe_items USING hash (type);

-- Hash index for subscription status lookups
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_subscriptions_status_hash
ON public.subscriptions USING hash (status);

-- ============================================================================
-- FUNCTION TO ANALYZE QUERY PERFORMANCE
-- ============================================================================

-- Function to get index usage statistics
CREATE OR REPLACE FUNCTION public.get_index_usage_stats()
RETURNS TABLE(
    schemaname TEXT,
    tablename TEXT,
    indexname TEXT,
    idx_scan BIGINT,
    idx_tup_read BIGINT,
    idx_tup_fetch BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        s.schemaname::TEXT,
        s.tablename::TEXT,
        s.indexname::TEXT,
        s.idx_scan,
        s.idx_tup_read,
        s.idx_tup_fetch
    FROM pg_stat_user_indexes s
    JOIN pg_index i ON s.indexrelid = i.indexrelid
    WHERE s.schemaname = 'public'
    ORDER BY s.idx_scan DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to identify unused indexes
CREATE OR REPLACE FUNCTION public.get_unused_indexes()
RETURNS TABLE(
    schemaname TEXT,
    tablename TEXT,
    indexname TEXT,
    index_size TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        s.schemaname::TEXT,
        s.tablename::TEXT,
        s.indexname::TEXT,
        pg_size_pretty(pg_relation_size(s.indexrelid))::TEXT as index_size
    FROM pg_stat_user_indexes s
    WHERE s.schemaname = 'public'
    AND s.idx_scan = 0
    AND s.indexname NOT LIKE '%_pkey'  -- Exclude primary keys
    ORDER BY pg_relation_size(s.indexrelid) DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to get table size statistics
CREATE OR REPLACE FUNCTION public.get_table_sizes()
RETURNS TABLE(
    table_name TEXT,
    total_size TEXT,
    table_size TEXT,
    index_size TEXT,
    row_count BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.tablename::TEXT,
        pg_size_pretty(pg_total_relation_size(quote_ident(t.tablename)::regclass))::TEXT,
        pg_size_pretty(pg_relation_size(quote_ident(t.tablename)::regclass))::TEXT,
        pg_size_pretty(pg_total_relation_size(quote_ident(t.tablename)::regclass) - 
                       pg_relation_size(quote_ident(t.tablename)::regclass))::TEXT,
        (SELECT n_tup_ins - n_tup_del FROM pg_stat_user_tables WHERE relname = t.tablename) as row_count
    FROM pg_tables t
    WHERE t.schemaname = 'public'
    ORDER BY pg_total_relation_size(quote_ident(t.tablename)::regclass) DESC;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- GRANT PERMISSIONS FOR MONITORING FUNCTIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.get_index_usage_stats TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unused_indexes TO authenticated;  
GRANT EXECUTE ON FUNCTION public.get_table_sizes TO authenticated;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON INDEX idx_renders_user_status_date IS 'Composite index for user dashboard render queries';
COMMENT ON INDEX idx_wardrobe_items_user_type_favorite_date IS 'Composite index for wardrobe filtering and sorting';
COMMENT ON INDEX idx_base_looks_user_primary_date IS 'Composite index for base look management';
COMMENT ON INDEX idx_renders_status_queue_position IS 'Index for render queue processing';
COMMENT ON INDEX idx_subscriptions_user_status_renews IS 'Index for active subscription lookups';
COMMENT ON INDEX idx_wardrobe_items_search IS 'Full-text search index for wardrobe items';
COMMENT ON INDEX idx_base_looks_user_primary_unique IS 'Ensures only one primary base look per user';

COMMENT ON FUNCTION public.get_index_usage_stats IS 'Returns statistics on index usage for performance monitoring';
COMMENT ON FUNCTION public.get_unused_indexes IS 'Identifies indexes that are not being used';
COMMENT ON FUNCTION public.get_table_sizes IS 'Returns table and index size statistics';

-- ============================================================================
-- ANALYZE TABLES FOR QUERY PLANNER
-- ============================================================================

-- Update table statistics for optimal query planning
ANALYZE public.profiles;
ANALYZE public.subscriptions;
ANALYZE public.base_looks;
ANALYZE public.wardrobe_items;
ANALYZE public.renders;
ANALYZE public.credits_log;
ANALYZE public.collections;
ANALYZE public.collection_items;
ANALYZE public.user_preferences;
ANALYZE public.audit_logs;