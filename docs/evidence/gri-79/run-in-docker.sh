#!/bin/sh
# Runs lucio-check.mjs (and then portraits-check.mjs) inside the Playwright image against a Vite dev
# server of the checkout mounted at /work (this branch, with node_modules installed). Usage (from the host):
#
#   docker run --rm --ipc=host \
#     -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <output dir>:/out \
#     mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-79/run-in-docker.sh
#
# GF_ONLY=preview|load|battle|cost runs sections of lucio-check.mjs (GF_ONLY=none: only the
# portraits); GF_SKIP_PORTRAITS=1 skips portraits-check.mjs.
set -e
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7179 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
VITE=$!
for i in $(seq 1 90); do node -e "fetch('http://127.0.0.1:7179/').then(()=>process.exit(0)).catch(()=>process.exit(1))" && break; sleep 1; done
cp /work/docs/evidence/gri-79/lucio-check.mjs /pw/gri79-lucio-check.mjs
cp /work/docs/evidence/gri-79/portraits-check.mjs /pw/gri79-portraits-check.mjs
cd /pw
set +e
STATUS=0
if [ "${GF_ONLY:-}" != "none" ]; then
    GF_URL=http://127.0.0.1:7179/ GF_OUT=/out GF_ONLY=$GF_ONLY GF_STACK=$GF_STACK GF_COST_SECONDS=${GF_COST_SECONDS:-20} node gri79-lucio-check.mjs
    STATUS=$?
fi
if [ -z "${GF_SKIP_PORTRAITS:-}" ]; then
    GF_URL=http://127.0.0.1:7179/ GF_OUT=/out node gri79-portraits-check.mjs || STATUS=1
fi
kill $VITE || true
exit $STATUS
