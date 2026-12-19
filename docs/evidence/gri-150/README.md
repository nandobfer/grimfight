# GRI-150 — impacto físico e morte

Referência `9b2736ae` à esquerda, migração à direita. Recortes de 420 × 260 sem ampliação, um quadro a cada três passos de simulação. Ataques controlados de Arthas contra zumbis, esqueleto arqueiro e blindado; Megumin usa a habilidade durante a rajada. O ritmo muda de 1× para 2× antes das três mortes simultâneas. As duas marcas persistem sob os zumbis e somem no reset. A sequência Canvas também mostra o último golpe de outra rodada, aplicado no `postupdate`, e a preparação seguinte.

![Templo Celestial, Canvas Econômico](canvas.webp)

![Masmorra, WebGL Normal](webgl.webp)

## Contratos

Na revisão 1, o exportador passou a manter margens opostas iguais nos dois atlas de partículas. Em `bone-shard-0`, o centro vertical do recorte passou de `21 + 30/2 = 36` para `9 + 42/2 = 30`, alinhado ao pivô lógico. Em Canvas e WebGL, `combat-check.mjs` verifica por acerto as partículas novas, a variante do atlas, a posição mundial, o centro do quadro Phaser e o conteúdo visível das duas camadas do número de dano. `PhysicalImpactLifecycle.test.ts` atravessa fronteiras de quadro com o tween do Phaser e compara o alfa e a arte no mesmo passo.

`compare.mjs` exige igualdade de cada evento registrado (passo, vítima, tipo, crítico, retorno de `takeDamage`, vida, atividade, sorteios acumulados e ocupação), dos próximos resultados de `calculateDamage`, dos picos e das poças (posição, profundidade, rotação e alfa). No Canvas também compara 226 amostras de posição, velocidade e vida restante das partículas e exige invisibilidade com vagas ocupadas logo após reset. Sorteios de `Math.random` com semente fixa: 3.386 no Canvas e 9.658 no WebGL, iguais entre revisões. A sequência adicional de vitória só roda em Canvas.

Preservados `CreatureCombat.landAttack/calculateDamage/takeDamage/onHit`, `resolveIncomingDamage`, `Creature.die/wipeCheck`, `Game.onHitFx`, `Skeleton.onNormalHit/onDieFx`, `triggerThresholdUntargetable`, `RoundFlow.requestEnd`, resolução e reprodução de sorteios de fumaça. O emissor físico fica na profundidade 100, acima das fileiras e abaixo dos números. Cada partícula usa a velocidade já sorteada para orientar a variante. O relógio da poça é o próprio tween. Não há colisão, dano ou luz nova.

[Proteção de Night Edge em Canvas](protection.png): reprodução do modo `protection` de `../gri-136/combat-check.mjs`, trocando a entrada antiga pelos quatro cliques de `combat-check.mjs`. Saída, proteção e chegada no passo 5, prorrogação no 86 e golpe letal no 96. A fumaça de proteção legada ainda aparece vermelha em Canvas por usar `blood.png` sem suporte a tint. Sniper e Night Edge também passam por `CreatureCombatFlow.test.ts`.

## Custo e pré-carga

Os relatórios [Canvas](canvas.json) e [WebGL](webgl.json) trazem os snapshots do monitor, incluindo média, P95, P99, máximo, CPU de renderização e contagens de recursos. Depois de 60 quadros de aquecimento, cada janela mede 90 quadros com 1, 8 ou 150 impactos a cada 12 passos. A simulação usa passos fixos; o monitor recebe o intervalo real entre quadros. WebGL usa Normal na captura e Alto na medição. SwiftShader no servidor compartilhado ficou abaixo de 5 FPS em ambas as revisões; a comparação de tempos é indicativa e não valida 60 FPS em GPU física.

| Renderizador | Cenário | FPS antes → depois | CPU de renderização média (ms) | Pico de partículas nas duas revisões |
|---|---|---:|---:|---:|
| Canvas | Normal | 50,49 → 41,86 | 0,43 → 0,44 | 9 |
| Canvas | Rajada | 54,60 → 46,85 | 0,49 → 0,61 | 51 |
| Canvas | Saturação | 53,50 → 46,99 | 0,68 → 1,12 | 160 |
| WebGL | Normal | 0,57 → 3,69 | 9,83 → 1,52 | 30 |
| WebGL | Rajada | 1,12 → 4,97 | 4,39 → 2,96 | 166 |
| WebGL | Saturação | 1,28 → 4,51 | 7,47 → 2,17 | 800 |

A última amostra de Canvas foi mais lenta nas três janelas. Houve variação entre execuções: outra passagem com o roteiro de proteção concorrente mediu 53,50 FPS e 0,68 ms de CPU na saturação após a migração. Falta confirmar a magnitude da diferença em dispositivo real.

Dois emissores reutilizados e nenhuma partícula viva ao final. Contadores do monitor iguais em cada janela e após limpeza, exceto as três novas texturas. Após integrar a GRI-149, o inventário global passou de 63.690.380 para 64.475.132 bytes RGBA, acima da referência histórica de 30 MiB. Acréscimo: gotas 31.200, ossos 45.264 e poça 708.288 bytes. A margem simétrica acrescentou 10.552 bytes em relação à primeira implementação. Nenhum atlas da `main` mudou.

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
