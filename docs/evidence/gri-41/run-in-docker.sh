#!/bin/sh
# Start pnpm dev-nolog --port 7141 --strictPort on the host first.
set -eu
docker run --rm --ipc=host --network host \
    -v "$PWD:/work:ro" -v "$PWD/docs/evidence/gri-41:/work/docs/evidence/gri-41" -v "${PW_DIR:-/tmp/opencode/gri41pw}:/pw:ro" \
    -w /work -e NODE_PATH=/pw/node_modules -e HOME=/tmp -e GF_URL -e GF_ONLY \
    mcr.microsoft.com/playwright:v1.65.1-noble node docs/evidence/gri-41/skeleton-assassin-check.mjs
