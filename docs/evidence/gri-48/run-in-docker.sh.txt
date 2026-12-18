#!/bin/sh
# Mount the checkout at /work, Playwright 1.65.1 at /pw and the evidence output at /out.
set -eu
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --host 127.0.0.1 --port 7156 --strictPort > /out/vite.log 2>&1 &
vite=$!
trap 'kill "$vite" 2>/dev/null || true' EXIT
url=http://127.0.0.1:7156/
for attempt in $(seq 1 90); do
    if curl --fail --silent --output /dev/null "$url"; then break; fi
    kill -0 "$vite"
    sleep 1
done
cp /work/docs/evidence/gri-48/maximus-check.mjs /pw/gri48-maximus-check.mjs
cd /pw
GF_URL="$url" GF_OUT=/out node gri48-maximus-check.mjs
