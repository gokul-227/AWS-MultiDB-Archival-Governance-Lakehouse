#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

# Remove old build if exists
rm -rf python
mkdir -p python

echo "Building Lambda Layer for DB drivers (Linux x86_64)..."

# Install dependencies targeting manylinux2014_x86_64 to ensure Lambda compatibility
pip3 install \
    --platform manylinux2014_x86_64 \
    --target=python/ \
    --implementation cp \
    --python-version 3.11 \
    --only-binary=:all: --upgrade \
    -r requirements.txt

echo "Layer build complete."
