#!/bin/bash
set -euo pipefail

# ArchiveLake - Destroy All Infrastructure
# Usage: ./destroy.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

log() { echo -e "${BLUE}[ArchiveLake]${NC} $1"; }
success() { echo -e "${GREEN}[✓]${NC} $1"; }
warn() { echo -e "${YELLOW}[!]${NC} $1"; }
error() { echo -e "${RED}[✗]${NC} $1"; exit 1; }

echo -e "${RED}"
echo " ██████╗ ███████╗███████╗████████╗██████╗  ██████╗ ██╗   ██╗"
echo " ██╔══██╗██╔════╝██╔════╝╚══██╔══╝██╔══██╗██╔═══██╗╚██╗ ██╔╝"
echo " ██║  ██║█████╗  ███████╗   ██║   ██████╔╝██║   ██║ ╚████╔╝ "
echo " ██║  ██║██╔══╝  ╚════██║   ██║   ██╔══██╗██║   ██║  ╚██╔╝  "
echo " ██████╔╝███████╗███████║   ██║   ██║  ██║╚██████╔╝   ██║   "
echo " ╚═════╝ ╚══════╝╚══════╝   ╚═╝   ╚═╝  ╚═╝ ╚═════╝    ╚═╝   "
echo -e "${NC}"

echo ""
warn "This will DESTROY all ArchiveLake infrastructure and data!"
echo ""
read -p "Are you sure you want to continue? (yes/no): " CONFIRM

if [ "$CONFIRM" != "yes" ]; then
    log "Aborted."
    exit 0
fi

cd "${PROJECT_ROOT}/terraform"

# Get bucket names before destroying
log "Fetching bucket names..."
BUCKETS=""
for output in frontend_bucket data_lake_bucket; do
    bucket=$(terraform output -raw $output 2>/dev/null || echo "")
    if [ -n "$bucket" ]; then
        BUCKETS="$BUCKETS $bucket"
    fi
done

# Also get glue scripts and athena results buckets
for suffix in glue-scripts reports athena-results; do
    bucket_name=$(terraform output -json 2>/dev/null | python3 -c "import json,sys; print(json.load(sys.stdin).get('${suffix}_bucket',{}).get('value',''))" 2>/dev/null || echo "")
    if [ -n "$bucket_name" ]; then
        BUCKETS="$BUCKETS $bucket_name"
    fi
done

# Empty S3 buckets
for bucket in $BUCKETS; do
    if [ -n "$bucket" ]; then
        log "Emptying S3 bucket: ${bucket}..."
        aws s3 rm "s3://${bucket}" --recursive 2>/dev/null || true
        success "Emptied ${bucket}"
    fi
done

# Also try to empty all project buckets by pattern
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text 2>/dev/null || echo "")
if [ -n "$AWS_ACCOUNT_ID" ]; then
    for suffix in data-lake frontend glue-scripts reports athena-results; do
        bucket="archivelake-dev-${suffix}-${AWS_ACCOUNT_ID}"
        aws s3 rm "s3://${bucket}" --recursive 2>/dev/null || true
    done
fi

echo ""
log "Destroying Terraform infrastructure..."
terraform destroy -auto-approve

echo ""
success "All ArchiveLake infrastructure has been destroyed!"
echo ""
