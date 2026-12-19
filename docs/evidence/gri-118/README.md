# GRI-118 · Zairon e os efeitos de necromancia

À esquerda, `f8762c38`; à direita, o commit que adiciona este relatório (`git log -1 --diff-filter=A --format=%H -- docs/evidence/gri-118/README.md`). Recortes de 384 × 320 por lado, câmera em 1×, um quadro a cada três passos de 60 Hz.

| Comparação animada | Cena |
| --- | --- |
| [WebGL](webgl-controlled.webp) | Masmorra, luz dinâmica disponível e depois esgotada |
| [Canvas](canvas-controlled.webp) | Mesma sequência sem luz dinâmica |
| [Combate automático](canvas-auto.webp) | Trono Infernal, Canvas a 2×, IA e movimentação ativas |

**Onde olhar:** o corte começa sobre o inimigo à esquerda. Zairon invoca a partir de 0,50 s; o Skeleton Necromancer invoca à direita do centro aos 1,32 s. Aos 1,85 s há quatro invocados simultâneos. Observe a explosão de Megumin, os dois cortes na quebra do escudo de Unending Despair aos 2,17 s e a ascensão de Megumin aos 2,40 s. O selo permanece no ponto de criação. Na primeira captura WebGL a iluminação legada saturou os ossos dos invocados pequenos; a versão final usa luz violeta de intensidade reduzida com a mesma duração, raio e orçamento.

## Como reproduzir

Use dois checkouts, com `pnpm install --frozen-lockfile` em cada um. Sirva um de cada vez com `pnpm dev-nolog --host 127.0.0.1 --port 7618 --strictPort`. Em outro terminal Linux, execute os comandos a partir do checkout deste relatório, inclusive quando estiver servindo a base. O diretório de trabalho temporário armazena o Playwright e os PNGs brutos; as capturas sobrescrevem os JSONs correspondentes.

```bash
OUT="$PWD/docs/evidence/gri-118"
PW=$(mktemp -d)
echo '{"private":true,"dependencies":{"playwright":"1.65.1"}}' > "$PW/package.json"
pnpm --dir "$PW" install --ignore-workspace --config.enable-global-virtual-store=false --config.node-linker=hoisted
capture() {
  docker run --rm --network host -i -v "$PW:/pw" -w /pw -v "$OUT:/out" \
    mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$@" < "$OUT/combat.mjs"
}
# Servindo f8762c38
capture before canvas
capture before canvas auto
capture before webgl
# Troque o servidor para a revisão migrada, mantendo este terminal
capture after canvas
capture after canvas auto
capture after webgl
pnpm exec node "$OUT/compare.mjs" "$PW"
pnpm atlas:fx --only dark-slash --sheet "$OUT"
pnpm atlas:fx --only magic-circle --sheet "$OUT"
pnpm atlas:fx --check
```

O roteiro controla os passos do Phaser e as sementes. Nas sequências controladas congela a IA, fornece pontos candidatos à invocação e avança o relógio para a ascensão. Ambas as modalidades usam vida elevada para prolongar a luta. As medições refletem tempo de simulação; SwiftShader não mede o desempenho de uma GPU em produção.

## Resultados

`compare.mjs` compara os registros `before-*.json` e `after-*.json`: `hit` inclui alvo, atacante, tipo, entrada, dano e vida restante; `spawn` registra mestre, variante, posição, escala, profundidade e estado do RNG; `fx` registra chave, posição, escala, profundidade, dimensões aparentes e origem. `clips` vem do Phaser, `samples` registra os picos por preset e `remaining` conta os dois efeitos após reset.

- Nas duas execuções controladas, 32 eventos por renderizador, com seis invocações, sete selos e oito cortes. Normal a 1×: até cinco FX, três luzes em WebGL. Econômico a 2×: seis FX. Alto a 1× com limite de luz zero: dois FX. Nenhum FX remanescente. Na luta automática, 73 eventos, incluindo 13 FX.
- Caminhos preservados: `Necromancer.landAttack/castAbility`, `CreatureCombat.landAttack/takeDamage/onHit`, `Summon.summon`, `resolveSpawn`, `SkeletonNecromancer.castAbility` e `applyModifier` dos dois itens. Sem alterações de alvo, dano, sorteio ou posição nas entradas comparadas.
- Mutações isoladas pelo transform do Vitest: os testes rejeitaram duplicação de selo, segundo dano, sorteio de RNG, escala incorreta, corte sem acompanhamento, limpeza ausente no `idle` e preload duplicado. O exportador rejeitou o primeiro quadro vazio. Sem mutações, 257 testes passaram em 34 arquivos.

| Atlas | Folhas | Quadros únicos a 15 FPS | Duração | Página | PNG / JSON (bytes) | RGBA (bytes) |
| --- | --- | ---: | ---: | --- | ---: | ---: |
| `dark-slash` | [1×](dark-slash-1.png) · [4×](dark-slash-4.png) | 7 | 466,67 ms | 148 × 802 | 48.172 / 3.333 | 474.784 |
| `magic-circle` | [1×](magic-circle-1.png) · [4×](magic-circle-4.png) | 17 | 1.133,33 ms | 192 × 1782 | 320.363 / 7.117 | 1.368.576 |

Com a tocha, o inventário passou de 12.648.076 para 14.491.436 bytes RGBA (limite de 30 MiB). A geração completa manteve os demais PNGs e JSONs intactos. Os quadros 9–15 e 0–16 das folhas antigas correspondem aos clipes completos dos novos atlas.
