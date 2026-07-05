#!/usr/bin/env bash
set -euo pipefail

# ── Build the HYDRA cloud image and push it to a local Docker registry ──
#
# Usage:
#   ./scripts/build-cloud.sh                 # build + push :latest
#   ./scripts/build-cloud.sh v3.1.0          # build + push :v3.1.0 and :latest
#   REGISTRY=homeserver:5000 ./scripts/build-cloud.sh
#   PLATFORM=linux/arm64 ./scripts/build-cloud.sh   # cross-build for a Pi/ARM host
#
# Env overrides:
#   REGISTRY  registry host:port           (default: localhost:5000)
#   IMAGE     image name                   (default: hydra-cloud)
#   PLATFORM  target platform for buildx   (default: host native)
#   PUSH      set to "false" to skip push  (default: true)

REGISTRY="${REGISTRY:-registry.local.home}"
IMAGE="${IMAGE:-hydra-cloud}"
TAG="${1:-latest}"
PUSH="${PUSH:-true}"
# Homeserver running Portainer is x86_64; default to amd64 so images run there.
PLATFORM="${PLATFORM:-linux/amd64}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
CLOUD_DIR="$SCRIPT_DIR/../apps/cloud"

CYAN='\033[0;36m'; GREEN='\033[0;32m'; DIM='\033[2m'; NC='\033[0m'

REF="$REGISTRY/$IMAGE"

echo -e "${CYAN}==> Building $REF:$TAG${NC}"
echo -e "${DIM}    context:  $CLOUD_DIR${NC}"
echo -e "${DIM}    platform: ${PLATFORM:-host native}${NC}"
echo -e "${DIM}    push:     $PUSH${NC}"

BUILD_ARGS=(-t "$REF:$TAG" -t "$REF:latest")
[ -n "${PLATFORM:-}" ] && BUILD_ARGS+=(--platform "$PLATFORM")

if [ "$PUSH" = "true" ]; then
  # buildx can build + push in one shot (required for cross-platform pushes)
  docker buildx build "${BUILD_ARGS[@]}" --push "$CLOUD_DIR"
else
  docker buildx build "${BUILD_ARGS[@]}" --load "$CLOUD_DIR"
fi

echo -e "\n${GREEN}==> Done.${NC}"
if [ "$PUSH" = "true" ]; then
  echo -e "${DIM}    Pushed $REF:$TAG (and :latest) to $REGISTRY${NC}"
  echo -e "${DIM}    Run on your homeserver:${NC}"
  echo -e "${DIM}      docker run -d --name hydra-cloud -p 4000:4000 \\
        -e DB_URL=postgres://user:pass@host:5432/hydra \\
        -e DB_SSL=false -e JWT_SECRET=change-me \\
        $REF:$TAG${NC}"
else
  echo -e "${DIM}    Loaded $REF:$TAG into local docker images${NC}"
fi
