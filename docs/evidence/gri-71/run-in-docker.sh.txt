#!/bin/sh
# Runs ragnaros-check.mjs inside the Playwright image against a Vite dev server of the checkout
# mounted at /work (this branch, with node_modules installed). Usage (from the host):
#
#   docker run --rm --ipc=host \
#     -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <output dir>:/out \
#     mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-71/run-in-docker.sh
set -eu
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7156 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
vite=$!
trap 'kill "$vite" 2>/dev/null || true' EXIT
until node -e 'fetch("http://127.0.0.1:7156/").then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))'; do
    kill -0 "$vite"
    sleep 1
done
cp /work/docs/evidence/gri-71/ragnaros-check.mjs /pw/gri71-ragnaros-check.mjs
GF_OUT=/out node /pw/gri71-ragnaros-check.mjs
