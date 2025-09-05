#!/bin/bash

# Database Migration Script with Rollback Support
# Usage: ./migrate.sh [up|down|status|create] [migration_name]

set -e

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
MIGRATIONS_DIR="$PROJECT_ROOT/supabase/migrations"
BACKUP_DIR="$PROJECT_ROOT/backups/migrations"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

# Load environment variables
if [ -f "$PROJECT_ROOT/.env" ]; then
    export $(cat "$PROJECT_ROOT/.env" | grep -v '^#' | xargs)
fi

# Environment detection
if [ -z "$NODE_ENV" ]; then
    NODE_ENV="development"
fi

# Select correct environment file
case "$NODE_ENV" in
    production)
        ENV_FILE="$PROJECT_ROOT/.env.production"
        ;;
    staging)
        ENV_FILE="$PROJECT_ROOT/.env.staging"
        ;;
    *)
        ENV_FILE="$PROJECT_ROOT/.env.development"
        ;;
esac

if [ -f "$ENV_FILE" ]; then
    export $(cat "$ENV_FILE" | grep -v '^#' | xargs)
fi

# Validate required environment variables
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_KEY" ]; then
    echo -e "${RED}Error: SUPABASE_URL and SUPABASE_SERVICE_KEY must be set${NC}"
    exit 1
fi

# Functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Create backup before migration
create_backup() {
    log_info "Creating database backup..."
    mkdir -p "$BACKUP_DIR"
    
    # Use Supabase CLI for backup
    if command -v supabase &> /dev/null; then
        supabase db dump \
            --db-url "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" \
            > "$BACKUP_DIR/backup_${TIMESTAMP}.sql"
        
        if [ $? -eq 0 ]; then
            log_success "Backup created: $BACKUP_DIR/backup_${TIMESTAMP}.sql"
            echo "$BACKUP_DIR/backup_${TIMESTAMP}.sql" > "$BACKUP_DIR/.last_backup"
        else
            log_error "Backup failed"
            return 1
        fi
    else
        log_warning "Supabase CLI not found, using pg_dump..."
        pg_dump "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" \
            > "$BACKUP_DIR/backup_${TIMESTAMP}.sql"
    fi
}

# Restore from backup
restore_backup() {
    if [ ! -f "$BACKUP_DIR/.last_backup" ]; then
        log_error "No backup found to restore"
        return 1
    fi
    
    LAST_BACKUP=$(cat "$BACKUP_DIR/.last_backup")
    
    if [ ! -f "$LAST_BACKUP" ]; then
        log_error "Backup file not found: $LAST_BACKUP"
        return 1
    fi
    
    log_info "Restoring from backup: $LAST_BACKUP"
    
    psql "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" < "$LAST_BACKUP"
    
    if [ $? -eq 0 ]; then
        log_success "Database restored successfully"
    else
        log_error "Restore failed"
        return 1
    fi
}

# Create migration tracking table
init_migrations_table() {
    log_info "Initializing migrations table..."
    
    psql "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" <<EOF
CREATE TABLE IF NOT EXISTS schema_migrations (
    id SERIAL PRIMARY KEY,
    version VARCHAR(255) NOT NULL UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    rollback_sql TEXT,
    checksum VARCHAR(64)
);

CREATE INDEX IF NOT EXISTS idx_schema_migrations_version ON schema_migrations(version);
EOF
    
    log_success "Migrations table initialized"
}

# Get list of pending migrations
get_pending_migrations() {
    psql -t -A "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" <<EOF
SELECT m.file FROM (
    SELECT unnest(ARRAY[$(ls "$MIGRATIONS_DIR"/*.sql 2>/dev/null | xargs -I {} basename {} | sed "s/^/'/" | sed "s/$/'/" | tr '\n' ',' | sed 's/,$//')]) AS file
) m
LEFT JOIN schema_migrations sm ON sm.version = m.file
WHERE sm.version IS NULL
ORDER BY m.file;
EOF
}

# Get list of applied migrations
get_applied_migrations() {
    psql -t -A "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" <<EOF
SELECT version FROM schema_migrations ORDER BY applied_at DESC;
EOF
}

# Calculate file checksum
calculate_checksum() {
    local file=$1
    if command -v sha256sum &> /dev/null; then
        sha256sum "$file" | awk '{print $1}'
    else
        shasum -a 256 "$file" | awk '{print $1}'
    fi
}

# Run single migration
run_migration() {
    local migration_file=$1
    local migration_name=$(basename "$migration_file")
    
    log_info "Running migration: $migration_name"
    
    # Calculate checksum
    local checksum=$(calculate_checksum "$migration_file")
    
    # Begin transaction
    psql "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" <<EOF
BEGIN;

-- Run migration
\i $migration_file

-- Record migration
INSERT INTO schema_migrations (version, checksum) 
VALUES ('$migration_name', '$checksum');

COMMIT;
EOF
    
    if [ $? -eq 0 ]; then
        log_success "Migration applied: $migration_name"
    else
        log_error "Migration failed: $migration_name"
        return 1
    fi
}

# Rollback last migration
rollback_migration() {
    local last_migration=$(get_applied_migrations | head -n 1)
    
    if [ -z "$last_migration" ]; then
        log_warning "No migrations to rollback"
        return 0
    fi
    
    log_info "Rolling back migration: $last_migration"
    
    # Look for down migration file
    local down_file="${MIGRATIONS_DIR}/${last_migration%.up.sql}.down.sql"
    
    if [ -f "$down_file" ]; then
        psql "postgresql://postgres:$SUPABASE_SERVICE_KEY@db.$SUPABASE_URL:5432/postgres" <<EOF
BEGIN;

-- Run rollback
\i $down_file

-- Remove migration record
DELETE FROM schema_migrations WHERE version = '$last_migration';

COMMIT;
EOF
        
        if [ $? -eq 0 ]; then
            log_success "Migration rolled back: $last_migration"
        else
            log_error "Rollback failed: $last_migration"
            return 1
        fi
    else
        log_error "No rollback file found for: $last_migration"
        return 1
    fi
}

# Create new migration
create_migration() {
    local name=$1
    
    if [ -z "$name" ]; then
        log_error "Migration name required"
        echo "Usage: $0 create <migration_name>"
        exit 1
    fi
    
    local timestamp=$(date +%Y%m%d%H%M%S)
    local up_file="${MIGRATIONS_DIR}/${timestamp}_${name}.up.sql"
    local down_file="${MIGRATIONS_DIR}/${timestamp}_${name}.down.sql"
    
    mkdir -p "$MIGRATIONS_DIR"
    
    # Create up migration template
    cat > "$up_file" <<EOF
-- Migration: ${name}
-- Created: $(date)
-- Description: Add description here

BEGIN;

-- Add your forward migration SQL here

COMMIT;
EOF
    
    # Create down migration template
    cat > "$down_file" <<EOF
-- Rollback Migration: ${name}
-- Created: $(date)
-- Description: Rollback for ${name}

BEGIN;

-- Add your rollback SQL here

COMMIT;
EOF
    
    log_success "Created migration files:"
    echo "  - $up_file"
    echo "  - $down_file"
}

# Show migration status
show_status() {
    log_info "Migration Status for $NODE_ENV environment"
    echo ""
    
    echo -e "${BLUE}Applied Migrations:${NC}"
    local applied=$(get_applied_migrations)
    if [ -z "$applied" ]; then
        echo "  (none)"
    else
        echo "$applied" | while read migration; do
            echo "  ✓ $migration"
        done
    fi
    
    echo ""
    echo -e "${YELLOW}Pending Migrations:${NC}"
    local pending=$(get_pending_migrations)
    if [ -z "$pending" ]; then
        echo "  (none)"
    else
        echo "$pending" | while read migration; do
            echo "  ○ $migration"
        done
    fi
}

# Main execution
main() {
    local command=$1
    shift
    
    # Initialize migrations table if needed
    init_migrations_table
    
    case "$command" in
        up)
            log_info "Running migrations for $NODE_ENV environment"
            
            # Create backup first
            create_backup || exit 1
            
            # Get pending migrations
            pending=$(get_pending_migrations)
            
            if [ -z "$pending" ]; then
                log_info "No pending migrations"
                exit 0
            fi
            
            # Run each pending migration
            echo "$pending" | while read migration; do
                if [ -n "$migration" ]; then
                    run_migration "$MIGRATIONS_DIR/$migration" || {
                        log_error "Migration failed, initiating rollback..."
                        restore_backup
                        exit 1
                    }
                fi
            done
            
            log_success "All migrations completed successfully"
            ;;
            
        down)
            log_info "Rolling back last migration for $NODE_ENV environment"
            create_backup || exit 1
            rollback_migration || {
                log_error "Rollback failed, restoring from backup..."
                restore_backup
                exit 1
            }
            ;;
            
        status)
            show_status
            ;;
            
        create)
            create_migration "$1"
            ;;
            
        restore)
            log_warning "Restoring database from last backup"
            restore_backup
            ;;
            
        *)
            echo "Database Migration Tool"
            echo ""
            echo "Usage: $0 [command] [options]"
            echo ""
            echo "Commands:"
            echo "  up       - Run all pending migrations"
            echo "  down     - Rollback last migration"
            echo "  status   - Show migration status"
            echo "  create   - Create new migration files"
            echo "  restore  - Restore from last backup"
            echo ""
            echo "Environment: $NODE_ENV"
            exit 1
            ;;
    esac
}

# Run main function
main "$@"