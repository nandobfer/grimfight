#!/bin/sh
# From the checkout root, with pnpm dev-nolog --host 127.0.0.1 --port 7144 --strictPort running.
set -eu
pw=${GF_PW:-/tmp/opencode/g44pw}
mkdir -p "$pw"
pnpm --dir "$pw" add playwright@1.65.1
modules=$(dirname "$(realpath "$pw/node_modules/playwright")")
docker run --rm --network host --ipc=host -v "$PWD:/work" -v "$(realpath "$modules/playwright"):/pw/node_modules/playwright:ro" -v "$(realpath "$modules/playwright-core"):/pw/node_modules/playwright-core:ro" -w /work \
    -e NODE_PATH=/pw/node_modules -e GF_ONLY="${GF_ONLY:-}" -e GF_URL="${GF_URL:-http://127.0.0.1:7144}" \
    mcr.microsoft.com/playwright:v1.65.1-noble node docs/evidence/gri-44/skeleton-pyromancer-check.mjs
