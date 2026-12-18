#!/bin/sh
# From the checkout root, with pnpm dev-nolog --host 127.0.0.1 --port 7142 --strictPort running.
set -eu
pw=${GF_PW:-/tmp/opencode/g42-browser}
mkdir -p "$pw"
pnpm --dir "$pw" --ignore-workspace add playwright@1.65.1
docker run --rm --network host --ipc=host -v "$PWD:/work" -v "$pw:/pw:ro" -w /work \
    -e NODE_PATH=/pw/node_modules -e GF_ONLY="${GF_ONLY:-}" -e GF_URL="${GF_URL:-http://127.0.0.1:7142}" \
    mcr.microsoft.com/playwright:v1.65.1-noble node docs/evidence/gri-42/skeleton-necromancer-check.mjs
