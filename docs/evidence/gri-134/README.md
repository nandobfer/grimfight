# GRI-134 · Poison Gas do Saulo

## Versão 2 — névoa sem demarcação

À esquerda, `90253174`; à direita, a nova fumaça. Os círculos rosa aparecem exclusivamente nos diagnósticos. A área de perigo é indicada pela densidade do vapor, com periferia difusa. As cinco camadas se deformam durante a exportação, sem filtros no jogo. Cada emissão mantém um único sprite, inclusive ao trocar o preset.

| Cena | Em movimento | Diagnóstico | Medições |
| --- | --- | --- | --- |
| Masmorra, Canvas | [comparação](v2/canvas.webp) | [raios](v2/radius-canvas.png) | [dados](v2/canvas.json) |
| Catedral Congelada, WebGL | [comparação](v2/webgl.webp) | [raios](v2/radius-webgl.png) | [dados](v2/webgl.json) |

[Rastro](v2/after-canvas-6.png) · [Cruzamento](v2/after-canvas-25.png) · [Dissipação após a morte](v2/after-canvas-71.png) · Nuvem isolada nos 20 quadros: [1×](v2/saulo-poison-gas-1.png) e [4×](v2/saulo-poison-gas-4.png).

Todos os contratos de combate descritos abaixo foram preservados, incluindo `applyGasPulse`. A comparação usa a mesma cena e os mesmos controles nas duas revisões. `reset.mjs` confirmou quatro ciclos de 14 nuvens, pausa sem avanço, zero resíduos e zero ouvintes adicionais. O diagnóstico de raio permite observar a transição de transparência perto do limite lógico, que continua inclusivo.

Página 314 × 382, 202.095 bytes PNG e 8.172 bytes JSON. RGBA do gás: 567.944 → 479.792 bytes. Total: 37.349.700 → 37.261.548 bytes (35,54 MiB), ainda acima da referência de 30 MiB. Um pedido de cada arquivo. Sem novas pré-cargas ou remoções nesta revisão. Os demais atlas permaneceram idênticos.

Para reproduzir, siga a seção Reprodução abaixo com `90253174` em 19135, a versão 2 em 19134, diretório temporário `/tmp/opencode/gri134-v2` e os scripts atuais. A comparação grava em `v2/`. Para reproduzir os dados históricos de 18135/18134, use os scripts de `90253174`.

Nas duas cenas houve igualdade nos 480 passos, 143 emissões e 407 eventos de dano (201 de gás, 1.105,5 de dano). Com pico de 41 nuvens, `perRoundFx` caiu de 46 para 43 objetos. Passo médio em Canvas: 3,48 → 11,27 ms; em WebGL SwiftShader: 16,27 → 10,05 ms. As execuções tiveram concorrência variável no servidor, incluindo testes e exportações. Os tempos incluem agendamento e excluem leitura para captura; não isolam o efeito nem medem GPU física. Os JSON acima incluem p95 e p99.

Passaram os 88 arquivos da suíte indicada abaixo e `pnpm atlas:fx --check`. Em cópia isolada, as nove mutações foram detectadas: recriar Graphics, adicionar sprite auxiliar, sobrescrever escala com largura recortada, duplicar aplicação, pulsar na expiração, terminar no último quadro, limpar ao morrer, usar RNG global e omitir a remoção do grupo.

## Histórico — migração inicial

Legado à esquerda (`18327402`), rig à direita. Recorte de 560 × 300 de cada tabuleiro sem redimensionar. A linha rosa dos diagnósticos é o raio do combate projetado pela câmera e só existe no roteiro.

| Cena | Em movimento | Diagnóstico | Medições |
| --- | --- | --- | --- |
| Masmorra, Canvas | [comparação](canvas.webp) | [raios](radius-canvas.png) | [dados](canvas.json) |
| Catedral Congelada, WebGL | [comparação](webgl.webp) | [raios](radius-webgl.png) | [dados](webgl.json) |

Folhas do exportador: [1×](saulo-poison-gas-1.png) · [4×](saulo-poison-gas-4.png).

## Reprodução

1. Sirva a revisão acima em `127.0.0.1:18135` e a alteração em `127.0.0.1:18134` com `pnpm dev-nolog --host 127.0.0.1 --port PORTA --strictPort` em cópias separadas. Use diretório temporário com Playwright 1.65.1 (`pnpm --dir /tmp/opencode/gri134 add playwright@1.65.1`).
2. Execute da raiz para cada combinação `before`/`after` × `canvas`/`webgl`, mudando os dois últimos argumentos:

```sh
docker run --rm --network host -v /tmp/opencode/gri134:/out -v "$PWD/docs/evidence/gri-134/combat.mjs:/out/combat.mjs:ro" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node combat.mjs after canvas
```

3. `pnpm exec node docs/evidence/gri-134/compare.mjs` exige igualdade exata das emissões, trajetória do primeiro Saulo (posição, velocidade, vida e contagem total de nuvens) e eventos de dano (passo, vítima, origem, habilidade, entrada e resultado). Monta as animações a cada seis passos, separando a captura de diagnóstico. Para repetir só uma cena, acrescente o diretório temporário e `canvas` ou `webgl`.

O roteiro desliga a fusão para manter três Saulos em (240,420), (245,345) e (495,450). Lizwan e dois esqueletos ficam imóveis. Vida ampliada, sem críticos, multiplicador de dano fixo e direção inicial de fuga à direita. A IA de Saulo segue ativa. A simulação usa `game.step` a 60 Hz, com o relógio real da cena. Inicia com perseguição e cruzamentos. No passo 85 cai o primeiro esqueleto e começa a patrulha; em 120 o jogo muda de 1× para 2× e de Econômico (Canvas) ou Normal (WebGL) para Alto; em 200 o primeiro Saulo conjura Toxic Overdrive e vira alvo, em 290 volta o Econômico. Em 370 morrem os emissores, com dissipação individual até o fim. O roteiro verifica as posições e os quadros dos sprites ativos e exige zero sprites de gás após descarte.

## Contratos e custo

`update`, `tryEmitGasCloud`, `withTargetUpdate`, `castAbility`, `applyOverdriveHot`, `applySpeedBoost`, `planSauloGasPulses`, `applyGasDamage`, `isEnemyInsideGas`, `calculateSauloPoisonGasTickDamage`, `Dot.start/advance/tick`, `CreatureCombat.takeDamage` e `Game.onHitFx` preservam os contratos de emissão, movimento, pulsos e recebimento. Em `applyGasPulse`, a validade pertence à nuvem e à rodada. O controlador só lê posições e idades. O import de `PeriodicTicks.ts` ganhou a extensão para o exportador Node conseguir ler a mesma configuração do jogo.

`metrics` contém três linhas em ms (passo completo, até `prerender`, de `prerender` ao retorno), cada uma com média, p95 e p99. Amostras dos passos 16–369; incluem agendamento pelo sistema, sem medição de GPU. `resources` usa `collectGameCounts` a cada 30 passos: passo, nuvens, sprites de gás, ouvintes de update, timers, tweens, luzes e corpos da cena. `peakObjects` inclui outros FX da rodada. Execução em host compartilhado com carga concorrente; estes tempos não estabelecem FPS de produção.

`saulo-poison-gas` é a única adição ao catálogo, em `poisonVisuals.gas`. Um pedido por PNG e JSON. Página 86 × 1651, 230.394 bytes PNG, 8.139 bytes JSON, 567.944 bytes RGBA. Inventário de atlas: 36.781.756 → 37.349.700 bytes (35,62 MiB), acima da referência de 30 MiB. O gás legado era `Graphics`.

Busca por chaves, caminhos, classes e instanciações em `src`, testes, scripts e inventário encontrou quatro folhas carregadas apenas para classes sem chamadas em produção. Retiradas da pré-carga (1 → 0 cada), sem excluir arquivos porque os módulos legados ainda referenciam as chaves:

| Chave | Arquivo | Classe inativa | Bytes RGBA |
| --- | --- | --- | ---: |
| thunder | thunder.png | ThornsFx | 2.949.120 |
| wind | windFx.png | SoothingMist | 3.686.400 |
| wind2 | windFx2.png | WindProjectileFx | 2.211.840 |
| purple_channeling | purple_channeling.png | LifeDrain | 1.474.560 |

Essas folhas ficam fora do inventário de atlas. Saldo da pré-carga alterada: **−9.753.976 bytes RGBA**. Mantidos sangue, partículas de morte, Deathbolt e Explosive Pumpkin por uso em criaturas, traits e projéteis. As quatro classes inativas precisarão de textura se forem reativadas.

## Revisão 1 — custo isolado do contorno e troca de preset

As capturas e os tempos de quadro completo desta página comparam o legado com `fa7b9052`, antes da correção. Para isolar o custo apontado em F1, [outline.mjs](outline.mjs) reproduz os três rastros do passo 302 da captura WebGL (41 centros arredondados a 0,01 px). Em cada preset, as duas versões recebem exatamente as mesmas posições e densidade. Os comandos são gravados uma vez e interpretados pelo `GraphicsWebGLRenderer` do Phaser 3.90. A medição termina na entrada de `batchStrokePath`, onde contamos os segmentos; exclui o restante do pipeline, a GPU e a simulação. Node 25.9, 200 quadros de aquecimento, mediana de 20 lotes alternados de 200 quadros, tempo por quadro dos três contornos juntos.

| Preset | Caminhos antes e depois | Segmentos antes → depois | CPU antes → depois |
| --- | ---: | ---: | ---: |
| Econômico | 132 | 13.200 → 286 | 0,513 → 0,014 ms |
| Alto | 166 | 16.600 → 293 | 0,478 → 0,019 ms |

`moveTo` e `lineTo` registram os vértices com desvio radial máximo de 0,25 px lógicos. O teste de geometria verifica as extremidades e os pontos médios. Para F2, a primeira sincronização após trocar a densidade reaproveita a união dos círculos. O teste de ciclo de vida alterna Alto → Econômico → Alto sem mover, emitir ou expirar nuvens e compara os vértices da borda, a quantidade de traços e a ausência de redesenhos subsequentes.

```sh
mkdir -p /tmp/opencode/gri134/review-base
git archive fa7b9052 src/game/fx/SauloPoisonGasGeometry.ts src/game/creature/classes/SauloPoisonGas.ts src/game/tools/PeriodicTicks.ts | tar -x -C /tmp/opencode/gri134/review-base
mkdir -p /tmp/opencode/gri134/review-fixed
git archive 90253174 src | tar -x -C /tmp/opencode/gri134/review-fixed
pnpm exec node docs/evidence/gri-134/outline.mjs /tmp/opencode/gri134/review-base /tmp/opencode/gri134/review-fixed
```

## Verificações

- WebGL (SwiftShader): as mesmas 143 emissões e 407 eventos também coincidiram nos 480 passos. Pico de 41 nuvens e três contornos. O passo médio **aumentou de 30,07 para 51,08 ms** (renderização: 23,51 → 41,20 ms). A execução concorrente com renderização por software não isola o custo do gás. A medição inclui a espera pelo renderizador e exclui a leitura do canvas para a captura. Fica pendente confirmar o custo com GPU física na prévia. O trecho visível mostra os cruzamentos e a dissipação; as inversões nos limites da arena também têm testes de movimento.
- `reset.mjs`: no comando Docker, substitua `combat.mjs` por `reset.mjs` em todos os caminhos e retire `after canvas`. Quatro ciclos isolados no Chromium Canvas, um emissor, posições controladas em reta e ida/volta. O roteiro avança o relógio de combate e chama diretamente a emissão e o ciclo do Saulo para forçar carga máxima. Cada ciclo atingiu 14 nuvens, sem avanço de idade durante a pausa, sem objetos residuais e com variação zero nos listeners após descarte. Alterna limpeza normal e descarte antecipado do grupo. A interrupção durante a aplicação é simulada no teste de combate; o roteiro visual não força uma vitória letal.
- `pnpm test __tests__/fx-rig __tests__/game-fx __tests__/game-creatures/Saulo __tests__/game-creatures/PoisonCombatFlow.test.ts --reporter=dot --maxWorkers=2`: 88 arquivos passaram. A suíte `SauloPoisonCombatFlow` foi ampliada e reexecutada com cinco casos, incluindo o setter de velocidade da cena, resets repetidos e renovação de Toxic Overdrive.
- Canvas: igualdade em 480 passos, 143 emissões e 407 eventos de dano, dos quais 201 de Poison Gas (1.105,5 de dano). Pico de 41 nuvens; `perRoundFx` passou de 43 para 46 no pico, pelos três contornos. Média do passo 19,78 → 21,74 ms, renderização 10,98 → 10,04 ms. Nos 16 pontos de coleta só houve diferença nos recursos auxiliares da cena no passo 390 (55 → 56 tweens durante as mortes). O gás não cria tweens. No passo 450 não havia mais nuvens.
- `pnpm atlas:fx --only saulo-poison-gas --sheet /tmp/opencode/gri134/sheets`, `pnpm atlas:fx`, `pnpm atlas:fx --check`: inventário e pixels conferidos; nenhum atlas anterior mudou.
- `pnpm build-nolog`: concluído. A verificação global `pnpm exec tsc --noEmit` também acusa declarações sem uso e `@mui/types` ausente em `RarityColors.ts`, fora da migração.
- Em cópia descartável, cada mutação isolada falhou na asserção esperada: usar largura recortada para o raio, aplicar por nuvem, aceitar pulso na expiração, destruir no último quadro, limpar ao morrer, chamar `Math.random` na rotação e omitir remoção do grupo. Nenhuma mutação foi aplicada ao worktree.
