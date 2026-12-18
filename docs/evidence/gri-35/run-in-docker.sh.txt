#!/bin/sh
# Runs battle-check.mjs inside the Playwright image against a Vite dev server of the checkout
# mounted at /work. Usage (from the host):
#
#   docker run --rm --ipc=host \
#     -v <checkout>:/work -v <dir with node_modules/playwright>:/pw -v <output dir>:/out \
#     -v <this branch>/docs/evidence/gri-35:/gri35:ro \
#     -e GF_LABEL=after mcr.microsoft.com/playwright:v1.65.1-noble sh /gri35/run-in-docker.sh
#
# For the "before" run mount a main checkout at /work and pass GF_LABEL=before GF_PREVIEW=0.
set -e
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7155 --strictPort --host 127.0.0.1 > /out/vite-${GF_LABEL:-after}.log 2>&1 &
VITE=$!
for i in $(seq 1 60); do node -e "fetch('http://127.0.0.1:7155/').then(()=>process.exit(0)).catch(()=>process.exit(1))" && break; sleep 1; done
cp /gri35/battle-check.mjs /pw/gri35-battle-check.mjs
cd /pw
set +e
GF_URL=http://127.0.0.1:7155/ GF_OUT=/out node gri35-battle-check.mjs
STATUS=$?
kill $VITE || true
exit $STATUS
