#!/bin/sh
set -eu
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7156 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
vite=$!
trap 'kill "$vite" 2>/dev/null || true' EXIT
for attempt in $(seq 1 90); do
    if node -e "fetch('http://127.0.0.1:7156/').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"; then break; fi
    if ! kill -0 "$vite" 2>/dev/null; then cat /out/vite.log >&2; exit 1; fi
    sleep 1
done
GF_URL=http://127.0.0.1:7156/ GF_OUT=/out node /work/docs/evidence/gri-46/demonic-check.mjs
