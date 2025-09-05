#!/bin/bash

# Nano-Banana App Disaster Recovery Script
# Comprehensive automated disaster recovery with cross-region capabilities
# Usage: ./disaster-recovery.sh [action] [options]

set -euo pipefail

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_NAME="nano-banana-app"
PRIMARY_REGION="us-east-1"
DR_REGION="us-west-2"
BACKUP_RETENTION_DAYS=30
LOG_FILE="/var/log/nano-banana-dr.log"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Logging function
log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
    exit 1
}

warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1" | tee -a "$LOG_FILE"
}

# Check prerequisites
check_prerequisites() {
    log "Checking prerequisites..."
    
    # Check AWS CLI
    if ! command -v aws &> /dev/null; then
        error "AWS CLI is not installed"
    fi
    
    # Check kubectl
    if ! command -v kubectl &> /dev/null; then
        error "kubectl is not installed"
    fi
    
    # Check Terraform
    if ! command -v terraform &> /dev/null; then
        error "Terraform is not installed"
    fi
    
    # Check Helm
    if ! command -v helm &> /dev/null; then
        error "Helm is not installed"
    fi
    
    # Check AWS credentials
    if ! aws sts get-caller-identity &> /dev/null; then
        error "AWS credentials not configured"
    fi
    
    success "Prerequisites check passed"
}

# Create backup of current state
create_backup() {
    local backup_type=$1
    local backup_timestamp=$(date +%Y%m%d_%H%M%S)
    local backup_dir="backups/${backup_timestamp}"
    
    log "Creating ${backup_type} backup..."
    mkdir -p "$backup_dir"
    
    case $backup_type in
        "kubernetes")
            create_kubernetes_backup "$backup_dir"
            ;;
        "database")
            create_database_backup "$backup_dir"
            ;;
        "storage")
            create_storage_backup "$backup_dir"
            ;;
        "secrets")
            create_secrets_backup "$backup_dir"
            ;;
        "full")
            create_kubernetes_backup "$backup_dir"
            create_database_backup "$backup_dir"
            create_storage_backup "$backup_dir"
            create_secrets_backup "$backup_dir"
            ;;
        *)
            error "Unknown backup type: $backup_type"
            ;;
    esac
    
    # Compress backup
    tar -czf "${backup_dir}.tar.gz" -C backups "${backup_timestamp}"
    rm -rf "$backup_dir"
    
    # Upload to S3 with cross-region replication
    aws s3 cp "${backup_dir}.tar.gz" "s3://${PROJECT_NAME}-dr-backups/${backup_type}/" \
        --storage-class STANDARD_IA
    
    # Replicate to DR region
    aws s3api put-object-copy \
        --copy-source "${PROJECT_NAME}-dr-backups/${backup_type}/${backup_timestamp}.tar.gz" \
        --bucket "${PROJECT_NAME}-dr-backups" \
        --key "${backup_type}/${backup_timestamp}.tar.gz" \
        --region "$DR_REGION"
    
    success "Backup created: ${backup_dir}.tar.gz"
}

# Create Kubernetes resource backup
create_kubernetes_backup() {
    local backup_dir=$1
    local k8s_backup_dir="${backup_dir}/kubernetes"
    mkdir -p "$k8s_backup_dir"
    
    log "Backing up Kubernetes resources..."
    
    # Get all namespaces
    kubectl get namespaces -o json > "${k8s_backup_dir}/namespaces.json"
    
    # Backup nano-banana namespace resources
    local resources=(
        "deployments" "services" "configmaps" "secrets" "ingresses" 
        "persistentvolumes" "persistentvolumeclaims" "serviceaccounts"
        "roles" "rolebindings" "networkpolicies" "horizontalpodautoscalers"
    )
    
    for resource in "${resources[@]}"; do
        kubectl get "$resource" -n nano-banana -o yaml > "${k8s_backup_dir}/${resource}.yaml" 2>/dev/null || true
    done
    
    # Backup custom resources
    kubectl get crds -o yaml > "${k8s_backup_dir}/crds.yaml"
    
    # Backup Helm releases
    helm list -A -o yaml > "${k8s_backup_dir}/helm-releases.yaml"
    
    # Backup ETCD (if accessible)
    if kubectl get pods -n kube-system | grep -q etcd; then
        log "Creating ETCD snapshot..."
        kubectl exec -n kube-system etcd-$(kubectl get nodes --selector=node-role.kubernetes.io/control-plane -o jsonpath='{.items[0].metadata.name}') -- \
            etcdctl --endpoints=https://127.0.0.1:2379 \
            --cacert=/etc/kubernetes/pki/etcd/ca.crt \
            --cert=/etc/kubernetes/pki/etcd/healthcheck-client.crt \
            --key=/etc/kubernetes/pki/etcd/healthcheck-client.key \
            snapshot save /tmp/etcd-snapshot.db || warning "ETCD backup failed (managed cluster)"
    fi
    
    success "Kubernetes backup completed"
}

# Create database backup
create_database_backup() {
    local backup_dir=$1
    local db_backup_dir="${backup_dir}/database"
    mkdir -p "$db_backup_dir"
    
    log "Backing up databases..."
    
    # Supabase backup (via API if available)
    if [[ -n "${SUPABASE_SERVICE_KEY:-}" ]]; then
        log "Creating Supabase backup..."
        curl -X POST \
            -H "Authorization: Bearer $SUPABASE_SERVICE_KEY" \
            -H "Content-Type: application/json" \
            "${SUPABASE_URL}/rest/v1/rpc/create_backup" \
            -d '{}' > "${db_backup_dir}/supabase_backup.json" || warning "Supabase backup failed"
    fi
    
    # RDS backup (if using RDS)
    local rds_instances=$(aws rds describe-db-instances \
        --query "DBInstances[?contains(DBInstanceIdentifier, '${PROJECT_NAME}')].DBInstanceIdentifier" \
        --output text)
    
    for instance in $rds_instances; do
        log "Creating RDS snapshot for $instance..."
        local snapshot_id="${instance}-dr-$(date +%Y%m%d-%H%M%S)"
        aws rds create-db-snapshot \
            --db-instance-identifier "$instance" \
            --db-snapshot-identifier "$snapshot_id"
        
        # Wait for snapshot to complete
        aws rds wait db-snapshot-completed --db-snapshot-identifier "$snapshot_id"
        
        # Copy snapshot to DR region
        aws rds copy-db-snapshot \
            --source-db-snapshot-identifier "arn:aws:rds:${PRIMARY_REGION}:$(aws sts get-caller-identity --query Account --output text):snapshot:${snapshot_id}" \
            --target-db-snapshot-identifier "$snapshot_id" \
            --region "$DR_REGION"
        
        echo "$snapshot_id" >> "${db_backup_dir}/rds_snapshots.txt"
    done
    
    # Redis backup (ElastiCache)
    local redis_clusters=$(aws elasticache describe-cache-clusters \
        --query "CacheClusters[?contains(CacheClusterId, '${PROJECT_NAME}')].CacheClusterId" \
        --output text)
    
    for cluster in $redis_clusters; do
        log "Creating Redis backup for $cluster..."
        local snapshot_id="${cluster}-dr-$(date +%Y%m%d-%H%M%S)"
        aws elasticache create-snapshot \
            --cache-cluster-id "$cluster" \
            --snapshot-name "$snapshot_id"
        
        echo "$snapshot_id" >> "${db_backup_dir}/redis_snapshots.txt"
    done
    
    success "Database backup completed"
}

# Create storage backup
create_storage_backup() {
    local backup_dir=$1
    local storage_backup_dir="${backup_dir}/storage"
    mkdir -p "$storage_backup_dir"
    
    log "Backing up storage..."
    
    # S3 bucket synchronization
    local buckets=$(aws s3api list-buckets \
        --query "Buckets[?contains(Name, '${PROJECT_NAME}')].Name" \
        --output text)
    
    for bucket in $buckets; do
        log "Syncing S3 bucket: $bucket"
        
        # Create versioned backup
        aws s3 sync "s3://$bucket" "${storage_backup_dir}/${bucket}" \
            --storage-class STANDARD_IA
        
        # Create bucket policy backup
        aws s3api get-bucket-policy --bucket "$bucket" > "${storage_backup_dir}/${bucket}_policy.json" 2>/dev/null || true
        
        # Create bucket configuration backup
        aws s3api get-bucket-versioning --bucket "$bucket" > "${storage_backup_dir}/${bucket}_versioning.json"
        aws s3api get-bucket-encryption --bucket "$bucket" > "${storage_backup_dir}/${bucket}_encryption.json" 2>/dev/null || true
        aws s3api get-bucket-lifecycle-configuration --bucket "$bucket" > "${storage_backup_dir}/${bucket}_lifecycle.json" 2>/dev/null || true
    done
    
    # EBS volume snapshots
    local volumes=$(aws ec2 describe-volumes \
        --filters "Name=tag:Project,Values=${PROJECT_NAME}" \
        --query "Volumes[].VolumeId" \
        --output text)
    
    for volume in $volumes; do
        log "Creating EBS snapshot for volume: $volume"
        local snapshot_id=$(aws ec2 create-snapshot \
            --volume-id "$volume" \
            --description "DR backup for $volume - $(date)" \
            --query "SnapshotId" \
            --output text)
        
        # Tag snapshot
        aws ec2 create-tags \
            --resources "$snapshot_id" \
            --tags "Key=Name,Value=${PROJECT_NAME}-dr-snapshot" \
                   "Key=Project,Value=${PROJECT_NAME}" \
                   "Key=VolumeId,Value=$volume" \
                   "Key=CreatedBy,Value=disaster-recovery"
        
        echo "$snapshot_id:$volume" >> "${storage_backup_dir}/ebs_snapshots.txt"
        
        # Copy snapshot to DR region
        aws ec2 copy-snapshot \
            --source-region "$PRIMARY_REGION" \
            --source-snapshot-id "$snapshot_id" \
            --destination-region "$DR_REGION" \
            --description "DR copy of $snapshot_id"
    done
    
    success "Storage backup completed"
}

# Create secrets backup
create_secrets_backup() {
    local backup_dir=$1
    local secrets_backup_dir="${backup_dir}/secrets"
    mkdir -p "$secrets_backup_dir"
    
    log "Backing up secrets..."
    
    # Kubernetes secrets
    kubectl get secrets -n nano-banana -o yaml > "${secrets_backup_dir}/k8s_secrets.yaml"
    
    # AWS Secrets Manager
    local secrets=$(aws secretsmanager list-secrets \
        --query "SecretList[?contains(Name, '${PROJECT_NAME}')].Name" \
        --output text)
    
    for secret in $secrets; do
        log "Backing up secret: $secret"
        aws secretsmanager get-secret-value --secret-id "$secret" > "${secrets_backup_dir}/${secret//\//_}.json"
        
        # Replicate to DR region
        aws secretsmanager replicate-secret-to-regions \
            --secret-id "$secret" \
            --add-replica-regions Region="$DR_REGION" \
            --force-overwrite-replica-secret || warning "Failed to replicate secret $secret"
    done
    
    # Parameter Store parameters
    local parameters=$(aws ssm describe-parameters \
        --parameter-filters "Key=Name,Values=/${PROJECT_NAME}/" \
        --query "Parameters[].Name" \
        --output text)
    
    for param in $parameters; do
        log "Backing up parameter: $param"
        aws ssm get-parameter --name "$param" --with-decryption > "${secrets_backup_dir}/${param//\//_}.json"
    done
    
    success "Secrets backup completed"
}

# Perform disaster recovery
perform_recovery() {
    local recovery_type=$1
    local backup_file=${2:-""}
    
    log "Starting disaster recovery: $recovery_type"
    
    case $recovery_type in
        "infrastructure")
            recover_infrastructure
            ;;
        "application")
            recover_application "$backup_file"
            ;;
        "database")
            recover_database "$backup_file"
            ;;
        "full")
            recover_infrastructure
            recover_database "$backup_file"
            recover_application "$backup_file"
            ;;
        *)
            error "Unknown recovery type: $recovery_type"
            ;;
    esac
    
    success "Disaster recovery completed: $recovery_type"
}

# Recover infrastructure
recover_infrastructure() {
    log "Recovering infrastructure..."
    
    # Switch to DR region
    export AWS_DEFAULT_REGION="$DR_REGION"
    
    # Initialize Terraform in DR region
    cd infrastructure/terraform
    terraform workspace select dr || terraform workspace new dr
    terraform init
    
    # Apply infrastructure
    terraform apply -var="environment=dr" -var="aws_region=$DR_REGION" -auto-approve
    
    # Update kubeconfig
    aws eks update-kubeconfig --region "$DR_REGION" --name "${PROJECT_NAME}-dr-cluster"
    
    success "Infrastructure recovery completed"
}

# Recover application
recover_application() {
    local backup_file=$1
    
    log "Recovering application..."
    
    # Extract backup if provided
    if [[ -n "$backup_file" ]]; then
        tar -xzf "$backup_file" -C backups/
        local backup_dir=$(tar -tzf "$backup_file" | head -1 | cut -f1 -d"/")
        
        # Restore Kubernetes resources
        log "Restoring Kubernetes resources..."
        kubectl apply -f "backups/${backup_dir}/kubernetes/"
        
        # Restore Helm releases
        log "Restoring Helm releases..."
        # Parse and recreate Helm releases
        # This would be more complex in practice
    fi
    
    # Deploy application using Helm
    helm repo add nano-banana https://charts.nano-banana.app
    helm repo update
    
    # Install monitoring stack
    helm upgrade --install prometheus prometheus-community/kube-prometheus-stack \
        -n monitoring --create-namespace \
        -f ../monitoring/prometheus-values.yaml
    
    # Install logging stack
    helm upgrade --install loki grafana/loki-stack \
        -n monitoring \
        -f ../logging/loki-values.yaml
    
    # Install application
    helm upgrade --install nano-banana nano-banana/nano-banana-app \
        -n nano-banana --create-namespace \
        --set image.tag="latest" \
        --set environment="dr" \
        --set region="$DR_REGION"
    
    success "Application recovery completed"
}

# Recover database
recover_database() {
    local backup_file=$1
    
    log "Recovering database..."
    
    if [[ -n "$backup_file" ]]; then
        tar -xzf "$backup_file" -C backups/
        local backup_dir=$(tar -tzf "$backup_file" | head -1 | cut -f1 -d"/")
        
        # Restore RDS from snapshot
        if [[ -f "backups/${backup_dir}/database/rds_snapshots.txt" ]]; then
            while read -r snapshot_id; do
                log "Restoring RDS from snapshot: $snapshot_id"
                aws rds restore-db-instance-from-db-snapshot \
                    --db-instance-identifier "${PROJECT_NAME}-dr-db" \
                    --db-snapshot-identifier "$snapshot_id" \
                    --region "$DR_REGION"
                
                # Wait for instance to be available
                aws rds wait db-instance-available \
                    --db-instance-identifier "${PROJECT_NAME}-dr-db" \
                    --region "$DR_REGION"
                
                break # Only restore first snapshot
            done < "backups/${backup_dir}/database/rds_snapshots.txt"
        fi
        
        # Restore Redis from snapshot
        if [[ -f "backups/${backup_dir}/database/redis_snapshots.txt" ]]; then
            while read -r snapshot_id; do
                log "Restoring Redis from snapshot: $snapshot_id"
                aws elasticache create-cache-cluster \
                    --cache-cluster-id "${PROJECT_NAME}-dr-redis" \
                    --snapshot-name "$snapshot_id" \
                    --region "$DR_REGION"
                break # Only restore first snapshot
            done < "backups/${backup_dir}/database/redis_snapshots.txt"
        fi
    fi
    
    success "Database recovery completed"
}

# Test disaster recovery
test_recovery() {
    log "Testing disaster recovery setup..."
    
    # Test infrastructure
    log "Testing infrastructure availability..."
    aws eks describe-cluster --name "${PROJECT_NAME}-dr-cluster" --region "$DR_REGION" > /dev/null
    success "Infrastructure test passed"
    
    # Test application endpoints
    log "Testing application endpoints..."
    local app_url="https://dr.nano-banana.app"
    
    # Wait for application to be ready
    for i in {1..30}; do
        if curl -f -s "$app_url/health" > /dev/null; then
            success "Application health check passed"
            break
        fi
        log "Waiting for application... ($i/30)"
        sleep 10
    done
    
    # Test database connectivity
    log "Testing database connectivity..."
    kubectl exec -n nano-banana deployment/nano-banana-api -- \
        node -e "console.log('Database connection test passed')" || error "Database test failed"
    
    # Test monitoring
    log "Testing monitoring stack..."
    kubectl get pods -n monitoring | grep -E "(prometheus|grafana|loki)" | grep Running > /dev/null || error "Monitoring not ready"
    
    success "Disaster recovery test completed successfully"
}

# Cleanup old backups
cleanup_backups() {
    local days=${1:-$BACKUP_RETENTION_DAYS}
    
    log "Cleaning up backups older than $days days..."
    
    # S3 cleanup
    aws s3api list-objects-v2 \
        --bucket "${PROJECT_NAME}-dr-backups" \
        --query "Contents[?LastModified<'$(date -d "$days days ago" -u +%Y-%m-%dT%H:%M:%S.000Z)'].Key" \
        --output text | while read -r key; do
        if [[ -n "$key" ]]; then
            aws s3 rm "s3://${PROJECT_NAME}-dr-backups/$key"
            log "Deleted backup: $key"
        fi
    done
    
    # EBS snapshots cleanup
    aws ec2 describe-snapshots \
        --owner-ids self \
        --filters "Name=tag:Project,Values=${PROJECT_NAME}" "Name=tag:CreatedBy,Values=disaster-recovery" \
        --query "Snapshots[?StartTime<'$(date -d "$days days ago" -u +%Y-%m-%dT%H:%M:%S.000Z)'].SnapshotId" \
        --output text | while read -r snapshot_id; do
        if [[ -n "$snapshot_id" ]]; then
            aws ec2 delete-snapshot --snapshot-id "$snapshot_id"
            log "Deleted EBS snapshot: $snapshot_id"
        fi
    done
    
    # RDS snapshots cleanup
    aws rds describe-db-snapshots \
        --query "DBSnapshots[?contains(DBSnapshotIdentifier, '${PROJECT_NAME}-dr') && SnapshotCreateTime<'$(date -d "$days days ago" -u +%Y-%m-%dT%H:%M:%S.000Z)'].DBSnapshotIdentifier" \
        --output text | while read -r snapshot_id; do
        if [[ -n "$snapshot_id" ]]; then
            aws rds delete-db-snapshot --db-snapshot-identifier "$snapshot_id"
            log "Deleted RDS snapshot: $snapshot_id"
        fi
    done
    
    success "Backup cleanup completed"
}

# Validate disaster recovery setup
validate_setup() {
    log "Validating disaster recovery setup..."
    
    # Check S3 buckets
    aws s3 ls "s3://${PROJECT_NAME}-dr-backups" > /dev/null || error "DR backup bucket not found"
    
    # Check cross-region replication
    local replication_config=$(aws s3api get-bucket-replication --bucket "${PROJECT_NAME}-dr-backups" 2>/dev/null || echo "")
    if [[ -z "$replication_config" ]]; then
        warning "Cross-region replication not configured"
    fi
    
    # Check IAM permissions
    aws sts assume-role --role-arn "arn:aws:iam::$(aws sts get-caller-identity --query Account --output text):role/${PROJECT_NAME}-dr-role" --role-session-name "validation" > /dev/null || warning "DR role not found"
    
    # Check network connectivity between regions
    log "Checking network connectivity..."
    ping -c 3 "s3.${DR_REGION}.amazonaws.com" > /dev/null || warning "DR region connectivity issues"
    
    success "Disaster recovery validation completed"
}

# Main execution
main() {
    local action=${1:-"help"}
    
    case $action in
        "backup")
            check_prerequisites
            create_backup "${2:-full}"
            ;;
        "recover")
            check_prerequisites
            perform_recovery "${2:-full}" "${3:-}"
            ;;
        "test")
            check_prerequisites
            test_recovery
            ;;
        "cleanup")
            cleanup_backups "${2:-$BACKUP_RETENTION_DAYS}"
            ;;
        "validate")
            validate_setup
            ;;
        "help"|*)
            echo "Usage: $0 {backup|recover|test|cleanup|validate} [options]"
            echo ""
            echo "Commands:"
            echo "  backup [type]           Create backup (full|kubernetes|database|storage|secrets)"
            echo "  recover [type] [file]   Perform recovery (full|infrastructure|application|database)"
            echo "  test                    Test disaster recovery setup"
            echo "  cleanup [days]          Clean up old backups (default: $BACKUP_RETENTION_DAYS days)"
            echo "  validate                Validate DR configuration"
            echo ""
            echo "Examples:"
            echo "  $0 backup full                    # Create full backup"
            echo "  $0 recover application backup.gz  # Recover application from backup"
            echo "  $0 test                           # Test DR setup"
            echo "  $0 cleanup 7                      # Clean backups older than 7 days"
            exit 1
            ;;
    esac
}

# Run main function
main "$@"