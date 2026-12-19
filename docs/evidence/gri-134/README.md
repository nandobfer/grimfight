# GRI-134 · Poison Gas do Saulo

## Revisão da v4 — rodada 3

**F5.** Em `e385557b`, com três emissões coincidentes no Econômico, a promoção da terceira no fim da primeira reduzia a opacidade da segunda de 0,909 para 0,640 imediatamente. O teste de promoção em `SauloPoisonGasLifecycle.test.ts` reproduziu a queda. Agora a opacidade da segunda permanece igual no instante da promoção. O teste avança a idade em quatro passos de um quarto de intervalo do atlas, verifica a redução progressiva até a atenuação esperada e repete cada amostra sem avanço para conferir a pausa. A terceira ocupa a vaga pelo quadro atual desde o início da transição.

Na primeira coleta Canvas o passo 302 não coincidiu com o pico e o roteiro rejeitou a amostra. A repetição sem alterar o roteiro reproduziu os 480 passos da revisão anterior, com 15 frentes visíveis no pico de 41 nuvens e contraste em 198/248 colunas. Quatro descartes terminaram sem resíduos nem ouvintes extras.

## Revisão da v4 — rodada 2

Referência: `27f34581`. Os dois novos casos de `SauloPoisonGasLifecycle.test.ts` reproduziram os achados nessa revisão:

- **F2:** no salto de 2.350 para 2.510 ms, a frente vizinha passava de 0,830 a 0,909 no descarte. Agora os dois sprites expirados saem imediatamente. A vizinha mantém a opacidade naquele instante e recupera a diferença conforme sua idade avança, em pelo menos quatro atualizações com progresso. Repetir a mesma idade mantém a opacidade.
- **F4:** ao receber uma terceira emissão no Econômico, a primeira frente desaparecia mesmo em plena permanência. Agora as duas mantêm a visibilidade e a opacidade. A terceira aguarda vaga e assume o quadro da idade atual quando a primeira sai, inclusive se outro emissor liberar a vaga depois da atualização da terceira.

Repetindo a comparação Canvas abaixo contra `27f34581`, o pico manteve 41 massas posteriores e 15 frentes visíveis, com contraste em 198/248 colunas. As 18 medições de silhueta de `coverage.mjs` coincidiram com `v4/v4-coverage.json` (campo `report`). Os quatro ciclos de `reset.mjs` chegaram a 14 nuvens cada e terminaram sem resíduos ou ouvintes extras. As imagens da primeira rodada abaixo documentam a seleção anterior.

## Revisão da v4 — Econômico, dissipação e descarte

**F1.** No passo 302, após mudar de Alto para Econômico no passo 290, as 41 nuvens mantiveram 82 sprites registrados. O Canvas desenhou os 41 posteriores e 15 frontais (56 visíveis, 26 a menos). Em cada região de meio raio de lado e mesma profundidade, ficam visíveis as duas frentes mais recentes. As demais retomam pela idade lógica quando voltam a aparecer. [Composição](v4/review/both.png) · [frentes](v4/review/front.png) · [raios](v4/review/crossing-radius.png) · [sem gás](v4/review/hidden.png). O contraste do arco superior permaneceu em 198/248 colunas. As 18 medições de silhueta com emissão isolada foram idênticas às de `2423e760`.

No [ensaio congelado](v4/review/canvas.json), as medianas em ms foram 2,84 / 12,47 / 3,75 / 12,23 (oculto / posterior / frontal / ambos); acréscimo pareado de 8,77 ms para o gás completo. Para isolar o ganho, `combat.mjs` alterna mais 24 pares de lotes de oito desenhos no mesmo instante, mantendo o preset, as opacidades e o piso. Cada par em `comparison` contém o custo com 15 e com 41 frentes, restaurando temporariamente os quadros das ocultas. A economia mediana foi **0,47 ms por desenho**. A [coleta ao vivo](v4/review/live-canvas.json) registrou 179 desenhos e 178 callbacks em 5,01 s (35,7 desenhos/s) no servidor compartilhado. A carga variou entre as execuções e o ganho isolado não garante 60 FPS.

**F2.** A influência de cada frente sobre vizinhas decresce na dissipação declarada no atlas. As distâncias são calculadas na entrada; cada troca de quadro aplica apenas a diferença aos vínculos locais. Em duas emissões coincidentes de idades diferentes, a opacidade da mais nova se recuperou gradualmente e permaneceu igual na remoção da antiga.

**F3.** O teste de combate dispara `disposeRoundResources()` na primeira aplicação de `Dot` de um quadro com três pulsos, mantendo `fighting`. Nenhum outro alvo ou pulso recebe aplicação. Em cópias isoladas, os testes falharam ao liberar todas as frentes no Econômico, manter a atenuação até o descarte ou retirar a guarda `aliveClouds.some` entre alvos. Na última mutação o segundo alvo recebeu um `Dot`.

Para repetir, use `combat.mjs after canvas` nas duas revisões (`2423e760` e esta revisão, uma por vez na porta 19134) e renomeie os resultados `after-canvas-*` e `after-canvas.json` da primeira para `before-canvas-*` e `before-canvas.json`. Execute `compare.mjs` com a pasta de capturas, `canvas` e uma pasta de saída separada. A comparação preservou os 480 passos, 143 emissões e 407 eventos de dano, incluindo 201 de gás (1.105,5). Quatro descartes com até 14 nuvens por emissor terminaram sem resíduos nem ouvintes extras. Os atlas e a memória RGBA permaneceram iguais.

## Versão 4 — verde e cobertura sobre as criaturas

[Cor: v2 × v4](v4/color.webp) · [Sobreposição: v3 × v4](v4/canvas.webp) · [Catedral Congelada](v4/webgl.webp). A referência fica à esquerda. Na área de 80 × 48 em (224, 120) do quadro 25 do Canvas, a média RGB passou de (72, 141, 101) para **(19, 160, 87)**. O rastro recuperou a saturação de `7ecfeafd` (24, 136, 77), com verde mais intenso. [Travessia](v4/after-canvas-25.png) e dissipação após a morte: [início](v4/after-canvas-66.png), [fim](v4/after-canvas-71.png).

### Silhuetas no Canvas

`coverage.mjs` congela Saulo e Lucio individualmente com uma emissão, a 30%, 50% e 70% da duração. [Piso e HUD](v4/v4-floor.png) · [criatura](v4/v4-unit.png) · [posterior](v4/v4-rear.png) · [frontal](v4/v4-front.png) · [ambos](v4/v4-both.png) · [máscara de contribuição frontal](v4/v4-mask.png). A silhueta considera diferença de pelo menos 12 em algum canal RGB entre piso e criatura. As três faixas verticais são aproximações anatômicas: 30% superiores, 35% centrais e 35% inferiores. A máscara conta diferenças de pelo menos 10 entre posterior e ambos. Os dados de [v3](v4/v3-coverage.json) e [v4](v4/v4-coverage.json) registram por faixa a contagem de pixels, fração alterada e média da maior diferença absoluta por pixel.

| Local | Pernas v3 → v4 | Tronco v3 → v4 |
| --- | --- | --- |
| [Centro v3](v4/v3-both.png) → [v4](v4/v4-both.png) | 33,2–57,4% → 91,3–96,9% | 0–0,3% → 33,8–67% |
| [Fileira seguinte v3](v4/v3-offset-6.png) → [v4](v4/v4-offset-6.png), +6 px | 0% → 77–91,3% | 0–0,5% → 56,5–93,1% |
| [Fora do raio](v4/v4-offset-52.png), +52 px | 0% → 0% | 0% → 0% |

No centro, nenhum pixel da faixa superior cruzou o limiar. Fora do raio, até 0,5% dessa faixa mudou (tolerância inferior a 1% e diferença média inferior a um nível). O preenchimento sólido da barra permaneceu idêntico; o teste exclui as bordas suavizadas que misturam a cor do fundo. O deslocamento frontal ficou em +3,5 a +6,5 px: com +10 a +14 px a cobertura central do tronco caiu a zero em uma amostra de Lucio. A profundidade usa a última fileira atingida. No pico, a ordem real de desenho foi 9 / 63 / 66 (posterior, criatura e frontal), nas profundidades −1,5 / 2 / 3,5.

### Cruzamentos, custo e regressão

A [calibração sem compensação](v4/dense.png) ocultou os pés nos cruzamentos. O índice espacial por cena ajusta a opacidade frontal na entrada e saída de vizinhos, inclusive de outros Saulos. No passo 302, 41 nuvens e 82 sprites: [sem gás](v4/hidden.png), [posterior](v4/back.png), [frontal](v4/front.png), [ambos](v4/both.png), [raios](v4/crossing-radius.png). O arco superior manteve contraste em **198/248** colunas com o critério da v3. [Posterior isolado](v4/isolated.png) e [raio](v4/isolated-radius.png). Folhas: posterior [1×](v4/saulo-poison-gas-1.png) / [4×](v4/saulo-poison-gas-4.png), frontal [1×](v4/saulo-poison-gas-front-1.png) / [4×](v4/saulo-poison-gas-front-4.png).

O posterior ocupa 658.720 bytes RGBA e o frontal passou de 145.488 para 156.312. Total do gás: 815.032. Inventário: 37.585.964 → 37.596.788 bytes (+10.824), acima da referência de 30 MiB. Um pedido por PNG e JSON de cada atlas. Os consumidores de pré-cargas legadas da v3 permanecem ativos; nenhum arquivo removido. Somente os dois atlas do gás mudaram.

O ensaio congelado de [Canvas](v4/canvas.json) usa os 24 lotes alternados descritos na v3. A coleta com processos concorrentes registrou medianas de 9,06 / 14,95 / 11,18 / 23,21 ms (oculto / posterior / frontal / ambos), diferença pareada de +15,32 ms. Na [execução ao vivo](v4/live-canvas.json) houve 153 eventos `postrender` e 152 callbacks `requestAnimationFrame` em 5,03 s. O servidor compartilhado não sustentou 60 FPS. WebGL usa SwiftShader, sem aferição em GPU física.

O roteiro compara trajetória, velocidade, vida, nuvens ativas, emissões e eventos de dano (passo, alvo, origem e valor). Foram 480 passos, 143 emissões e 407 danos, incluindo 201 do gás (1.105,5). Permaneceram intactos o movimento e Toxic Overdrive de Saulo, emissão, `onGasLifecycle`, `updateGasClouds`, `planSauloGasPulses`, `applyGasDamage`, `applyGasPulse`, alcance, cálculo do veneno, `Dot`, `CreatureCombat.takeDamage`, `Game.onHitFx` e descarte. `reset.mjs` completou quatro ciclos, incluindo pausa e descarte em combate, sem objetos ou ouvintes residuais. As 17 mutações foram detectadas em cópias temporárias: paleta, transparência, deslocamento, largura, três erros de profundidade, ascensão, topo opaco, disco, contração, dose dupla, dependência do sprite, morte, descarte, RNG e registro residual. Para arte, a comparação com arquivos salvos foi desligada durante as mutações.

Na [repetição](v4/repeat.json) sem build, Vitest ou coleta WebGL desta tarefa em paralelo, o combate reproduziu a mesma trajetória, emissões e danos. Medianas de 2,02 / 4,75 / 2,31 / 5,60 ms, com acréscimo pareado de 2,99 ms. Foram 278 desenhos e 277 callbacks em 5,02 s (55,4 desenhos/s). A diferença entre as duas coletas mostra a sensibilidade à carga do servidor. Não se pode atribuir a diferença em relação aos 9,96 ms históricos da v3 apenas ao código.

### Reprodução

Use a v4 em 19134 e `8ab2e4be` em 19135. Execute `combat.mjs` com `before` e `after` em `canvas` e `webgl`, com `/tmp/opencode/gri134-v4/final` montado em `/out` no container Playwright. Para a comparação de cor, execute `before canvas` com `7ecfeafd` em 19135 e a pasta `color` montada em `/out`. A coleta de cor aqui reutiliza os quadros históricos dessa revisão. O modo `before` também aceita `18327402` com Graphics. Execute `coverage.mjs v3` e `coverage.mjs v4` com os respectivos servidores ativos, `combat.mjs after canvas live` para medir a partida e `reset.mjs` para o descarte. Com os arquivos no host:

```sh
pnpm exec node docs/evidence/gri-134/compare.mjs /tmp/opencode/gri134-v4/final canvas docs/evidence/gri-134/v4 /tmp/opencode/gri134-v4/color
pnpm exec node docs/evidence/gri-134/compare.mjs /tmp/opencode/gri134-v4/final webgl
```

## Versão 3 — vapor em duas profundidades

Comparação com `7ecfeafd` à esquerda: [Masmorra, Canvas](v3/canvas.webp) · [Catedral Congelada, WebGL](v3/webgl.webp). No pico de 41 nuvens veja a mesma cena com [posterior](v3/back.png), [frontal](v3/front.png), [ambos](v3/both.png) e [raios lógicos](v3/crossing-radius.png). A amostra de profundidade em `after.peakCost` registrou fundo, criatura e frente em −1,5 / 2 / 2,5, nos índices 9 / 63 / 65 da lista de desenho. A fileira segue a posição da emissão. Os dois planos se misturam por transparência normal. A densidade foi calibrada no atlas, sem consultas de vizinhança durante a partida.

[Fundo isolado](v3/isolated.png) · [Raio](v3/isolated-radius.png) · [Travessia](v3/after-canvas-25.png) · Dissipação após a morte [início](v3/after-canvas-66.png) e [fim](v3/after-canvas-71.png). Folhas: posterior [1×](v3/saulo-poison-gas-1.png) / [4×](v3/saulo-poison-gas-4.png), frontal [1×](v3/saulo-poison-gas-front-1.png) / [4×](v3/saulo-poison-gas-front-4.png).

### Custo e reprodução

**Revisão F1.** Os fragmentos do plano posterior chegam mais perto do alcance com densidade variável e turbulência local. O teste dos 20 quadros conta pixels distintos em setores de 5° na faixa externa de 10% do raio e limita lacunas consecutivas, inclusive na passagem de 360° para 0°. Na cena congelada com 41 nuvens, `combat.mjs` projeta o limite superior da união dos raios pela câmera. `compare.mjs` compara [ambos os planos](v3/both.png) com [o mesmo quadro sem gás](v3/hidden.png), sem os círculos rosa. Nos primeiros quatro pixels internos de cada coluna, exige aumento médio de pelo menos 10 níveis no canal verde em 70% das colunas. Essa medida de contraste admite oclusão por criaturas e barras e pequenas lacunas entre fragmentos. A captura de `3ba71565` falhou com 40/248; a nova passou com 188/248. O maior trecho de baixo contraste (x=322–345) coincide com a criatura central e sua barra. Conferência na escala 1× com [raios em separado](v3/crossing-radius.png).

[Fileiras distintas](v3/after-canvas-6.png) · [Inimigos parados no rastro](v3/after-canvas-13.png). O teste de sensibilidade detectou as doze mutações em cópias temporárias: frente atrás da unidade, sobre a HUD ou na fileira errada; disco uniforme; perda da ascensão; contração da massa; dose dupla; dano dependente do sprite; limpeza na morte; pulso depois do descarte; sorteio global e plano residual. Para as três alterações de arte, o teste rodou sem a comparação com o PNG salvo. O ensaio de contração revelou que os fragmentos podiam mascarar a perda do corpo da nuvem; o teste agora mede também a massa da faixa intermediária.

O posterior passou de 625.872 para 602.040 bytes RGBA e, com F1, para 658.720. Atlas `saulo-poison-gas-front`: 145.488 bytes. Inventário 37.407.628 → 37.529.284 → 37.585.964 bytes (+56.680 nesta revisão, total acima de 30 MiB). Uma pré-carga por atlas pelo registro. As folhas restantes em `Preloader` têm consumidores: `blood` em `Creature` e `ParticleBurstPool`, `death_particles` em `SoulParticles`, `deathbolt` em `Deathbolt` e `explosive_pumpkin` em `ExplosivePumpkinFx`. Nenhuma removida nesta versão.

No [Canvas](v3/canvas.json), `after.peakCost.pairs` contém 24 lotes pareados no passo 302. Cada coluna mede a média de oito desenhos em ms com leitura de pixel. Ordem das colunas: oculto, só posterior, só frontal e ambos. O roteiro alterna a ordem de execução após aquecimento. `stats` traz média, mediana, p95, p99 e mediana da diferença pareada com a cena sem gás. Medianas de 5,63 / 13,33 / 8,52 / 13,21 ms; diferenças de +8,17 / +0,79 / +9,96 ms. Antes de F1 foram +8,06 ms para ambos; a v2 registrou +3,64 ms. Houve coletas concorrentes no servidor compartilhado. [WebGL](v3/webgl.json) usa SwiftShader. Não há medição em GPU física.

Para reproduzir, use o roteiro atual com `7ecfeafd` em 19135 (`before`, atlas único) e a revisão atual em 19134 (`after`, dois atlas), nos modos `canvas` e `webgl`, montando `/tmp/opencode/gri134-v3` em `/out`. Execute `pnpm exec node docs/evidence/gri-134/compare.mjs`. A referência histórica desta rodada foi reaproveitada da coleta de `7ecfeafd`. `reset.mjs` verifica os dois planos: quatro ciclos com pico de 14 nuvens por emissor, zero resíduos ou ouvintes adicionais.

## Versão 2 — névoa sem demarcação

À esquerda, `90253174`; à direita, a nova fumaça. Os círculos rosa aparecem exclusivamente nos diagnósticos. A área de perigo é indicada pela densidade do vapor, com periferia difusa. As cinco camadas se deformam durante a exportação, sem filtros no jogo. Cada emissão mantém um único sprite, inclusive ao trocar o preset.

| Cena | Em movimento | Diagnóstico | Medições |
| --- | --- | --- | --- |
| Masmorra, Canvas | [comparação](v2/canvas.webp) | [raios](v2/radius-canvas.png) | [dados](v2/canvas.json) |
| Catedral Congelada, WebGL | [comparação](v2/webgl.webp) | [raios](v2/radius-webgl.png) | [dados](v2/webgl.json) |

[Rastro](v2/after-canvas-6.png) · [Cruzamento](v2/after-canvas-25.png) · [Dissipação após a morte](v2/after-canvas-71.png) · Nuvem isolada nos 20 quadros: [1×](v2/saulo-poison-gas-1.png) e [4×](v2/saulo-poison-gas-4.png).

Todos os contratos de combate descritos abaixo foram preservados, incluindo `applyGasPulse`. A comparação usa a mesma cena e os mesmos controles nas duas revisões. `reset.mjs` confirmou quatro ciclos de 14 nuvens, pausa sem avanço, zero resíduos e zero ouvintes adicionais. O diagnóstico de raio permite observar a transição de transparência perto do limite lógico, que continua inclusivo.

### Revisão da versão 2

**F1 — descarte direto.** `SauloPoisonCombatFlow.test.ts` emite duas nuvens, executa `disposeRoundResources()` mantendo `fighting` e avança o relógio até o próximo pulso. Antes da correção, o inimigo no limite recebia um `Dot`. Agora os dois alvos ficam sem veneno. Um único registro por controlador em `onRoundDispose` invalida as nuvens e libera os sprites. Uma nova emissão volta a aplicar veneno. Destruir apenas o sprite ou matar Saulo preserva o gás ativo.

**F2 — alcance.** A camada difusa acompanha os volumes irregulares no mesmo sprite. O teste percorre 264 direções a 85%, 90% e 95% do raio em cada um dos 20 quadros, exigindo alfa mínimo de 12/255. A emissão anterior já falhava na primeira amostra (alfa zero). No Canvas Econômico, sem luz dinâmica, veja a [emissão isolada](v2/isolated.png) e seu [raio](v2/isolated-radius.png), e o [pico de sobreposição](v2/crossing.png) com os [raios](v2/crossing-radius.png). O roteiro posiciona um sprite no primeiro quadro em área livre só depois de medir e restaura a cena antes de avançar.

O recorte maior aumentou o custo RGBA do gás de 479.792 para 625.872 bytes (354 × 442, PNG de 286.417 bytes e JSON de 8.143 bytes). Total: 37.261.548 → 37.407.628 bytes (35,67 MiB), acima da referência de 30 MiB. Um pedido de cada arquivo. Sem novas pré-cargas ou remoções nesta revisão. Os demais atlas permaneceram idênticos.

**F3 — custo no pico.** `combat.mjs after canvas` congela o passo 302 em Econômico, velocidade 2×. Mantém a câmera, os quadros e as posições dos 41 sprites. Após aquecimento, alterna a ordem visível/oculto em 24 pares de lotes de oito renderizações da mesma cena. Cada renderização inclui a leitura de um pixel para forçar a execução do desenho no Canvas. O relógio e a física ficam parados. Sem outro contêiner Playwright ativo ao iniciar a coleta.

Medianas por renderização: **2,44 ms oculto**, **6,06 ms visível**; mediana das diferenças pareadas: **+3,64 ms**. Os pares `[oculto, visível]` em ms estão em `after.peakCost` do [JSON](v2/canvas.json). Esse custo inclui a sincronização do Canvas no Chromium do contêiner. A medição não determina a causa da variação entre execuções antigas nem estima o desempenho em GPU física.

Para reproduzir a v2, use os scripts de `7ecfeafd` e as portas daquela revisão. Para reproduzir os dados históricos de 18135/18134, use os scripts de `90253174`.

Nas duas cenas houve igualdade nos 480 passos, 143 emissões e 407 eventos de dano (201 de gás, 1.105,5 de dano). Com pico de 41 nuvens, `perRoundFx` caiu de 46 para 43 objetos. Os JSON acima também guardam média, p95 e p99 do cenário completo em `metrics`, misturando velocidades, presets e quantidades de nuvens. A medição separada do pico fica em `peakCost`.

Passaram os 88 arquivos da suíte indicada abaixo e `pnpm atlas:fx --check`. Em cópia isolada, as nove mutações foram detectadas: recriar Graphics, adicionar sprite auxiliar, sobrescrever escala com largura recortada, duplicar aplicação, pulsar na expiração, terminar no último quadro, limpar ao morrer, usar RNG global e omitir a remoção do grupo.

## Histórico — migração inicial

Legado à esquerda (`18327402`), rig à direita. Recorte de 560 × 300 de cada tabuleiro sem redimensionar. A linha rosa dos diagnósticos é o raio do combate projetado pela câmera e só existe no roteiro.

| Cena | Em movimento | Diagnóstico | Medições |
| --- | --- | --- | --- |
| Masmorra, Canvas | [comparação](canvas.webp) | [raios](radius-canvas.png) | [dados](canvas.json) |
| Catedral Congelada, WebGL | [comparação](webgl.webp) | [raios](radius-webgl.png) | [dados](webgl.json) |

Folhas do exportador: [1×](saulo-poison-gas-1.png) · [4×](saulo-poison-gas-4.png).

## Reprodução

1. Para comparar o legado diretamente com a versão atual, sirva `18327402` em `127.0.0.1:19135` e o worktree atual em `127.0.0.1:19134` com `pnpm dev-nolog --host 127.0.0.1 --port PORTA --strictPort` em cópias com caches Vite separados. Use diretório temporário com Playwright 1.65.1 (`pnpm --dir /tmp/opencode/gri134 add playwright@1.65.1`). Em `before` sem atlas, o roteiro exige um `Graphics` ativo registrado por nuvem e verifica seu descarte. A validação de posições e quadros dos sprites se aplica às revisões com atlas. `after` exige os dois atlas.
2. Execute da raiz para cada combinação `before`/`after` × `canvas`/`webgl`, mudando os dois últimos argumentos:

```sh
docker run --rm --network host -v /tmp/opencode/gri134:/out -v "$PWD/docs/evidence/gri-134/combat.mjs:/out/combat.mjs:ro" -w /out mcr.microsoft.com/playwright:v1.65.1-noble node combat.mjs after canvas
```

3. Execute `pnpm exec node docs/evidence/gri-134/compare.mjs /tmp/opencode/gri134 canvas /tmp/opencode/gri134` e repita trocando `canvas` por `webgl`. O último argumento mantém o resultado legado separado de `v3/`. O roteiro exige igualdade exata das emissões, trajetória do primeiro Saulo (posição, velocidade, vida e contagem total de nuvens) e eventos de dano (passo, vítima, origem, habilidade, entrada e resultado). Monta as animações a cada seis passos, separando a captura de diagnóstico.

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
