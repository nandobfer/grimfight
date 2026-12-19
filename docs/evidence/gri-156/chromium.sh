#!/bin/sh
# Executar da raiz com playwright-core instalado fora do projeto.
set -eu
: "${PW_DIR:?informe a pasta que contém node_modules/playwright-core}"
exec pnpm exec docker run --rm --network host --shm-size=1g -u "${CONTAINER_USER:-0:0}" \
  -e HOME=/tmp -e REVIEW -v "$PW_DIR:/pw:ro" -e NODE_PATH=/pw/node_modules \
  -v "$PWD:/game:ro" -v "$PWD/docs/evidence/gri-156:/game/docs/evidence/gri-156" -w /game \
  -e PREVIEW_URL="${PREVIEW_URL:-http://127.0.0.1:7656}" \
  -e ARENA_SHOTS=/game/docs/evidence/gri-156 -e ARENA_THEME=celestial-temple \
  mcr.microsoft.com/playwright:v1.65.1-noble node "$@"
