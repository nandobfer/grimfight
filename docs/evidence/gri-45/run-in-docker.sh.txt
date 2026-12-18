#!/bin/sh
# From the checkout root, with pnpm dev-nolog --host 127.0.0.1 --port 7145 --strictPort running.
set -eu
pw=${GF_PW:-/tmp/opencode/g45pw}
mkdir -p "$pw"
pnpm --dir "$pw" add playwright@1.65.1
docker run --rm --network host --ipc=host -v "$PWD:/work" -v "$pw:/pw:ro" -w /work \
    -e NODE_PATH=/pw/node_modules -e GF_ONLY="${GF_ONLY:-}" -e GF_URL="${GF_URL:-http://127.0.0.1:7145}" \
    mcr.microsoft.com/playwright:v1.65.1-noble node docs/evidence/gri-45/skeleton-cryomancer-check.mjs
