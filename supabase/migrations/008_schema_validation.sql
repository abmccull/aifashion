-- Schema Validation and Testing
-- Validates that the database schema aligns with application requirements

-- ============================================================================
-- VALIDATION FUNCTIONS
-- ============================================================================

-- Function to validate all required tables exist
CREATE OR REPLACE FUNCTION public.validate_tables_exist()
RETURNS TABLE(
    table_name TEXT,
    exists BOOLEAN,
    status TEXT
) AS $$
DECLARE
    required_tables TEXT[] := ARRAY[
        'profiles',
        'subscriptions', 
        'base_looks',
        'wardrobe_items',
        'renders',
        'credits_log',
        'collections',
        'collection_items',
        'user_preferences',
        'audit_logs',
        'performance_logs'
    ];
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY required_tables
    LOOP
        table_name := tbl;
        exists := (
            SELECT COUNT(*) > 0 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = tbl
        );
        status := CASE WHEN exists THEN 'OK' ELSE 'MISSING' END;
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to validate all required columns exist
CREATE OR REPLACE FUNCTION public.validate_columns_exist()
RETURNS TABLE(
    table_name TEXT,
    column_name TEXT,
    exists BOOLEAN,
    data_type TEXT,
    status TEXT
) AS $$
DECLARE
    rec RECORD;
BEGIN
    -- Validate profiles table columns
    FOR rec IN SELECT 'profiles' as tbl, unnest(ARRAY['id', 'user_id', 'email', 'display_name', 'height_cm', 'gender_presentation', 'style_prefs', 'onboarding_completed', 'content_filtering', 'created_at', 'updated_at']) as col
    LOOP
        table_name := rec.tbl;
        column_name := rec.col;
        SELECT 
            COUNT(*) > 0,
            COALESCE(data_type, 'N/A')
        INTO exists, data_type
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = rec.tbl 
        AND column_name = rec.col;
        
        status := CASE WHEN exists THEN 'OK' ELSE 'MISSING' END;
        RETURN NEXT;
    END LOOP;
    
    -- Validate renders table columns
    FOR rec IN SELECT 'renders' as tbl, unnest(ARRAY['id', 'user_id', 'base_look_id', 'wardrobe_item_id', 'status', 'output_url', 'compute_ms', 'is_favorite', 'created_at', 'updated_at']) as col
    LOOP
        table_name := rec.tbl;
        column_name := rec.col;
        SELECT 
            COUNT(*) > 0,
            COALESCE(data_type, 'N/A')
        INTO exists, data_type
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = rec.tbl 
        AND column_name = rec.col;
        
        status := CASE WHEN exists THEN 'OK' ELSE 'MISSING' END;
        RETURN NEXT;
    END LOOP;
    
    -- Validate wardrobe_items table columns
    FOR rec IN SELECT 'wardrobe_items' as tbl, unnest(ARRAY['id', 'user_id', 'name', 'image_url', 'type', 'color', 'brand', 'is_favorite', 'created_at', 'updated_at']) as col
    LOOP
        table_name := rec.tbl;
        column_name := rec.col;
        SELECT 
            COUNT(*) > 0,
            COALESCE(data_type, 'N/A')
        INTO exists, data_type
        FROM information_schema.columns 
        WHERE table_schema = 'public' 
        AND table_name = rec.tbl 
        AND column_name = rec.col;
        
        status := CASE WHEN exists THEN 'OK' ELSE 'MISSING' END;
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to validate all required enums exist
CREATE OR REPLACE FUNCTION public.validate_enums_exist()
RETURNS TABLE(
    enum_name TEXT,
    exists BOOLEAN,
    values TEXT[],
    status TEXT
) AS $$
DECLARE
    required_enums TEXT[] := ARRAY[
        'subscription_status',
        'subscription_platform',
        'render_status',
        'wardrobe_item_type'
    ];
    enum_type TEXT;
BEGIN
    FOREACH enum_type IN ARRAY required_enums
    LOOP
        enum_name := enum_type;
        SELECT 
            COUNT(*) > 0,
            ARRAY(SELECT enumlabel FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = enum_type))
        INTO exists, values
        FROM pg_type 
        WHERE typname = enum_type;
        
        status := CASE WHEN exists THEN 'OK' ELSE 'MISSING' END;
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to validate all required functions exist
CREATE OR REPLACE FUNCTION public.validate_functions_exist()
RETURNS TABLE(
    function_name TEXT,
    exists BOOLEAN,
    return_type TEXT,
    status TEXT
) AS $$
DECLARE
    required_functions TEXT[] := ARRAY[
        'check_user_credits',
        'consume_credits',
        'has_active_subscription',
        'check_render_limit'
    ];
    func TEXT;
BEGIN
    FOREACH func IN ARRAY required_functions
    LOOP
        function_name := func;
        SELECT 
            COUNT(*) > 0,
            COALESCE(pg_get_function_result(oid), 'N/A')
        INTO exists, return_type
        FROM pg_proc 
        WHERE proname = func 
        AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public');
        
        status := CASE WHEN exists THEN 'OK' ELSE 'MISSING' END;
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to validate RLS policies exist
CREATE OR REPLACE FUNCTION public.validate_rls_policies()
RETURNS TABLE(
    table_name TEXT,
    policy_count BIGINT,
    rls_enabled BOOLEAN,
    status TEXT
) AS $$
DECLARE
    protected_tables TEXT[] := ARRAY[
        'profiles',
        'subscriptions',
        'base_looks', 
        'wardrobe_items',
        'renders',
        'credits_log',
        'collections',
        'collection_items',
        'user_preferences',
        'audit_logs'
    ];
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY protected_tables
    LOOP
        table_name := tbl;
        
        SELECT 
            COUNT(*),
            c.relrowsecurity
        INTO policy_count, rls_enabled
        FROM pg_policy p
        JOIN pg_class c ON p.polrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        WHERE n.nspname = 'public' 
        AND c.relname = tbl
        GROUP BY c.relrowsecurity;
        
        -- Handle case where no policies exist
        IF policy_count IS NULL THEN
            policy_count := 0;
            SELECT relrowsecurity INTO rls_enabled
            FROM pg_class c
            JOIN pg_namespace n ON c.relnamespace = n.oid
            WHERE n.nspname = 'public' AND c.relname = tbl;
        END IF;
        
        status := CASE 
            WHEN NOT rls_enabled THEN 'RLS_DISABLED'
            WHEN policy_count = 0 THEN 'NO_POLICIES' 
            WHEN policy_count < 2 THEN 'INSUFFICIENT_POLICIES'
            ELSE 'OK' 
        END;
        
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Function to validate indexes exist
CREATE OR REPLACE FUNCTION public.validate_performance_indexes()
RETURNS TABLE(
    table_name TEXT,
    index_count BIGINT,
    has_primary_key BOOLEAN,
    has_foreign_keys BOOLEAN,
    status TEXT
) AS $$
DECLARE
    main_tables TEXT[] := ARRAY[
        'profiles',
        'subscriptions',
        'base_looks',
        'wardrobe_items', 
        'renders',
        'collections'
    ];
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY main_tables
    LOOP
        table_name := tbl;
        
        -- Count indexes
        SELECT COUNT(*)
        INTO index_count
        FROM pg_indexes 
        WHERE schemaname = 'public' 
        AND tablename = tbl;
        
        -- Check for primary key
        SELECT COUNT(*) > 0
        INTO has_primary_key
        FROM pg_constraint
        WHERE conrelid = (
            SELECT oid FROM pg_class 
            WHERE relname = tbl 
            AND relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
        )
        AND contype = 'p';
        
        -- Check for foreign keys
        SELECT COUNT(*) > 0  
        INTO has_foreign_keys
        FROM pg_constraint
        WHERE conrelid = (
            SELECT oid FROM pg_class 
            WHERE relname = tbl 
            AND relnamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')
        )
        AND contype = 'f';
        
        status := CASE
            WHEN NOT has_primary_key THEN 'NO_PRIMARY_KEY'
            WHEN index_count < 2 THEN 'INSUFFICIENT_INDEXES'
            ELSE 'OK'
        END;
        
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- COMPREHENSIVE SCHEMA VALIDATION
-- ============================================================================

-- Master validation function
CREATE OR REPLACE FUNCTION public.validate_schema_complete()
RETURNS TABLE(
    validation_type TEXT,
    item_name TEXT,
    status TEXT,
    details TEXT
) AS $$
BEGIN
    -- Validate tables
    RETURN QUERY
    SELECT 'TABLE'::TEXT, t.table_name, t.status, ''::TEXT
    FROM public.validate_tables_exist() t;
    
    -- Validate enums  
    RETURN QUERY
    SELECT 'ENUM'::TEXT, e.enum_name, e.status, array_to_string(e.values, ', ')
    FROM public.validate_enums_exist() e;
    
    -- Validate functions
    RETURN QUERY  
    SELECT 'FUNCTION'::TEXT, f.function_name, f.status, f.return_type
    FROM public.validate_functions_exist() f;
    
    -- Validate RLS
    RETURN QUERY
    SELECT 'RLS'::TEXT, r.table_name, r.status, 
           'Policies: ' || r.policy_count || ', RLS: ' || r.rls_enabled
    FROM public.validate_rls_policies() r;
    
    -- Validate indexes
    RETURN QUERY
    SELECT 'INDEXES'::TEXT, i.table_name, i.status,
           'Count: ' || i.index_count || ', PK: ' || i.has_primary_key || ', FK: ' || i.has_foreign_keys  
    FROM public.validate_performance_indexes() i;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- APPLICATION-SPECIFIC VALIDATION TESTS
-- ============================================================================

-- Test user registration flow
CREATE OR REPLACE FUNCTION public.test_user_registration()
RETURNS TABLE(
    test_name TEXT,
    status TEXT,
    error_message TEXT
) AS $$
DECLARE
    test_user_id UUID := gen_random_uuid();
    credit_balance INTEGER;
BEGIN
    -- Test 1: Create profile
    BEGIN
        INSERT INTO public.profiles (user_id, display_name, onboarding_completed)
        VALUES (test_user_id, 'Test User', false);
        
        test_name := 'Create Profile';
        status := 'PASS';
        error_message := '';
        RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
        test_name := 'Create Profile';
        status := 'FAIL';
        error_message := SQLERRM;
        RETURN NEXT;
    END;
    
    -- Test 2: Check signup credit granted
    BEGIN
        SELECT public.check_user_credits(test_user_id) INTO credit_balance;
        
        test_name := 'Signup Credit';
        IF credit_balance > 0 THEN
            status := 'PASS';
            error_message := 'Credits: ' || credit_balance;
        ELSE
            status := 'FAIL';
            error_message := 'No credits granted';
        END IF;
        RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
        test_name := 'Signup Credit';
        status := 'FAIL';
        error_message := SQLERRM;
        RETURN NEXT;
    END;
    
    -- Test 3: Create base look
    BEGIN
        INSERT INTO public.base_looks (user_id, image_url, is_primary)
        VALUES (test_user_id, 'https://test.com/image.jpg', true);
        
        test_name := 'Create Base Look';
        status := 'PASS';
        error_message := '';
        RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
        test_name := 'Create Base Look';
        status := 'FAIL';
        error_message := SQLERRM;
        RETURN NEXT;
    END;
    
    -- Test 4: Create wardrobe item
    BEGIN
        INSERT INTO public.wardrobe_items (user_id, image_url, type, name)
        VALUES (test_user_id, 'https://test.com/shirt.jpg', 'shirt', 'Test Shirt');
        
        test_name := 'Create Wardrobe Item';
        status := 'PASS';
        error_message := '';
        RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
        test_name := 'Create Wardrobe Item';
        status := 'FAIL';
        error_message := SQLERRM;
        RETURN NEXT;
    END;
    
    -- Cleanup
    DELETE FROM public.profiles WHERE user_id = test_user_id;
END;
$$ LANGUAGE plpgsql;

-- Test render creation flow
CREATE OR REPLACE FUNCTION public.test_render_flow()
RETURNS TABLE(
    test_name TEXT,
    status TEXT,
    error_message TEXT  
) AS $$
DECLARE
    test_user_id UUID := gen_random_uuid();
    base_look_id UUID;
    wardrobe_item_id UUID;
    render_id UUID;
BEGIN
    -- Setup test data
    INSERT INTO public.profiles (user_id, display_name) 
    VALUES (test_user_id, 'Test User');
    
    INSERT INTO public.base_looks (user_id, image_url, is_primary) 
    VALUES (test_user_id, 'https://test.com/base.jpg', true)
    RETURNING id INTO base_look_id;
    
    INSERT INTO public.wardrobe_items (user_id, image_url, type) 
    VALUES (test_user_id, 'https://test.com/item.jpg', 'shirt')
    RETURNING id INTO wardrobe_item_id;
    
    -- Test render creation
    BEGIN
        INSERT INTO public.renders (user_id, base_look_id, wardrobe_item_id, status)
        VALUES (test_user_id, base_look_id, wardrobe_item_id, 'pending')
        RETURNING id INTO render_id;
        
        test_name := 'Create Render';
        status := 'PASS';
        error_message := '';
        RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
        test_name := 'Create Render';
        status := 'FAIL';
        error_message := SQLERRM;
        RETURN NEXT;
    END;
    
    -- Test render status update
    BEGIN
        UPDATE public.renders 
        SET status = 'completed', compute_ms = 1500
        WHERE id = render_id;
        
        test_name := 'Update Render Status';
        status := 'PASS';
        error_message := '';
        RETURN NEXT;
    EXCEPTION WHEN OTHERS THEN
        test_name := 'Update Render Status';
        status := 'FAIL';
        error_message := SQLERRM;
        RETURN NEXT;
    END;
    
    -- Cleanup
    DELETE FROM public.profiles WHERE user_id = test_user_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- RUN VALIDATION TESTS
-- ============================================================================

-- Create a summary validation report
CREATE OR REPLACE FUNCTION public.get_validation_report()
RETURNS TABLE(
    category TEXT,
    total_items INTEGER,
    passed_items INTEGER,
    failed_items INTEGER,
    pass_rate NUMERIC
) AS $$
BEGIN
    RETURN QUERY
    WITH validation_data AS (
        SELECT validation_type, 
               COUNT(*) as total,
               COUNT(*) FILTER (WHERE status = 'OK' OR status = 'PASS') as passed,
               COUNT(*) FILTER (WHERE status != 'OK' AND status != 'PASS') as failed
        FROM public.validate_schema_complete()
        GROUP BY validation_type
        
        UNION ALL
        
        SELECT 'USER_TESTS' as validation_type,
               COUNT(*) as total,
               COUNT(*) FILTER (WHERE status = 'PASS') as passed,
               COUNT(*) FILTER (WHERE status = 'FAIL') as failed
        FROM public.test_user_registration()
        
        UNION ALL
        
        SELECT 'RENDER_TESTS' as validation_type,
               COUNT(*) as total,
               COUNT(*) FILTER (WHERE status = 'PASS') as passed,
               COUNT(*) FILTER (WHERE status = 'FAIL') as failed
        FROM public.test_render_flow()
    )
    SELECT 
        validation_type::TEXT as category,
        total::INTEGER as total_items,
        passed::INTEGER as passed_items,
        failed::INTEGER as failed_items,
        CASE WHEN total > 0 THEN ROUND((passed::NUMERIC / total::NUMERIC) * 100, 2) ELSE 0 END as pass_rate
    FROM validation_data;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION public.validate_tables_exist TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_columns_exist TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_enums_exist TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_functions_exist TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_rls_policies TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_performance_indexes TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_schema_complete TO authenticated;
GRANT EXECUTE ON FUNCTION public.test_user_registration TO authenticated;
GRANT EXECUTE ON FUNCTION public.test_render_flow TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_validation_report TO authenticated;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON FUNCTION public.validate_schema_complete IS 'Comprehensive validation of database schema alignment';
COMMENT ON FUNCTION public.test_user_registration IS 'Tests user registration and onboarding flow';
COMMENT ON FUNCTION public.test_render_flow IS 'Tests render creation and processing flow';
COMMENT ON FUNCTION public.get_validation_report IS 'Generates summary validation report with pass/fail rates';