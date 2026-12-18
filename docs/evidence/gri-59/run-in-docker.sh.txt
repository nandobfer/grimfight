#!/bin/sh
# Runs banguela-check.mjs and portraits-check.mjs inside the Playwright image against a Vite dev
# server of the checkout mounted at /work (this branch, with node_modules installed). Usage (from the host):
#
#   docker run --rm --ipc=host \
#     -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <output dir>:/out \
#     mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-59/run-in-docker.sh
#
# GF_ONLY=preview,load,battle,cost runs a subset of banguela-check.mjs; GF_SKIP_PORTRAITS=1 skips the portraits;
# GF_COST_SECONDS sets the length of each cost sample (default 20 s, as in the evidence run).
set -e
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7156 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
VITE=$!
for i in $(seq 1 90); do node -e "fetch('http://127.0.0.1:7156/').then(()=>process.exit(0)).catch(()=>process.exit(1))" && break; sleep 1; done
cp /work/docs/evidence/gri-59/banguela-check.mjs /pw/gri59-banguela-check.mjs
cp /work/docs/evidence/gri-59/portraits-check.mjs /pw/gri59-portraits-check.mjs
cd /pw
set +e
GF_URL=http://127.0.0.1:7156/ GF_OUT=/out GF_ONLY=$GF_ONLY GF_STACK=$GF_STACK GF_COST_SECONDS=${GF_COST_SECONDS:-20} node gri59-banguela-check.mjs
STATUS=$?
if [ -z "$GF_SKIP_PORTRAITS" ]; then
    GF_URL=http://127.0.0.1:7156/ GF_OUT=/out node gri59-portraits-check.mjs
    PORTRAITS=$?
    [ $STATUS -eq 0 ] && STATUS=$PORTRAITS
fi
kill $VITE || true
exit $STATUS
