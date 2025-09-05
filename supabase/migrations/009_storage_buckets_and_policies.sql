-- Storage Buckets and Policies for Fashion Try-On App
-- Creates storage buckets for images and implements comprehensive security policies

-- ============================================================================
-- CREATE STORAGE BUCKETS
-- ============================================================================

-- Base looks bucket for user photos
INSERT INTO storage.buckets (id, name, public, avif_autodetection, webp_autodetection, allowed_mime_types, file_size_limit, created_at, updated_at)
VALUES (
    'base-looks',
    'base-looks',
    false,
    true,
    true,
    ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic'],
    10485760, -- 10MB limit
    NOW(),
    NOW()
) ON CONFLICT (id) DO NOTHING;

-- Wardrobe items bucket for clothing images
INSERT INTO storage.buckets (id, name, public, avif_autodetection, webp_autodetection, allowed_mime_types, file_size_limit, created_at, updated_at)
VALUES (
    'wardrobe-items',
    'wardrobe-items', 
    false,
    true,
    true,
    ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/heic'],
    10485760, -- 10MB limit
    NOW(),
    NOW()
) ON CONFLICT (id) DO NOTHING;

-- Renders bucket for try-on results
INSERT INTO storage.buckets (id, name, public, avif_autodetection, webp_autodetection, allowed_mime_types, file_size_limit, created_at, updated_at)
VALUES (
    'renders',
    'renders',
    false,
    true,
    true,
    ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    10485760, -- 10MB limit
    NOW(),
    NOW()
) ON CONFLICT (id) DO NOTHING;

-- Thumbnails bucket for optimized images
INSERT INTO storage.buckets (id, name, public, avif_autodetection, webp_autodetection, allowed_mime_types, file_size_limit, created_at, updated_at)
VALUES (
    'thumbnails',
    'thumbnails',
    false,
    true,
    true,
    ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    2097152, -- 2MB limit for thumbnails
    NOW(),
    NOW()
) ON CONFLICT (id) DO NOTHING;

-- Collection covers bucket
INSERT INTO storage.buckets (id, name, public, avif_autodetection, webp_autodetection, allowed_mime_types, file_size_limit, created_at, updated_at)
VALUES (
    'collection-covers',
    'collection-covers',
    false,
    true,
    true,
    ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp'],
    5242880, -- 5MB limit
    NOW(),
    NOW()
) ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- STORAGE POLICIES FOR BASE LOOKS BUCKET
-- ============================================================================

-- Users can view their own base look images
CREATE POLICY "Users can view own base looks" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'base-looks' 
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Users can upload their own base look images
CREATE POLICY "Users can upload own base looks" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'base-looks'
        AND auth.uid()::text = (storage.foldername(name))[1]
        AND (
            lower(name) LIKE '%.jpg' 
            OR lower(name) LIKE '%.jpeg' 
            OR lower(name) LIKE '%.png' 
            OR lower(name) LIKE '%.webp'
            OR lower(name) LIKE '%.heic'
        )
    );

-- Users can update their own base look images
CREATE POLICY "Users can update own base looks" ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'base-looks'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Users can delete their own base look images
CREATE POLICY "Users can delete own base looks" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'base-looks'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- ============================================================================
-- STORAGE POLICIES FOR WARDROBE ITEMS BUCKET
-- ============================================================================

-- Users can view their own wardrobe item images
CREATE POLICY "Users can view own wardrobe items" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'wardrobe-items'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Users can upload their own wardrobe item images
CREATE POLICY "Users can upload own wardrobe items" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'wardrobe-items'
        AND auth.uid()::text = (storage.foldername(name))[1]
        AND (
            lower(name) LIKE '%.jpg' 
            OR lower(name) LIKE '%.jpeg' 
            OR lower(name) LIKE '%.png' 
            OR lower(name) LIKE '%.webp'
            OR lower(name) LIKE '%.heic'
        )
    );

-- Users can update their own wardrobe item images
CREATE POLICY "Users can update own wardrobe items" ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'wardrobe-items'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Users can delete their own wardrobe item images
CREATE POLICY "Users can delete own wardrobe items" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'wardrobe-items'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- ============================================================================
-- STORAGE POLICIES FOR RENDERS BUCKET
-- ============================================================================

-- Users can view their own render images
CREATE POLICY "Users can view own renders" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'renders'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Service role can upload render results
CREATE POLICY "Service can upload render results" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'renders'
        AND auth.jwt()->>'role' = 'service_role'
        AND (
            lower(name) LIKE '%.jpg' 
            OR lower(name) LIKE '%.jpeg' 
            OR lower(name) LIKE '%.png' 
            OR lower(name) LIKE '%.webp'
        )
    );

-- Service role can update render results
CREATE POLICY "Service can update render results" ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'renders'
        AND auth.jwt()->>'role' = 'service_role'
    );

-- Users can delete their own render images
CREATE POLICY "Users can delete own render results" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'renders'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- ============================================================================
-- STORAGE POLICIES FOR THUMBNAILS BUCKET
-- ============================================================================

-- Users can view their own thumbnail images
CREATE POLICY "Users can view own thumbnails" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'thumbnails'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Service role can create thumbnails
CREATE POLICY "Service can create thumbnails" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'thumbnails'
        AND auth.jwt()->>'role' = 'service_role'
        AND (
            lower(name) LIKE '%.jpg' 
            OR lower(name) LIKE '%.jpeg' 
            OR lower(name) LIKE '%.png' 
            OR lower(name) LIKE '%.webp'
        )
    );

-- Service role can update thumbnails
CREATE POLICY "Service can update thumbnails" ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'thumbnails'
        AND auth.jwt()->>'role' = 'service_role'
    );

-- Users can delete their own thumbnails
CREATE POLICY "Users can delete own thumbnails" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'thumbnails'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- ============================================================================
-- STORAGE POLICIES FOR COLLECTION COVERS BUCKET
-- ============================================================================

-- Users can view their own collection covers
CREATE POLICY "Users can view own collection covers" ON storage.objects
    FOR SELECT USING (
        bucket_id = 'collection-covers'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Users can upload collection covers
CREATE POLICY "Users can upload collection covers" ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'collection-covers'
        AND auth.uid()::text = (storage.foldername(name))[1]
        AND (
            lower(name) LIKE '%.jpg' 
            OR lower(name) LIKE '%.jpeg' 
            OR lower(name) LIKE '%.png' 
            OR lower(name) LIKE '%.webp'
        )
    );

-- Users can update their own collection covers
CREATE POLICY "Users can update own collection covers" ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'collection-covers'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- Users can delete their own collection covers
CREATE POLICY "Users can delete own collection covers" ON storage.objects
    FOR DELETE USING (
        bucket_id = 'collection-covers'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

-- ============================================================================
-- ADMIN POLICIES FOR ALL BUCKETS
-- ============================================================================

-- Admins can view all images for moderation
CREATE POLICY "Admin can view all images" ON storage.objects
    FOR SELECT USING (
        auth.jwt()->>'role' IN ('admin', 'moderator', 'service_role')
    );

-- Admins can delete inappropriate content
CREATE POLICY "Admin can delete inappropriate content" ON storage.objects
    FOR DELETE USING (
        auth.jwt()->>'role' IN ('admin', 'moderator', 'service_role')
    );

-- ============================================================================
-- STORAGE HELPER FUNCTIONS
-- ============================================================================

-- Function to get user storage usage
CREATE OR REPLACE FUNCTION public.get_user_storage_usage(p_user_id UUID)
RETURNS TABLE(
    bucket_name TEXT,
    file_count BIGINT,
    total_size_bytes BIGINT,
    total_size_mb NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        o.bucket_id::TEXT as bucket_name,
        COUNT(*)::BIGINT as file_count,
        SUM(COALESCE(metadata->>'size', '0')::BIGINT)::BIGINT as total_size_bytes,
        ROUND(SUM(COALESCE(metadata->>'size', '0')::BIGINT) / 1024.0 / 1024.0, 2) as total_size_mb
    FROM storage.objects o
    WHERE (storage.foldername(o.name))[1] = p_user_id::text
    AND o.bucket_id IN ('base-looks', 'wardrobe-items', 'renders', 'thumbnails', 'collection-covers')
    GROUP BY o.bucket_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to clean up orphaned storage objects
CREATE OR REPLACE FUNCTION public.cleanup_orphaned_storage()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER := 0;
BEGIN
    -- Clean up base look images without corresponding records
    WITH orphaned_base_looks AS (
        SELECT o.name, o.bucket_id
        FROM storage.objects o
        WHERE o.bucket_id = 'base-looks'
        AND NOT EXISTS (
            SELECT 1 FROM public.base_looks bl 
            WHERE o.name LIKE '%/' || bl.id || '.%'
            OR o.name LIKE '%/' || bl.id || '_thumb.%'
        )
    )
    DELETE FROM storage.objects 
    WHERE (name, bucket_id) IN (SELECT name, bucket_id FROM orphaned_base_looks);
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    -- Clean up wardrobe item images without corresponding records
    WITH orphaned_wardrobe AS (
        SELECT o.name, o.bucket_id
        FROM storage.objects o
        WHERE o.bucket_id = 'wardrobe-items'
        AND NOT EXISTS (
            SELECT 1 FROM public.wardrobe_items wi 
            WHERE o.name LIKE '%/' || wi.id || '.%'
            OR o.name LIKE '%/' || wi.id || '_thumb.%'
        )
    )
    DELETE FROM storage.objects 
    WHERE (name, bucket_id) IN (SELECT name, bucket_id FROM orphaned_wardrobe);
    
    GET DIAGNOSTICS deleted_count = deleted_count + ROW_COUNT;
    
    -- Clean up render images without corresponding records
    WITH orphaned_renders AS (
        SELECT o.name, o.bucket_id
        FROM storage.objects o
        WHERE o.bucket_id = 'renders'
        AND NOT EXISTS (
            SELECT 1 FROM public.renders r 
            WHERE o.name LIKE '%/' || r.id || '.%'
            OR o.name LIKE '%/' || r.id || '_thumb.%'
        )
    )
    DELETE FROM storage.objects 
    WHERE (name, bucket_id) IN (SELECT name, bucket_id FROM orphaned_renders);
    
    GET DIAGNOSTICS deleted_count = deleted_count + ROW_COUNT;
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get storage bucket stats
CREATE OR REPLACE FUNCTION public.get_storage_bucket_stats()
RETURNS TABLE(
    bucket_name TEXT,
    total_files BIGINT,
    total_size_bytes BIGINT,
    total_size_gb NUMERIC,
    avg_file_size_mb NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        o.bucket_id::TEXT as bucket_name,
        COUNT(*)::BIGINT as total_files,
        SUM(COALESCE(metadata->>'size', '0')::BIGINT)::BIGINT as total_size_bytes,
        ROUND(SUM(COALESCE(metadata->>'size', '0')::BIGINT) / 1024.0 / 1024.0 / 1024.0, 3) as total_size_gb,
        ROUND(AVG(COALESCE(metadata->>'size', '0')::BIGINT) / 1024.0 / 1024.0, 2) as avg_file_size_mb
    FROM storage.objects o
    WHERE o.bucket_id IN ('base-looks', 'wardrobe-items', 'renders', 'thumbnails', 'collection-covers')
    GROUP BY o.bucket_id
    ORDER BY total_size_bytes DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STORAGE TRIGGERS FOR AUTOMATIC CLEANUP
-- ============================================================================

-- Function to delete storage object when base look is deleted
CREATE OR REPLACE FUNCTION public.delete_base_look_storage()
RETURNS TRIGGER AS $$
BEGIN
    -- Delete main image
    DELETE FROM storage.objects 
    WHERE bucket_id = 'base-looks' 
    AND name LIKE OLD.user_id || '/' || OLD.id || '.%';
    
    -- Delete thumbnail
    DELETE FROM storage.objects 
    WHERE bucket_id = 'thumbnails' 
    AND name LIKE OLD.user_id || '/' || OLD.id || '_thumb.%';
    
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Function to delete storage object when wardrobe item is deleted
CREATE OR REPLACE FUNCTION public.delete_wardrobe_item_storage()
RETURNS TRIGGER AS $$
BEGIN
    -- Delete main image
    DELETE FROM storage.objects 
    WHERE bucket_id = 'wardrobe-items' 
    AND name LIKE OLD.user_id || '/' || OLD.id || '.%';
    
    -- Delete thumbnail
    DELETE FROM storage.objects 
    WHERE bucket_id = 'thumbnails' 
    AND name LIKE OLD.user_id || '/' || OLD.id || '_thumb.%';
    
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Function to delete storage object when render is deleted
CREATE OR REPLACE FUNCTION public.delete_render_storage()
RETURNS TRIGGER AS $$
BEGIN
    -- Delete render result image
    DELETE FROM storage.objects 
    WHERE bucket_id = 'renders' 
    AND name LIKE OLD.user_id || '/' || OLD.id || '.%';
    
    -- Delete thumbnail
    DELETE FROM storage.objects 
    WHERE bucket_id = 'thumbnails' 
    AND name LIKE OLD.user_id || '/' || OLD.id || '_thumb.%';
    
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Create storage cleanup triggers
CREATE TRIGGER delete_base_look_storage_trigger
    AFTER DELETE ON public.base_looks
    FOR EACH ROW
    EXECUTE FUNCTION public.delete_base_look_storage();

CREATE TRIGGER delete_wardrobe_item_storage_trigger
    AFTER DELETE ON public.wardrobe_items
    FOR EACH ROW
    EXECUTE FUNCTION public.delete_wardrobe_item_storage();

CREATE TRIGGER delete_render_storage_trigger
    AFTER DELETE ON public.renders
    FOR EACH ROW
    EXECUTE FUNCTION public.delete_render_storage();

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.get_user_storage_usage TO authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_orphaned_storage TO service_role;
GRANT EXECUTE ON FUNCTION public.get_storage_bucket_stats TO service_role;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON POLICY "Users can view own base looks" ON storage.objects IS 'Allows users to view their own base look images';
COMMENT ON POLICY "Users can upload own base looks" ON storage.objects IS 'Allows users to upload base look images to their folder';
COMMENT ON POLICY "Service can upload render results" ON storage.objects IS 'Allows AI service to upload render results';
COMMENT ON POLICY "Admin can view all images" ON storage.objects IS 'Allows admins to view all images for moderation';

COMMENT ON FUNCTION public.get_user_storage_usage IS 'Returns storage usage statistics for a specific user';
COMMENT ON FUNCTION public.cleanup_orphaned_storage IS 'Removes storage objects that have no corresponding database records';
COMMENT ON FUNCTION public.get_storage_bucket_stats IS 'Returns overall storage statistics for all buckets';

-- ============================================================================
-- INITIAL STORAGE CONFIGURATION
-- ============================================================================

-- Set bucket CORS policies for web uploads
-- Note: These would typically be set via Supabase Dashboard or CLI
-- Included here for documentation purposes

/*
CORS Configuration for buckets (to be set via Supabase Dashboard):

Allowed Origins: https://your-app-domain.com, http://localhost:3000
Allowed Headers: authorization, x-client-info, apikey, content-type, x-requested-with
Allowed Methods: GET, POST, PUT, DELETE, OPTIONS
Max Age: 3600
*/

-- Enable RLS on storage.objects (should already be enabled)
-- ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Notification for successful migration
DO $$
BEGIN
    RAISE NOTICE 'Storage buckets and policies migration completed successfully';
    RAISE NOTICE 'Created buckets: base-looks, wardrobe-items, renders, thumbnails, collection-covers';
    RAISE NOTICE 'Configured RLS policies for user data privacy';
    RAISE NOTICE 'Set up automatic storage cleanup triggers';
END $$;