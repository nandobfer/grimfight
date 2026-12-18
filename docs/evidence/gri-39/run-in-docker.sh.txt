#!/bin/sh
set -eu
pw=${GF_PW:-/tmp/opencode/gri39pw}
mkdir -p "$pw"
test -d "$pw/node_modules/playwright" || pnpm --dir "$pw" add playwright@1.65.1
modules=$(dirname "$(readlink -f "$pw/node_modules/playwright")")
docker run --rm --network host --ipc=host \
    -v "$PWD:/work" -v "$modules/../..:/packages:ro" -w /work -e NODE_PATH="/packages/$(basename "$(dirname "$modules")")/node_modules" \
    -e GF_URL="${GF_URL:-http://127.0.0.1:7139}" mcr.microsoft.com/playwright:v1.65.1-noble \
    node docs/evidence/gri-39/armored-skeleton-check.mjs
