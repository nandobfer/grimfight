#!/bin/sh
# Mount the checkout at /work, Playwright 1.65.1 at /pw and a writable output directory at /out.
set -eu
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7156 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
vite=$!
trap 'kill "$vite" 2>/dev/null || true' EXIT
until node -e 'fetch("http://127.0.0.1:7156/").then(r => { if (!r.ok) process.exit(1) }).catch(() => process.exit(1))'; do
    kill -0 "$vite"
    sleep 1
done
cp /work/docs/evidence/gri-55/statikk-check.mjs /pw/gri55-statikk-check.mjs
GF_OUT=/out node /pw/gri55-statikk-check.mjs
