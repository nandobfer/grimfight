#!/bin/sh
# Runs game-check.mjs inside the Playwright image against a Vite dev server of the checkout
# mounted at /work. Usage (from the host):
#
#   docker run --rm --ipc=host \
#     -v <checkout>:/work -v <dir with node_modules/playwright>:/pw -v <output dir>:/out \
#     -v <checkout>/docs/evidence/gri-24:/gri24:ro \
#     -e GF_LABEL=after mcr.microsoft.com/playwright:v1.65.1-noble sh /gri24/run-in-docker.sh
#
# GF_SCRIPT=preview-check.mjs runs the normal-flow load check instead of game-check.mjs.
set -e
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7155 --strictPort --host 127.0.0.1 > /out/vite-${GF_LABEL:-after}.log 2>&1 &
VITE=$!
for i in $(seq 1 60); do node -e "fetch('http://127.0.0.1:7155/').then(()=>process.exit(0)).catch(()=>process.exit(1))" && break; sleep 1; done
SCRIPT=${GF_SCRIPT:-game-check.mjs}
cp /gri24/$SCRIPT /pw/gri24-$SCRIPT
cd /pw
set +e
GF_URL=http://127.0.0.1:7155/ GF_OUT=/out GF_MANIFEST=/work/src/game/fx/FireTextures.ts node gri24-$SCRIPT
STATUS=$?
kill $VITE || true
exit $STATUS
