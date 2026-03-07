#!/bin/bash
set -euo pipefail

# ArchiveLake - Full Stack Deployment Script
# Usage: ./deploy.sh user_email@example.com

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# Colors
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

# Banner
echo -e "${CYAN}"
echo "  █████╗ ██████╗  ██████╗██╗  ██╗██╗██╗   ██╗███████╗██╗      █████╗ ██╗  ██╗███████╗"
echo " ██╔══██╗██╔══██╗██╔════╝██║  ██║██║██║   ██║██╔════╝██║     ██╔══██╗██║ ██╔╝██╔════╝"
echo " ███████║██████╔╝██║     ███████║██║██║   ██║█████╗  ██║     ███████║█████╔╝ █████╗  "
echo " ██╔══██║██╔══██╗██║     ██╔══██║██║╚██╗ ██╔╝██╔══╝  ██║     ██╔══██║██╔═██╗ ██╔══╝  "
echo " ██║  ██║██║  ██║╚██████╗██║  ██║██║ ╚████╔╝ ███████╗███████╗██║  ██║██║  ██╗███████╗"
echo " ╚═╝  ╚═╝╚═╝  ╚═╝ ╚═════╝╚═╝  ╚═╝╚═╝  ╚═══╝ ╚══════╝╚══════╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝"
echo -e "${NC}"
echo -e "${CYAN}Serverless Multi-Database Archival Platform${NC}"
echo ""

# Validate arguments
if [ $# -lt 1 ]; then
    error "Usage: ./deploy.sh <admin_email>"
fi

ADMIN_EMAIL="$1"
log "Admin email: ${ADMIN_EMAIL}"

# Check prerequisites
log "Checking prerequisites..."

command -v terraform >/dev/null 2>&1 || error "terraform is not installed"
success "Terraform found: $(terraform version -json 2>/dev/null | python3 -c 'import json,sys;print(json.load(sys.stdin)["terraform_version"])' 2>/dev/null || terraform version | head -1)"

command -v aws >/dev/null 2>&1 || error "aws CLI is not installed"
success "AWS CLI found"

command -v node >/dev/null 2>&1 || error "node is not installed"
success "Node.js found: $(node --version)"

command -v npm >/dev/null 2>&1 || error "npm is not installed"
success "npm found: $(npm --version)"

# Verify AWS credentials
aws sts get-caller-identity >/dev/null 2>&1 || error "AWS credentials not configured. Run 'aws configure'"
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
AWS_REGION=$(aws configure get region 2>/dev/null || echo "us-east-1")
success "AWS Account: ${AWS_ACCOUNT_ID} | Region: ${AWS_REGION}"

echo ""
log "Starting deployment..."
echo ""

# ---- Step 1: Terraform Init & Apply ----
log "Step 1/5: Provisioning AWS infrastructure with Terraform..."
cd "${PROJECT_ROOT}/terraform"

# Create packages directory for Lambda zips
mkdir -p packages

terraform init -input=false

terraform apply -auto-approve \
    -var="admin_email=${ADMIN_EMAIL}" \
    -var="aws_region=${AWS_REGION}"

# Get Terraform outputs
API_URL=$(terraform output -raw api_gateway_url 2>/dev/null)
COGNITO_USER_POOL_ID=$(terraform output -raw cognito_user_pool_id 2>/dev/null)
COGNITO_CLIENT_ID=$(terraform output -raw cognito_client_id 2>/dev/null)
FRONTEND_BUCKET=$(terraform output -raw frontend_bucket 2>/dev/null)
FRONTEND_URL=$(terraform output -raw frontend_url 2>/dev/null)
DATA_LAKE_BUCKET=$(terraform output -raw data_lake_bucket 2>/dev/null)

success "Infrastructure provisioned!"
echo ""

# ---- Step 2: Build Frontend ----
log "Step 2/5: Building frontend application..."
cd "${PROJECT_ROOT}/frontend"

# Create .env file with Terraform outputs
cat > .env <<EOF
VITE_API_URL=${API_URL}
VITE_COGNITO_USER_POOL_ID=${COGNITO_USER_POOL_ID}
VITE_COGNITO_CLIENT_ID=${COGNITO_CLIENT_ID}
VITE_AWS_REGION=${AWS_REGION}
EOF

npm install --legacy-peer-deps
npm run build

success "Frontend built!"
echo ""

# ---- Step 3: Deploy Frontend to S3 ----
log "Step 3/5: Deploying frontend to S3..."
aws s3 sync dist/ "s3://${FRONTEND_BUCKET}/" --delete \
    --cache-control "public,max-age=31536000,immutable" \
    --exclude "index.html" \
    --exclude "*.json"

aws s3 cp dist/index.html "s3://${FRONTEND_BUCKET}/index.html" \
    --cache-control "no-cache,no-store,must-revalidate" \
    --content-type "text/html"

# Copy any JSON files
if ls dist/*.json 1>/dev/null 2>&1; then
    for f in dist/*.json; do
        aws s3 cp "$f" "s3://${FRONTEND_BUCKET}/$(basename "$f")" \
            --cache-control "no-cache" \
            --content-type "application/json"
    done
fi

success "Frontend deployed to S3!"
echo ""

# ---- Step 4: Create Cognito Admin User ----
log "Step 4/5: Creating admin user in Cognito..."

# Create user (suppress error if already exists)
aws cognito-idp admin-create-user \
    --user-pool-id "${COGNITO_USER_POOL_ID}" \
    --username "${ADMIN_EMAIL}" \
    --user-attributes Name=email,Value="${ADMIN_EMAIL}" Name=email_verified,Value=true \
    --desired-delivery-mediums EMAIL \
    --region "${AWS_REGION}" 2>/dev/null && \
    success "Admin user created! Temporary password sent to ${ADMIN_EMAIL}" || \
    warn "Admin user may already exist"

echo ""

# ---- Step 5: Send Welcome Email ----
log "Step 5/5: Deployment complete!"
echo ""

echo -e "${GREEN}╔══════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                    DEPLOYMENT SUCCESSFUL! 🎉                    ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║${NC}                                                                ${GREEN}║${NC}"
echo -e "${GREEN}║${NC}  Frontend URL:  ${CYAN}${FRONTEND_URL}${NC}"
echo -e "${GREEN}║${NC}  API URL:       ${CYAN}${API_URL}${NC}"
echo -e "${GREEN}║${NC}  Admin Email:   ${CYAN}${ADMIN_EMAIL}${NC}"
echo -e "${GREEN}║${NC}  Region:        ${CYAN}${AWS_REGION}${NC}"
echo -e "${GREEN}║${NC}                                                                ${GREEN}║${NC}"
echo -e "${GREEN}║${NC}  Check your email for the temporary password.                  ${GREEN}║${NC}"
echo -e "${GREEN}║${NC}  Login at the Frontend URL to get started.                     ${GREEN}║${NC}"
echo -e "${GREEN}║${NC}                                                                ${GREEN}║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════════════════╝${NC}"
