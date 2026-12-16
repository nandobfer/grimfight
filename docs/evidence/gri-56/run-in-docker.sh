#!/bin/sh
# Usage: docker run --rm --ipc=host -v "$PWD:/work" -v <playwright-install>:/pw -v <output>:/out \
#   mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-56/run-in-docker.sh
set -eu
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7156 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
VITE=$!
trap 'kill "$VITE" 2>/dev/null || true' EXIT
for i in $(seq 1 90); do
    node -e "fetch('http://127.0.0.1:7156/').then(res=>process.exit(res.ok ? 0 : 1)).catch(()=>process.exit(1))" && break
    sleep 1
done
cp /work/docs/evidence/gri-56/helyna-check.mjs /pw/gri56-helyna-check.mjs
GF_URL=http://127.0.0.1:7156/ GF_OUT=/out GF_ONLY=${GF_ONLY:-} GF_COMBAT_TIMEOUT=${GF_COMBAT_TIMEOUT:-180000} node /pw/gri56-helyna-check.mjs
