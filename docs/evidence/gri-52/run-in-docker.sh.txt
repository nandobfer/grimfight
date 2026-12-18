#!/bin/sh
# docker run --rm --ipc=host -v "$PWD:/work" -v "$PW_DIR:/pw" -v "$OUT:/out" \
#   mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-52/run-in-docker.sh
set -eu
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7156 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
vite=$!
trap 'kill "$vite" 2>/dev/null || true' EXIT
for attempt in $(seq 1 90); do
    kill -0 "$vite"
    if node -e 'fetch("http://127.0.0.1:7156/").then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))'; then
        break
    fi
    sleep 1
done
cp docs/evidence/gri-52/check.mjs /pw/gri52-check.mjs
GF_OUT=/out node /pw/gri52-check.mjs
