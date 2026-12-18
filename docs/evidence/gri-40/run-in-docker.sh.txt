#!/bin/sh
# Run from the worktree with pnpm dev-nolog --host 127.0.0.1 --port 7140 --strictPort
set -eu
pw=${GF_PW:-/tmp/opencode/g40pw}
mkdir -p "$pw"
test -d "$pw/node_modules/playwright" || pnpm --dir "$pw" add playwright@1.65.1
store=$(dirname "$(dirname "$(dirname "$(realpath "$pw/node_modules/playwright")")")")
docker run --rm --network host --ipc=host -v "$PWD:/work" -v "$store:/pw:ro" -w /work \
    -e NODE_PATH=/pw/playwright@1.65.1/node_modules -e GF_BATTLE_ONLY -e GF_URL="${GF_URL:-http://127.0.0.1:7140}" \
    mcr.microsoft.com/playwright:v1.65.1-noble node docs/evidence/gri-40/skeleton-archer-check.mjs
