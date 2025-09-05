-- Migration Verification and Health Check
-- Comprehensive validation that all migrations have been applied correctly

-- ============================================================================
-- VERIFICATION SUMMARY FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.verify_migration_health()
RETURNS TABLE(
    check_category TEXT,
    check_name TEXT,
    status TEXT,
    details TEXT,
    recommendation TEXT
) AS $$
DECLARE
    total_issues INTEGER := 0;
    critical_issues INTEGER := 0;
BEGIN
    -- ======================================================================
    -- 1. TABLE STRUCTURE VERIFICATION
    -- ======================================================================
    
    -- Check all core tables exist
    INSERT INTO temp_verification_results 
    SELECT 'TABLES', 'Core Tables Exist', 
           CASE WHEN COUNT(*) = 11 THEN 'PASS' ELSE 'FAIL' END,
           'Found ' || COUNT(*) || ' of 11 required tables',
           CASE WHEN COUNT(*) < 11 THEN 'Run initial schema migration' ELSE 'No action needed' END
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name IN (
        'profiles', 'subscriptions', 'base_looks', 'wardrobe_items', 
        'renders', 'credits_log', 'collections', 'collection_items',
        'user_preferences', 'audit_logs', 'performance_logs'
    );
    
    -- Check foreign key constraints
    INSERT INTO temp_verification_results
    SELECT 'TABLES', 'Foreign Key Constraints',
           CASE WHEN COUNT(*) >= 10 THEN 'PASS' ELSE 'WARN' END,
           'Found ' || COUNT(*) || ' foreign key constraints',
           CASE WHEN COUNT(*) < 10 THEN 'Review referential integrity' ELSE 'No action needed' END
    FROM information_schema.table_constraints 
    WHERE table_schema = 'public' 
    AND constraint_type = 'FOREIGN KEY';
    
    -- ======================================================================
    -- 2. ENUM TYPES VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'ENUMS', 'Required Enum Types',
           CASE WHEN COUNT(*) = 4 THEN 'PASS' ELSE 'FAIL' END,
           'Found ' || COUNT(*) || ' of 4 required enum types',
           CASE WHEN COUNT(*) < 4 THEN 'Run initial schema migration' ELSE 'No action needed' END
    FROM pg_type 
    WHERE typname IN ('subscription_status', 'subscription_platform', 'render_status', 'wardrobe_item_type');
    
    -- ======================================================================
    -- 3. FUNCTIONS VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'FUNCTIONS', 'Core Business Functions',
           CASE WHEN COUNT(*) >= 8 THEN 'PASS' ELSE 'FAIL' END,
           'Found ' || COUNT(*) || ' of expected core functions',
           CASE WHEN COUNT(*) < 8 THEN 'Check function creation migrations' ELSE 'No action needed' END
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
    AND p.proname IN (
        'check_user_credits', 'consume_credits', 'has_active_subscription',
        'check_render_limit', 'audit_action', 'update_updated_at',
        'grant_signup_credit', 'consume_render_credit'
    );
    
    -- ======================================================================
    -- 4. RLS POLICIES VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'SECURITY', 'RLS Policies Coverage',
           CASE WHEN policy_count >= 25 AND tables_with_rls = protected_tables THEN 'PASS' 
                WHEN policy_count >= 20 THEN 'WARN'
                ELSE 'FAIL' END,
           'Found ' || policy_count || ' policies across ' || tables_with_rls || ' of ' || protected_tables || ' protected tables',
           CASE WHEN tables_with_rls < protected_tables THEN 'Enable RLS on all tables and add policies'
                WHEN policy_count < 25 THEN 'Review and add missing RLS policies'
                ELSE 'No action needed' END
    FROM (
        SELECT 
            COUNT(*) as policy_count,
            COUNT(DISTINCT c.relname) as tables_with_rls,
            11 as protected_tables -- Expected number of tables with RLS
        FROM pg_policy p
        JOIN pg_class c ON p.polrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'public'
    ) rls_stats;
    
    -- ======================================================================
    -- 5. STORAGE BUCKETS VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'STORAGE', 'Storage Buckets',
           CASE WHEN COUNT(*) = 5 THEN 'PASS' ELSE 'FAIL' END,
           'Found ' || COUNT(*) || ' of 5 required storage buckets',
           CASE WHEN COUNT(*) < 5 THEN 'Run storage buckets migration' ELSE 'No action needed' END
    FROM storage.buckets 
    WHERE id IN ('base-looks', 'wardrobe-items', 'renders', 'thumbnails', 'collection-covers');
    
    -- Check storage policies exist
    INSERT INTO temp_verification_results
    SELECT 'STORAGE', 'Storage Policies',
           CASE WHEN COUNT(*) >= 15 THEN 'PASS' ELSE 'FAIL' END,
           'Found ' || COUNT(*) || ' storage policies',
           CASE WHEN COUNT(*) < 15 THEN 'Run storage policies migration' ELSE 'No action needed' END
    FROM pg_policies 
    WHERE tablename = 'objects' 
    AND schemaname = 'storage';
    
    -- ======================================================================
    -- 6. INDEXES VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'PERFORMANCE', 'Performance Indexes',
           CASE WHEN COUNT(*) >= 30 THEN 'PASS' 
                WHEN COUNT(*) >= 20 THEN 'WARN'
                ELSE 'FAIL' END,
           'Found ' || COUNT(*) || ' indexes for performance optimization',
           CASE WHEN COUNT(*) < 20 THEN 'Run performance optimization migrations'
                WHEN COUNT(*) < 30 THEN 'Consider additional indexes for better performance'
                ELSE 'No action needed' END
    FROM pg_indexes 
    WHERE schemaname = 'public'
    AND indexname NOT LIKE '%_pkey';
    
    -- ======================================================================
    -- 7. TRIGGERS VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'AUTOMATION', 'Database Triggers',
           CASE WHEN COUNT(*) >= 8 THEN 'PASS' ELSE 'WARN' END,
           'Found ' || COUNT(*) || ' active triggers',
           CASE WHEN COUNT(*) < 8 THEN 'Check trigger creation migrations' ELSE 'No action needed' END
    FROM information_schema.triggers 
    WHERE trigger_schema = 'public';
    
    -- ======================================================================
    -- 8. MATERIALIZED VIEWS VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'ANALYTICS', 'Materialized Views',
           CASE WHEN COUNT(*) >= 2 THEN 'PASS' ELSE 'WARN' END,
           'Found ' || COUNT(*) || ' materialized views for analytics',
           CASE WHEN COUNT(*) < 2 THEN 'Run performance optimization migrations' ELSE 'No action needed' END
    FROM pg_matviews 
    WHERE schemaname = 'public';
    
    -- ======================================================================
    -- 9. EXTENSION VERIFICATION
    -- ======================================================================
    
    INSERT INTO temp_verification_results
    SELECT 'EXTENSIONS', 'Required Extensions',
           CASE WHEN COUNT(*) >= 2 THEN 'PASS' ELSE 'FAIL' END,
           'Found ' || COUNT(*) || ' required extensions (uuid-ossp, pgcrypto)',
           CASE WHEN COUNT(*) < 2 THEN 'Enable required PostgreSQL extensions' ELSE 'No action needed' END
    FROM pg_extension 
    WHERE extname IN ('uuid-ossp', 'pgcrypto');
    
    -- ======================================================================
    -- 10. APPLICATION FLOW TESTING
    -- ======================================================================
    
    -- Test user registration flow
    BEGIN
        INSERT INTO temp_verification_results
        SELECT 'WORKFLOW', 'User Registration Flow', 'PASS', 'User registration workflow functional', 'No action needed'
        FROM (SELECT public.test_user_registration()) test
        WHERE NOT EXISTS (SELECT 1 FROM public.test_user_registration() WHERE status = 'FAIL');
        
        INSERT INTO temp_verification_results
        SELECT 'WORKFLOW', 'User Registration Flow', 'FAIL', 'User registration workflow has issues', 'Check business logic functions and triggers'
        WHERE EXISTS (SELECT 1 FROM public.test_user_registration() WHERE status = 'FAIL');
        
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO temp_verification_results
        VALUES ('WORKFLOW', 'User Registration Flow', 'ERROR', 'Could not test user registration: ' || SQLERRM, 'Check schema validation migration');
    END;
    
    -- Test render creation flow
    BEGIN
        INSERT INTO temp_verification_results
        SELECT 'WORKFLOW', 'Render Creation Flow', 'PASS', 'Render creation workflow functional', 'No action needed'
        FROM (SELECT public.test_render_flow()) test
        WHERE NOT EXISTS (SELECT 1 FROM public.test_render_flow() WHERE status = 'FAIL');
        
        INSERT INTO temp_verification_results
        SELECT 'WORKFLOW', 'Render Creation Flow', 'FAIL', 'Render creation workflow has issues', 'Check render business logic and policies'
        WHERE EXISTS (SELECT 1 FROM public.test_render_flow() WHERE status = 'FAIL');
        
    EXCEPTION WHEN OTHERS THEN
        INSERT INTO temp_verification_results
        VALUES ('WORKFLOW', 'Render Creation Flow', 'ERROR', 'Could not test render flow: ' || SQLERRM, 'Check schema validation migration');
    END;
    
    -- Return all results
    RETURN QUERY
    SELECT * FROM temp_verification_results
    ORDER BY 
        CASE check_category
            WHEN 'TABLES' THEN 1
            WHEN 'ENUMS' THEN 2
            WHEN 'FUNCTIONS' THEN 3
            WHEN 'SECURITY' THEN 4
            WHEN 'STORAGE' THEN 5
            WHEN 'PERFORMANCE' THEN 6
            WHEN 'AUTOMATION' THEN 7
            WHEN 'ANALYTICS' THEN 8
            WHEN 'EXTENSIONS' THEN 9
            WHEN 'WORKFLOW' THEN 10
            ELSE 99
        END,
        check_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- HELPER FUNCTION TO CREATE TEMP TABLE AND CLEAN UP
-- ============================================================================

CREATE OR REPLACE FUNCTION public.run_migration_verification()
RETURNS TABLE(
    check_category TEXT,
    check_name TEXT,
    status TEXT,
    details TEXT,
    recommendation TEXT
) AS $$
BEGIN
    -- Create temporary table for results
    CREATE TEMP TABLE temp_verification_results (
        check_category TEXT,
        check_name TEXT,
        status TEXT,
        details TEXT,
        recommendation TEXT
    );
    
    -- Run verification
    RETURN QUERY SELECT * FROM public.verify_migration_health();
    
    -- Clean up temp table
    DROP TABLE temp_verification_results;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- QUICK HEALTH CHECK FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.quick_health_check()
RETURNS TABLE(
    overall_status TEXT,
    critical_issues INTEGER,
    warnings INTEGER,
    passed_checks INTEGER,
    total_checks INTEGER
) AS $$
DECLARE
    result_record RECORD;
    critical_count INTEGER := 0;
    warning_count INTEGER := 0;
    pass_count INTEGER := 0;
    total_count INTEGER := 0;
BEGIN
    -- Count results by status
    FOR result_record IN SELECT * FROM public.run_migration_verification()
    LOOP
        total_count := total_count + 1;
        CASE result_record.status
            WHEN 'PASS' THEN pass_count := pass_count + 1;
            WHEN 'WARN' THEN warning_count := warning_count + 1;
            WHEN 'FAIL', 'ERROR' THEN critical_count := critical_count + 1;
        END CASE;
    END LOOP;
    
    -- Return summary
    overall_status := CASE 
        WHEN critical_count > 0 THEN 'CRITICAL_ISSUES'
        WHEN warning_count > 0 THEN 'WARNINGS'
        ELSE 'HEALTHY'
    END;
    
    critical_issues := critical_count;
    warnings := warning_count;
    passed_checks := pass_count;
    total_checks := total_count;
    
    RETURN NEXT;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- DEPLOYMENT CHECKLIST FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_deployment_checklist()
RETURNS TABLE(
    step_number INTEGER,
    step_name TEXT,
    status TEXT,
    command TEXT,
    notes TEXT
) AS $$
BEGIN
    RETURN QUERY VALUES
    (1, 'Run Database Migrations', 'PENDING', 'supabase db push', 'Apply all migration files in order'),
    (2, 'Verify Schema Health', 'PENDING', 'SELECT * FROM public.run_migration_verification();', 'Check all migrations applied correctly'),
    (3, 'Configure Storage CORS', 'PENDING', 'Via Supabase Dashboard', 'Set allowed origins for file uploads'),
    (4, 'Test Authentication Flow', 'PENDING', 'Via Application', 'Verify user signup and login works'),
    (5, 'Test Image Upload', 'PENDING', 'Via Application', 'Verify file upload to storage buckets'),
    (6, 'Test Render Creation', 'PENDING', 'Via Application', 'Verify try-on render flow works'),
    (7, 'Enable Production Monitoring', 'PENDING', 'Via Supabase Dashboard', 'Set up database monitoring and alerts'),
    (8, 'Configure Backup Schedule', 'PENDING', 'Via Supabase Dashboard', 'Set up automated database backups'),
    (9, 'Review Performance Metrics', 'PENDING', 'SELECT * FROM public.get_table_sizes();', 'Monitor query performance'),
    (10, 'Test Subscription Flow', 'PENDING', 'Via Application', 'Verify subscription and billing logic');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- MIGRATION ROLLBACK HELPER
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_rollback_info()
RETURNS TABLE(
    migration_file TEXT,
    rollback_complexity TEXT,
    rollback_notes TEXT
) AS $$
BEGIN
    RETURN QUERY VALUES
    ('001_initial_schema.sql', 'HIGH', 'Will drop all tables and data. Backup required.'),
    ('002_row_level_security.sql', 'LOW', 'Removes RLS policies. Data remains intact.'),
    ('003_seed_data.sql', 'LOW', 'Removes test data only. Production data unaffected.'),
    ('004_performance_optimizations.sql', 'MEDIUM', 'Drops materialized views and indexes. May affect performance.'),
    ('005_fix_performance_indexes.sql', 'MEDIUM', 'Corrects performance issues. Minimal impact to rollback.'),
    ('006_enhanced_rls_policies.sql', 'MEDIUM', 'Additional security policies. Review security implications.'),
    ('007_additional_performance_indexes.sql', 'LOW', 'Performance indexes only. Safe to rollback.'),
    ('008_schema_validation.sql', 'LOW', 'Validation functions only. Safe to rollback.'),
    ('009_storage_buckets_and_policies.sql', 'HIGH', 'Will remove storage buckets and uploaded files. Backup files first.'),
    ('010_migration_verification.sql', 'LOW', 'Verification functions only. Safe to rollback.');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.verify_migration_health TO authenticated;
GRANT EXECUTE ON FUNCTION public.run_migration_verification TO authenticated;
GRANT EXECUTE ON FUNCTION public.quick_health_check TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_deployment_checklist TO service_role;
GRANT EXECUTE ON FUNCTION public.get_rollback_info TO service_role;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON FUNCTION public.run_migration_verification IS 'Comprehensive verification of all database migrations';
COMMENT ON FUNCTION public.quick_health_check IS 'Quick overview of database health status';
COMMENT ON FUNCTION public.get_deployment_checklist IS 'Step-by-step deployment verification checklist';
COMMENT ON FUNCTION public.get_rollback_info IS 'Information about migration rollback complexity and risks';

-- ============================================================================
-- INITIAL VERIFICATION RUN
-- ============================================================================

-- Run verification automatically when migration is applied
DO $$
DECLARE
    health_record RECORD;
    verification_record RECORD;
BEGIN
    -- Get quick health check
    SELECT * INTO health_record FROM public.quick_health_check();
    
    -- Log results
    RAISE NOTICE '=== MIGRATION VERIFICATION COMPLETE ===';
    RAISE NOTICE 'Overall Status: %', health_record.overall_status;
    RAISE NOTICE 'Critical Issues: %', health_record.critical_issues;
    RAISE NOTICE 'Warnings: %', health_record.warnings;
    RAISE NOTICE 'Passed Checks: % / %', health_record.passed_checks, health_record.total_checks;
    
    -- Show any critical issues
    IF health_record.critical_issues > 0 THEN
        RAISE NOTICE '=== CRITICAL ISSUES FOUND ===';
        FOR verification_record IN 
            SELECT * FROM public.run_migration_verification() 
            WHERE status IN ('FAIL', 'ERROR')
        LOOP
            RAISE NOTICE '% - %: %', verification_record.check_category, verification_record.check_name, verification_record.details;
            RAISE NOTICE 'Recommendation: %', verification_record.recommendation;
        END LOOP;
    END IF;
    
    -- Show warnings
    IF health_record.warnings > 0 THEN
        RAISE NOTICE '=== WARNINGS FOUND ===';
        FOR verification_record IN 
            SELECT * FROM public.run_migration_verification() 
            WHERE status = 'WARN'
        LOOP
            RAISE NOTICE '% - %: %', verification_record.check_category, verification_record.check_name, verification_record.details;
        END LOOP;
    END IF;
    
    RAISE NOTICE '=== NEXT STEPS ===';
    IF health_record.overall_status = 'HEALTHY' THEN
        RAISE NOTICE 'All migrations applied successfully!';
        RAISE NOTICE 'Run: SELECT * FROM public.get_deployment_checklist(); for next steps.';
    ELSIF health_record.critical_issues > 0 THEN
        RAISE NOTICE 'Critical issues found. Please review and resolve before proceeding.';
        RAISE NOTICE 'Run: SELECT * FROM public.run_migration_verification(); for detailed information.';
    ELSE
        RAISE NOTICE 'Migrations applied with warnings. Review recommendations.';
        RAISE NOTICE 'Run: SELECT * FROM public.get_deployment_checklist(); to continue deployment.';
    END IF;
    
END $$;