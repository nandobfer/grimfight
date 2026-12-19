# GRI-140 · Loaded Dice

## F1 · Golpe que encerra a rodada

Quando a rodada termina antes da primeira renderização, o dado sai de `perRoundFx` e exibe o quadro de leitura até `postrender`. Dados já exibidos continuam sendo descartados na transição para `idle`.

![Último golpe no Canvas](last-hit.png)

Captura em Chromium com uma Sorita e um único zumbi com 1 de vida. O roteiro externo controlou o resultado e a posição. No passo de física 360, a mana passou de 60 a zero, a vida do alvo caiu para −127,73 e o jogo exibiu 129 de dano. O quadro `sorita-dice-6-13` e o número 6 chegaram ao Canvas. Ao retornar do mesmo passo, contêiner, sprite e texto estavam inativos. `SoritaDiceCombat.test.ts` reproduz a morte e a vitória; `SoritaDiceLifecycle.test.ts` cobre o descarte de dados já exibidos.

Referência `c5e35c37` à esquerda, FX Rig à direita. As três primeiras faces ficam na linha de cima. Compare cinco e seis na linha de baixo, ao lado da explosão da Megumin.

| Renderização | Em movimento | Quadro em tamanho real |
| --- | --- | --- |
| Canvas · Econômico | [Entrada até dissipação](canvas.webp) | [Leitura](canvas-read.webp) |
| WebGL · Normal → Alto | [Até interrupção](webgl.webp) | [Leitura](webgl-read.webp) |

![Faces no tamanho lógico](faces-1.png)

[Ampliação 4×](faces-4.png). As colunas mostram entrada, rebote, leitura e saída do atlas isolado. O contêiner acrescenta escala, deslocamento, número e opacidade no jogo.

## Medição

No Chromium, seis Soritas regeneraram mana e atingiram o mesmo zumbi no passo 360. O roteiro externo bloqueia fusão e movimento, controla os resultados e fixa os pontos de exibição depois de consumir a escolha de posição. A cena avança em passos simulados de 60 Hz; o roteiro exige física ativa, alvo vivo, mana consumida, dano e mudança de progresso. Conta pixels claros de corpo, número e estrela no recorte. O WebP usa um quadro a cada dois passos. A cena passa a 2× durante a leitura. No Canvas a apresentação termina no passo 407; no WebGL o roteiro interrompe no 399 por morte, destruição independente de sprite e limpeza da rodada.

`compare.mjs` compara as duas execuções antes de gravar [medições](measurements.json): valores comuns por golpe (face, passo, física, mana de entrada e restante em `spent`, vida anterior, perda, posição e profundidade), vida por amostra, progresso anterior e atual, pixels atuais e requisições. Cada PNG e JSON teve uma requisição por execução nova. A posição aleatória, a sequência de destino, o crítico natural, os números de dano e os itens da passiva têm cobertura adicional no Vitest. Permanecem intactos o ganho de mana e início de conjuração, `rollDestiny`, `randomPointAround`, `castAbility`, `soritaRollDamage`, `soritaRollsCrit`, `soritaStrikeDamageType`, `rollDamage`, `takeDamage`, `onEnemyDeath`, `dropItem`, `createDropItem`, `resolveSoritaDrop` e `isSoritaDropTarget`.

O [inventário](../gri-107/inventory.json) passou de 38.482.820 para 42.467.284 bytes RGBA, ambos acima da referência histórica de 30 MiB. Acréscimo de 3.984.464 bytes: 581.584 por face comum e 1.076.544 para o seis. A base já inclui os atlas de Saulo e Clover. O desenho anterior era procedural, sem folha exclusiva para retirar. Nenhuma textura anterior foi removida ou regenerada com pixels diferentes.

## Reprodução

Para observar no jogo, posicione Sorita perto da Megumin contra um inimigo resistente. Acompanhe o número lateral e os pontos quando a mana completar. Compare o crítico dourado com um resultado comum em Econômico e Alto.

Para a comparação automatizada, use duas árvores com dependências instaladas. Execute `pnpm dev-nolog --port 17740 --strictPort` primeiro na referência e depois na revisão atual. Em outro terminal, a partir da raiz da revisão atual, prepare `out` e instale Playwright uma vez. Repita apenas o laço com `label=after` na segunda execução, mantendo a mesma pasta temporária.

```sh
out=$(mktemp -d)
pnpm --dir "$out" add playwright@1.65.1
label=before
for mode in canvas webgl; do
    docker run --rm -i --network host --ipc=host -v "$out:/out" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node --input-type=module - "$label" "$mode" < docs/evidence/gri-140/combat.mjs
done
```

Ao fim das duas etapas: `pnpm exec node docs/evidence/gri-140/compare.mjs "$out"`. Para regenerar as páginas use `pnpm atlas:fx` e `pnpm atlas:fx --check`.

Validação final: `pnpm atlas:fx --check` passou. `pnpm test __tests__/fx-rig __tests__/game-fx __tests__/game-creatures/SoritaDice.test.ts __tests__/game-creatures/SoritaRigAtlas.test.ts __tests__/game-scene/BattleEndCleanup.test.ts __tests__/game-systems/CombatClock.test.ts --maxWorkers=2 --testTimeout=60000` passou com 822 testes em 93 arquivos. A captura final também registra o alvo e confere o texto de cada dano contra a perda de vida arredondada.

Controles negativos: alterações temporárias de face, sorteio adicional, número vazio, ouro no cinco, remoção da estrela, atraso do golpe, reutilização da apresentação e listener residual provocaram falhas. As alterações foram revertidas. O teste no WebGL também revelou uma destruição recursiva durante `Container.preDestroy`; a limpeza distingue o sprite já destacado da destruição em conjunto.
