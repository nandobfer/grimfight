# GRI-34 — Evidência dos critérios de aceite

Ciclo de rodada, progressão e persistência local isolados da cena `Game` em controladores sem Phaser (`src/game/systems/Run/`): `RoundFlow`, `RunProgression`, `RunPersistence` e `RunSaveSchema`. Contratos em `aicontext/game-run-flow.md`.

Todas as regressões rodam com `pnpm test` (Vitest) e não fixam números de balanceamento: valores esperados saem das próprias regras (`calculateFloorVictoryReward`, `calculateFloorVictoryExtraLives`, `calculateDefeatConsolationGold`, `isBossFloor`, `STARTING_PLAYER_*`, `defaultBattleTimerOptions`).

## 1. Preparação → combate → vitória e derrota (timeout, chefe, fim de partida), aplicados uma única vez

| Teste | O que garante |
| --- | --- |
| `game-run/RoundFlow.test.ts` | `start` só a partir de `idle`, com times preparados antes de entrar em `fighting`. Dois `requestEnd` no mesmo quadro e callbacks repetidos resolvem uma vez; totais do Recount antes de `round-resolved`, que vem antes da recompensa. Os dois lados zerados contam como vitória. O tempo esgotado acelera sem encerrar, e a vitória depois dele não é rápida. Reset de andar, nova run ou reinício de cena descartam a resolução pendente; uma resolução atrasada nunca resolve a batalha seguinte. A preparação fica bloqueada a batalha inteira. |
| `game-run/RunProgression.test.ts` | Vitória: recompensa, loot, próximo andar e uma gravação, nessa ordem. Andar de chefe soma as vidas uma vez. Sessão de debug não recebe loot. Derrota: uma vida, uma consolação, mesmo andar. Última vida: encerra a run uma vez, sem consolação, e volta aos valores de run nova. Augment e item da escolha: só uma vez, só o que foi oferecido, só no andar atual; andar resgatado não reabre a escolha, nem depois de recarregar. |
| `game-scene/RunSceneFlows.test.ts` › *round transitions through the scene* | Com a `Game` real: vitória rápida (ouro com bônus e uma gravação por chave), vitória em overtime (velocidade acelerada durante a luta, sem bônus, velocidade normal depois), chefe (vidas uma vez), derrota (uma vida, consolação uma vez), fim de partida (recorde gravado uma vez, run nova gravada uma vez por chave e recarregável) e escolha de item do andar (oferecida uma vez, item concedido uma vez). |

## 2. Save da 1.13.2 e recarga após compra, troca, fusão e fim de rodada

A fixture sintética fica em `__tests__/fixtures/saves/v1.13.2/` e segue os formatos gravados pelo commit `6d4124e` (ver o README da pasta): posições do board em pixels, bench com itens e id repetido, loja com DTO completo, progresso `v1.1.0`.

| Teste | O que garante |
| --- | --- |
| `game-scene/RunSceneFlows.test.ts` › *loading a save written by version 1.13.2* | Board (ids, níveis, itens), bench (sem itens, sem repetição), loja, bolsa (ordem), augments do jogador e dos inimigos e progresso restaurados; posições em pixels viram células permitidas e distintas. Só os reparos são gravados (board e bench, uma vez cada) e uma segunda carga não grava nada. |
| `game-scene/RunSceneFlows.test.ts` › *reloading after each preparation action keeps the run* | Depois de compra, troca entre bench e board (itens do ocupante na bolsa uma vez, uma gravação por chave), fusão e fim de rodada, uma cena nova sobre o mesmo armazenamento vê exatamente a mesma run. |
| `game-scene/RunSceneFlows.test.ts` › *incomplete saves keep every valid record* | Item, augment e personagem removidos saem sozinhos; personagem sem `items` fica sem itens em vez de sumir; ouro inválido volta ao valor de run nova sem perder andar e vidas; chave ilegível não apaga as outras (bench ilegível fica como está, loja ilegível recebe ofertas novas); run nova grava a primeira unidade e a loja uma vez. |
| `game-run/RunSaveSchema.test.ts` | Sanitizadores puros de progresso, board e loja: descarte individual, correção campo a campo, estabilidade (sanitizar duas vezes não muda nada). |

## 3. Gravações, hidratação, listeners e preparação bloqueada no combate

| Teste | O que garante |
| --- | --- |
| `game-scene/RunSceneFlows.test.ts` › *writes nothing while the battle runs* | Seiscentos quadros de combate pela `Game.update` real: nenhuma escrita. |
| `game-scene/RunSceneFlows.test.ts` › *writes only the repairs…* | Bench, loja e progresso carregam dentro da janela de hidratação; nenhuma gravação parcial, só os reparos, uma vez cada. |
| `game-scene/RunSceneFlows.test.ts` › *keeps the last complete save when the transition fails halfway* | Falha ao montar o próximo andar: nenhuma chave da run é gravada, o armazenamento fica igual e a recarga repete o andar sem a recompensa. |
| `game-run/RunPersistence.test.ts` | Uma escrita por chave por lote, lote aninhado grava só no fim, erro descarta tudo, hidratação só grava reparos, suspensão do soak preserva o save de outra aba, histórico de runs separado das chaves da run. |
| `game-scene/SceneRestartListeners.test.ts` | Depois de dez reinícios, ouvintes do `EventBus`, da cena, do teclado e do jogo voltam ao nível da primeira criação; o escritor da run é o mesmo e nunca fica em hidratação ou lote. |
| `game-scene/RunSceneFlows.test.ts` › *preparation stays locked during combat* | Em `fighting`, compra, reroll pago, venda (board e bench), guardar, invocar, reorganizar itens e escolher augment são recusados sem mudar estado nem gravar; de volta a `idle`, a mesma oferta de augment é aceita uma vez. |

## Revisão, rodada 1 (achados F1 a F7)

| Achado | Correção | Teste |
| --- | --- | --- |
| F1 · falha de escrita deixa a compra parcial | Commit de várias chaves via journal único (`runjournal`): sem journal nenhuma chave muda; com cópia interrompida as leituras veem o commit completo e `loadRun` o conclui. | `RunPersistence.test.ts` (journal falha, cópia falha e recupera, commit seguinte, produtor que lança); `RunSceneFlows.test.ts` › *a failed write never leaves a half-saved run* (quota no progresso e no journal durante a compra) |
| F2 · nova luta descarta resultado pendente | `RoundFlow.canPrepare`/`start` recusam enquanto o fim espera a resolução; toda guarda de preparação usa `isPreparing`; `requestManualRoundStart` devolve se a luta começou. | `RoundFlow.test.ts` › *refuses a new battle…*; `RunSceneFlows.test.ts` › *refuses a new fight and the preparation between the lethal blow and the resolution* |
| F3 · fusão grava entre etapas | Consumo dos doadores, devolução de itens e evolução num único lote no fim; luta recusada durante a animação. | `RunSceneFlows.test.ts` › *a reload between the fusion's animation steps…* (doador equipado, recarga a cada passo) e *does not start a fight while a fusion is still animating* |
| F4 · augment conhecido com dados inválidos | `sanitizeAugment` confere cada campo lido; `AugmentsRegistry.create` mescla números e tokens sobre os da instância. | `RunSaveSchema.test.ts` › *keeps a known augment but leaves out the fields…*; `RunSceneFlows.test.ts` › *saved augments with unusable data* (montagem do andar) |
| F5 · recorde gravado sem concluir o fim | O recorde entra no commit do fim da partida e é idempotente por `runId`. | `RunPersistence.test.ts` › *records a run once…*; `RunSceneFlows.test.ts` › *a run end that fails records nothing…* |
| F6 · bigorna em combate | `claimItemChoice` exige preparação; botão e diálogo indisponíveis em combate. | `RunSceneFlows.test.ts` › *refuses the special item choice during combat…* |
| F7 · interface com oferta descartada | A progressão avisa (`choice-offers-expired`) quando descarta as ofertas; os modais fecham e somem com a oferta, também quando a cena a recusa por não existir mais. | `RunSceneFlows.test.ts` › *offers the player skipped* |

## Revisão, rodada 2 (achados F1, F8 e F9)

| Achado | Correção | Teste |
| --- | --- | --- |
| F1 · gravação posterior cobra compra não salva | Um commit que falha ao gravar fica retido e entra inteiro no próximo commit; um save menor nunca vai sozinho. | `RunPersistence.test.ts` › *retries a transition that could not be saved…*; `RunSceneFlows.test.ts` › compra com journal cheio seguida de escolha de augment (recarga = antes das duas; com espaço = as duas) |
| F8 · entrada nula no histórico | `readRecords` filtra entradas que não são recordes. | `RunPersistence.test.ts` › *reads only the valid entries of the history*; `RunSceneFlows.test.ts` › *the last defeat with an invalid entry in the history…* |
| F9 · Nova Partida descarta recorde no journal | `MainMenu.clearSavedRun` usa `RunPersistence.clearRun`, que grava o histórico pendente antes de apagar a run (ou o mantém no journal). | `RunPersistence.test.ts` › *a new game keeps the history…*, *…can't save the pending history…*; `RunSceneFlows.test.ts` › *a new game from the main menu keeps a finished run…* |

Mutação: sem retenção, sem filtro do histórico e sem preservar o histórico pendente, os casos acima ficam vermelhos.

## Revisão, rodada 3 (achado F10)

| Achado | Correção | Teste |
| --- | --- | --- |
| F10 · reinício da cena grava parte de compra descartada | `loadRun` chama `RunPersistence.discardPending` antes de `recover`: gravações retidas da run substituída são descartadas e só o journal durável é recuperado. | `RunPersistence.test.ts` › *drops the writes kept for a replaced state…*; `RunSceneFlows.test.ts` › *a scene restart drops the unsaved purchase…* (compra com journal cheio, reinício da mesma instância, save só de progresso, recarga) |

Mutação: sem a chamada a `discardPending` em `loadRun`, o caso de cena fica vermelho.

## Prova por mutação

Cada guarda foi removida, o caso rodou isolado, ficou vermelho e a guarda foi restaurada:

- token da resolução em `RoundFlow.resolve` → `RoundFlow.test.ts` vermelho;
- descarte dos pedidos quando o lote falha (`RunPersistence.batch` gravando em vez de descartar) → `RunPersistence.test.ts` e `RunSceneFlows.test.ts` vermelhos;
- janela de hidratação do board em `Game.loadPlayerCharacters` → todos os casos de `RunSceneFlows.test.ts` vermelhos;
- resolução pendente em `RoundFlow.canPrepare` → `RoundFlow.test.ts` e `RunSceneFlows.test.ts` vermelhos;
- guarda de preparação em `Game.claimItemChoice` → `RunSceneFlows.test.ts` vermelho;
- journal do commit (gravando as chaves direto) → `RunPersistence.test.ts` e `RunSceneFlows.test.ts` vermelhos;
- fusão consumindo cada doador no próprio tween → `RunSceneFlows.test.ts` vermelho.

## Conferência manual pendente

No navegador: carregar um save real anterior, comprar, trocar, fundir e vencer/perder rodadas recarregando a página entre os passos; conferir que a loja, o reroll, a venda pelo bench, o botão de augment e o da bigorna ficam desabilitados durante o combate, e que uma oferta ignorada some depois de vencer o andar.
