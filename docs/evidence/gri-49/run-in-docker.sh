#!/bin/sh
# See README.md for the mounts. The GRI-36 browser probe also runs the Laherce migration.
set -eu
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7156 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
vite=$!
probe=$(mktemp /pw/gri49-check-XXXXXX.mjs)
trap 'kill "$vite" 2>/dev/null || true; rm -f "$probe"' EXIT
for i in $(seq 1 90); do
    if node -e "fetch('http://127.0.0.1:7156/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then break; fi
    sleep 1
done
cp /work/docs/evidence/gri-36/pilots-check.mjs "$probe"
GF_CREATURE=laherce GF_URL=http://127.0.0.1:7156/ GF_OUT=/out node "$probe"
