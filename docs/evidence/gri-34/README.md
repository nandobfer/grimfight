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

## Prova por mutação

Cada guarda foi removida, o caso rodou isolado, ficou vermelho e a guarda foi restaurada:

- token da resolução em `RoundFlow.resolve` → `RoundFlow.test.ts` vermelho;
- descarte dos pedidos quando o lote falha (`RunPersistence.batch` gravando em vez de descartar) → `RunPersistence.test.ts` e `RunSceneFlows.test.ts` vermelhos;
- janela de hidratação do board em `Game.loadPlayerCharacters` → todos os casos de `RunSceneFlows.test.ts` vermelhos.

## Conferência manual pendente

No navegador: carregar um save real anterior, comprar, trocar, fundir e vencer/perder rodadas recarregando a página entre os passos; conferir que a loja, o reroll, a venda pelo bench e o botão de augment ficam desabilitados durante o combate.
