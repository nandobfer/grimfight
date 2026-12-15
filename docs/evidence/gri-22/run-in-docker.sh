#!/bin/sh
set -e
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7155 --strictPort --host 127.0.0.1 > /pw/vite.log 2>&1 &
VITE=$!
for i in $(seq 1 60); do node -e "fetch('http://127.0.0.1:7155/').then(()=>process.exit(0)).catch(()=>process.exit(1))" && break; sleep 1; done
cd /pw
GF_URL=http://127.0.0.1:7155/ node ${GF_SCRIPT:-evidence.mjs}
STATUS=$?
kill $VITE || true
exit $STATUS
