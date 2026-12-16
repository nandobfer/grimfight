#!/bin/sh
# Runs pilots-check.mjs (preview, load, battle, Shadow Step, cost and reversal) and then
# portraits-check.mjs (avatars with the atlas and after the reversal) inside the Playwright image,
# against a Vite dev server of the checkout mounted at /work (this branch, with node_modules
# installed). Usage (from the host):
#
#   docker run --rm --ipc=host \
#     -v <checkout>:/work -v <dir with node_modules/playwright 1.65.1>:/pw -v <output dir>:/out \
#     mcr.microsoft.com/playwright:v1.65.1-noble sh /work/docs/evidence/gri-47/run-in-docker.sh
#
# GF_SCRIPTS=pilots or GF_SCRIPTS=portraits runs only one of them.
# GF_MEASURE_COST=1 adds the optional frame-cost sample to the reversal.
set -e
cd /work
node node_modules/vite/bin/vite.js --config vite/config.dev.mjs --port 7158 --strictPort --host 127.0.0.1 > /out/vite.log 2>&1 &
VITE=$!
trap 'kill "$VITE" 2>/dev/null || true; if [ -n "$SCRIPTS" ]; then rm -f "$SCRIPTS/pilots-check.mjs" "$SCRIPTS/portraits-check.mjs"; rmdir "$SCRIPTS"; fi' EXIT
SCRIPTS=$(mktemp -d /pw/gri47.XXXXXX)
for i in $(seq 1 90); do node -e "fetch('http://127.0.0.1:7158/').then(()=>process.exit(0)).catch(()=>process.exit(1))" && break; sleep 1; done
cp /work/docs/evidence/gri-47/pilots-check.mjs /work/docs/evidence/gri-47/portraits-check.mjs "$SCRIPTS"
cd "$SCRIPTS"
set +e
STATUS=0
if [ -z "$GF_SCRIPTS" ] || [ "$GF_SCRIPTS" = "pilots" ]; then
    GF_URL=http://127.0.0.1:7158/ GF_OUT=/out GF_ONLY=$GF_ONLY GF_STACK=$GF_STACK GF_MEASURE_COST=$GF_MEASURE_COST node pilots-check.mjs || STATUS=1
fi
if [ -z "$GF_SCRIPTS" ] || [ "$GF_SCRIPTS" = "portraits" ]; then
    GF_URL=http://127.0.0.1:7158/ GF_OUT=/out node portraits-check.mjs || STATUS=1
fi
exit $STATUS
