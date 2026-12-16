#!/bin/sh
# Runs inside mcr.microsoft.com/playwright:v1.65.1-noble with the repo at /work and a folder at /pw
# holding this script, evidence.mjs and a node_modules with playwright 1.65.1.
# Example (from the repo root):
#   docker run --rm --ipc=host -v "$PWD":/work -v /tmp/opencode/pw:/pw \
#     -e GF_LABEL=after-canvas -e GF_NO_WEBGL=1 mcr.microsoft.com/playwright:v1.65.1-noble sh /pw/run-in-docker.sh
# Base build ("before"): mount a worktree of the base commit as /work and pass GF_PRESETS= (empty).
# Results are written to /pw/gri25/<GF_LABEL>.json (GF_OUT).
set -e
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7155 --strictPort --host 127.0.0.1 > /pw/vite-gri25.log 2>&1 &
VITE=$!
for i in $(seq 1 90); do node -e "fetch('http://127.0.0.1:7155/').then(()=>process.exit(0)).catch(()=>process.exit(1))" && break; sleep 1; done
cd /pw
set +e
GF_URL=http://127.0.0.1:7155/ node ${GF_SCRIPT:-gri25.mjs}
STATUS=$?
kill $VITE || true
exit $STATUS
