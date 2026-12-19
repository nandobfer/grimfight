# GRI-150 — impacto físico e morte

Referência `9b2736ae` à esquerda, migração à direita. Recortes de 420 × 260 sem ampliação, um quadro a cada três passos de simulação. Ataques controlados de Arthas contra zumbis, esqueleto arqueiro e blindado; Megumin usa a habilidade durante a rajada. O ritmo muda de 1× para 2× antes das três mortes simultâneas. As duas marcas persistem sob os zumbis e somem no reset. A sequência Canvas também mostra o último golpe de outra rodada, aplicado no `postupdate`, e a preparação seguinte.

![Templo Celestial, Canvas Econômico](canvas.webp)

![Masmorra, WebGL Normal](webgl.webp)

## Contratos

`compare.mjs` exige igualdade de cada evento registrado (passo, vítima, tipo, crítico, retorno de `takeDamage`, vida, atividade, sorteios acumulados e ocupação), dos próximos resultados de `calculateDamage`, dos picos e das poças (posição, profundidade, rotação e alfa). No Canvas também compara 226 amostras de posição, velocidade e vida restante das partículas e exige invisibilidade com vagas ocupadas logo após reset. Sorteios de `Math.random` com semente fixa: 3.386 no Canvas e 9.658 no WebGL, iguais entre revisões. A sequência adicional de vitória só roda em Canvas.

Preservados `CreatureCombat.landAttack/calculateDamage/takeDamage/onHit`, `resolveIncomingDamage`, `Creature.die/wipeCheck`, `Game.onHitFx`, `Skeleton.onNormalHit/onDieFx`, `triggerThresholdUntargetable`, `RoundFlow.requestEnd`, resolução e reprodução de sorteios de fumaça. O emissor físico fica na profundidade 100, acima das fileiras e abaixo dos números. Cada partícula usa a velocidade já sorteada para orientar a variante. O relógio da poça é o próprio tween. Não há colisão, dano ou luz nova.

[Proteção de Night Edge em Canvas](protection.png): reprodução do modo `protection` de `../gri-136/combat-check.mjs`, trocando a entrada antiga pelos quatro cliques de `combat-check.mjs`. Saída, proteção e chegada no passo 5, prorrogação no 86 e golpe letal no 96. A fumaça de proteção legada ainda aparece vermelha em Canvas por usar `blood.png` sem suporte a tint. Sniper e Night Edge também passam por `CreatureCombatFlow.test.ts`.

## Custo e pré-carga

Os relatórios [Canvas](canvas.json) e [WebGL](webgl.json) trazem os snapshots do monitor, incluindo média, P95, P99, máximo, CPU de renderização e contagens de recursos. Depois de 60 quadros de aquecimento, cada janela mede 90 quadros com 1, 8 ou 150 impactos a cada 12 passos. A simulação usa passos fixos; o monitor recebe o intervalo real entre quadros. WebGL usa Normal na captura e Alto na medição. SwiftShader no servidor compartilhado ficou abaixo de 3 FPS em ambas as revisões; a comparação de tempos é indicativa e não valida 60 FPS em GPU física.

| Renderizador | Cenário | FPS antes → depois | CPU de renderização média (ms) | Pico de partículas nas duas revisões |
|---|---|---:|---:|---:|
| Canvas | Normal | 50,49 → 45,67 | 0,43 → 0,75 | 9 |
| Canvas | Rajada | 54,60 → 49,47 | 0,49 → 1,01 | 51 |
| Canvas | Saturação | 53,50 → 43,31 | 0,68 → 2,21 | 160 |
| WebGL | Normal | 0,57 → 0,79 | 9,83 → 7,56 | 30 |
| WebGL | Rajada | 1,12 → 2,75 | 4,39 → 2,06 | 166 |
| WebGL | Saturação | 1,28 → 2,22 | 7,47 → 3,55 | 800 |

A última amostra de Canvas foi mais lenta nas três janelas. Houve variação entre execuções: outra passagem com o roteiro de proteção concorrente mediu 53,50 FPS e 0,68 ms de CPU na saturação após a migração. Falta confirmar a magnitude da diferença em dispositivo real.

Dois emissores reutilizados e nenhuma partícula viva ao final. Contadores do monitor iguais em cada janela e após limpeza, exceto as três novas texturas. O inventário global passou de 62.678.540 para 63.452.740 bytes RGBA, acima da referência histórica de 30 MiB. Acréscimo: gotas 27.400, ossos 38.512 e poça 708.288 bytes. Nenhum atlas anterior mudou.

`FxContracts.test.ts` verifica uma pré-carga por atlas novo e nenhuma recarga residente. Busca pelas chaves e caminhos das duas entradas diretas de partículas do `Preloader`: `blood` permanece para `smoke` de proteção; `death_particles` para `Xfx` e `DeathSkullFx`. Ambas continuam com uma carga. Nenhuma exclusão.

## Reprodução

Servir separadamente a referência e a implementação com `pnpm dev-nolog --port 17550`. Executar o roteiro desta pasta a partir da raiz da implementação, uma vez por revisão, usando `before` e depois `after`. Usar dependências Vite isoladas. O segundo argumento opcional restringe a `canvas` ou `webgl`.

```sh
mkdir -p /tmp/opencode/gri150
pnpm --dir /tmp/opencode/gri150 add playwright@1.65.1
docker run --rm -i --network host -v /tmp/opencode/gri150:/pw -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - before < docs/evidence/gri-150/combat-check.mjs
docker run --rm -i --network host -v /tmp/opencode/gri150:/pw -w /pw mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - after < docs/evidence/gri-150/combat-check.mjs
pnpm exec node docs/evidence/gri-150/compare.mjs /tmp/opencode/gri150
```
