# Game Scene

`disposeRoundResources()` destrói as poças de `perRoundFx`, interrompendo qualquer formação pendente, e chama `ParticleBurstPool.hideImpacts()`. Partículas físicas tornam-se transparentes até expirar para preservar a capacidade ocupada e os sorteios da próxima rodada. O encerramento da cena descarta o pool.

`Game` seleciona a [arena](game-arena.md), constrói mundo e colliders a partir de `ArenaGeometry` e reenquadra câmera e HUD quando o espaço da loja muda.

## Features

### Application Entry Flow
Em **Jogar → Torre Infinita** o menu mantém o tamanho escolhido enquanto o jogador navega entre os modos e as arenas. Clicar na arena ou em **Continuar** transmite `RunLaunch` por `App`, `PhaserGame` e `StartGame` à instância da cena. O menu mostra `load-progress` e aguarda `game-ready` com a `Ui` já montada.

`Game.create` consome a intenção uma vez e resolve a geometria antes da grade e da hidratação. Reinícios da cena seguem a retomada. A primeira preparação substitui a partida anterior em lote e preserva o histórico.

O menu in-game pode emitir `quit-to-menu` pelo `EventBus`. Antes de sair, a cena salva o progresso atual e, quando está em `idle`, também persiste a composição atual do jogador. Ao voltar para o menu principal, o React desmonta a instância Phaser; ao continuar, uma nova instância é criada e a cena carrega o estado local existente.

Componentes de UI que precisam de estado da cena atual devem receber a instância ativa de `Game` em vez de solicitar dados por eventos globais genéricos. O `Recount`, por exemplo, assina diretamente o `DamageChart` da `playerTeam` atual (via `useSceneStore`, que troca de store em `game-ready`) para evitar que listeners de cenas destruídas respondam após sair e entrar novamente no jogo. Ver `ui-recount.md`.

### State And Round Lifecycle
A cena transita entre dois estados globais (`GameState`): `idle` e `fighting`. No estado `idle`, o jogador prepara a equipe e itens. O ciclo da rodada é do controlador sem Phaser `RoundFlow` (ver `game-run-flow.md`); a cena só implementa a porta dele (estado, timer, velocidade, HUD, reset dos times, adiamento por timer da cena). `startRound` delega a `RoundFlow.start`, que só inicia a partir de `idle`, prepara os times e zera o medidor (`damageChart.reset()`) antes de entrar em `fighting`.
O término de um round utiliza `endRoundSoon` (`RoundFlow.requestEnd`), que sai de `fighting` na hora e defere a resolução de vitória ou derrota para evitar inconsistências durante a iteração de update de atores. A resolução diferida acontece uma única vez por batalha e publica primeiro os totais finais do Recount (`damageChart.flush()`), já com tudo o que a ação letal registrou ao retornar; o game over não zera o medidor. Um reset de andar, uma nova run ou um reinício da cena descartam uma resolução ainda pendente.

### Battle Ending Cleanup
Todo encerramento de batalha passa por `disposeRoundResources`, chamado por `clearFloor` e `resetFloor`: vitória, derrota, fim de partida, reinício pelo menu de debug e reconstrução do soak. Ele é idempotente e, nessa ordem, expira os status effects de todas as criaturas dos dois times (invocações incluídas, vivas ou mortas), cancela os timers de combate da rodada e destrói `projectiles` e `perRoundFx`. Em `clearFloor` os status expiram antes de os inimigos serem destruídos, e os grupos são varridos depois, pegando FX criados pela própria destruição. Na derrota, poças de sangue e gráficos da rodada perdida também somem.

Callbacks de combate com atraso usam `scheduleRoundCall`, que registra o timer no `Lifetime` da rodada: qualquer encerramento o cancela, então ele nunca dispara entre batalhas nem na seguinte. Efeitos que têm ciclo de vida próprio (`Lifetime`, `FxLifecycle`, projéteis) e timers puramente visuais e curtos continuam com o próprio cleanup. No `SHUTDOWN` da cena só timers e status da rodada são encerrados; os objetos de exibição vão junto com a cena. Como o `UpdateList` do Phaser escuta o `SHUTDOWN` desde o boot, ele destrói os grupos (e, pelo `destroy` das criaturas, os status delas) antes do cleanup da cena; por isso a varredura de criaturas ignora grupos já destruídos em vez de ler a lista de membros deles.

O tempo esgotado não encerra a batalha: ele só acelera o jogo, e a batalha termina depois por vitória ou derrota, passando pelo mesmo caminho.

### Battle Time And Overtime
Cada batalha possui um tempo limite de combate ativo gerenciado por `BattleTimer`. A cena alimenta o cronometro apenas enquanto o estado e `fighting`; pausar o jogo ou entrar em `idle` interrompe a contagem.

Quando o tempo acaba, o combate continua, mas a cena aplica um multiplicador de velocidade maior via `setGameSpeed`, acelerando fisica, animacoes, tweens e timers para encurtar batalhas arrastadas. A cena nao encerra a batalha sozinha ao estourar o tempo.

A velocidade efetiva combina a velocidade manual de debug (`setManualGameSpeed`) com o multiplicador de overtime, de modo que a aceleracao automatica nunca sobrescreve a escolha manual. Ao encerrar a batalha, a cena captura se a vitoria aconteceu dentro do tempo antes de sair de `fighting`, volta a velocidade normal e reinicia o cronometro.

A leitura do cronometro e desenhada pela propria cena Phaser: o HUD acompanha o estado do `BattleTimer` e projeta o tempo restante ou o multiplicador de overtime em um texto, sem overlay React e sem emissao de eventos por segundo. O cronometro e um estado transitorio: nao entra na persistencia local.

O HUD e criado junto do controlador, atualizado durante o combate, ocultado fora dele e destruido no cleanup da cena. A cena nao recria o HUD a cada round.

O cronometro conta tempo real de combate: recebe o delta do quadro sem a escala de velocidade, de modo que a velocidade manual de debug nao antecipa o overtime.

### Combat Clock
A cena e dona de um `CombatClock` (Phaser-free, em `src/game/systems/CombatClock.ts`), a unica fonte de tempo simulado das regras por quadro. No inicio de cada quadro, em `PRE_UPDATE`, a cena avanca o relogio com o mesmo delta suavizado que o Phaser entrega aos proprios sistemas, multiplicado pela velocidade efetiva. O relogio nao aplica limite proprio ao delta, para nao se separar dos timers e da fisica.

`setGameSpeed` continua escalando timers da cena, fisica Arcade, tweens, animacoes e emissores de particulas pelo Phaser, e repassa a mesma velocidade ao relogio. A troca vale a partir do quadro seguinte para todos esses sistemas. Nada e escalado duas vezes: o que o Phaser ja escala continua com ele, e as regras que integram tempo por conta propria leem o relogio em vez do delta bruto.

Leem o relogio: `CreatureGroup.preUpdate`, que repassa o tempo e o delta simulados a todas as criaturas e minions (regeneracao de recursos, status effects, canalizacoes e overrides de `update`), e os ouvintes de `update` de habilidades e efeitos, que ignoram o delta do Phaser e usam `combatDelta`/`combatNow`. Recargas e progressos medidos por instante usam `combatNow`, nunca `scene.time.now`, que e o relogio real do loop e continua andando durante a pausa.

Ao trocar a velocidade, a fracao de passo pendente da fisica Arcade (guardada em tempo real) e convertida para manter o mesmo tempo simulado (`applyPhysicsTimeScale`, em `src/game/systems/PhysicsSpeedTransition.ts`); sem isso, o tempo ja contado pelo relogio na velocidade antiga seria reexecutado na nova e os corpos se adiantariam. `setGameSpeed` nao toca a fisica na hora: guarda a nova escala e a cena a aplica, junto com a conversao, no `PRE_UPDATE` do quadro seguinte, a mesma fronteira em que o relogio de combate passa a usar a nova velocidade. Assim uma troca disparada dentro de `World.update` (por exemplo, um golpe letal em colisao que encerra a batalha e restaura a velocidade manual) nao altera o acumulador que o Arcade ainda esta consumindo com o passo que ja leu.

Com o jogo pausado nao ha quadro, entao o relogio nao avanca e nenhuma recarga, pulso ou expiracao consome tempo. O gerenciador de tweens mede o proprio tempo pelo relogio de parede; a cena escuta a retomada do jogo e a volta da aba (`TweenClockResync`, em `src/game/systems/Performance/`) e, ao retomar, desloca as referencias de tempo dele pelo intervalo suspenso, para que um tween de combate (como um dash que aplica dano ao terminar) nao consuma a pausa. A escala de velocidade dos tweens nao e tocada. O relogio e reiniciado ao recriar a cena e seu ouvinte e removido no shutdown ou destroy da cena, nao em `disposeSceneBindings`, porque as criaturas ainda atualizam ate a cena sair.

### Fast Victory Reward
Vencer antes do tempo concede um bonus de ouro sobre a recompensa normal do floor. O calculo fica em helpers puros (`floorReward`), e `PlayerTeam.grantFloorReward` recebe se a vitoria foi rapida. Vidas extras de floors de boss, loot e a consolacao de derrota nao sao afetados pelo bonus.

Quando a cena carrega personagens do jogador e nao existe composicao salva, ela cria um personagem jogavel aleatorio diretamente no board pelo fluxo normal do `PlayerTeam`.

Durante a hidratacao de uma run salva, a cena bloqueia persistencia intermediaria. Personagens, niveis, posicoes e itens devem ser restaurados antes que qualquer efeito de equipamento ou reset possa regravar o save.

### Floor Progression And Encounters
O jogo avança progressivamente através do `floor`. Floor, ouro, vidas, andares de escolha já resgatados e as escolhas oferecidas pertencem ao `RunProgression` (ver `game-run-flow.md`); `floor`, `playerGold`, `playerLives` e `claimedItemChoiceFloors` da cena são acessores sobre ele. `onFloorDefeated` aplica a vitória num lote de persistência: recompensa (ouro, vidas de andar de boss, loja nova), loot, próximo andar (`clearFloor` + `buildFloor`) e uma gravação. `onPlayerDefeated` tira uma vida e, conforme o caso, concede a consolação e repete o andar ou encerra a run.
Os inimigos são populados a partir de `generateEncounter`. Augments são oferecidos ao jogador em andares de augment (`handleAugmentsFloor`), itens especiais/bigornas em andares de escolha de item (`handleArtifactsFloor`) e inimigos recebem augments periodicamente (`handleEnemiesAugments`); quais andares são esses é regra pura do `RunProgression`.

A cena guarda a oferta mostrada ao jogador. `chooseAugment` só aceita, durante a preparação, um augment da oferta atual, uma vez. `claimItemChoice` só aceita um item oferecido no andar ainda não resgatado: cria o item, coloca na bolsa e marca o andar como resgatado numa gravação. Os modais React apenas enviam a escolha. Ao continuar uma run, andares já resgatados não reabrem a escolha.

O tamanho permitido do board do jogador nao progride pelo `floor`; a cena expoe esse valor como regra derivada do `PlayerTeam` atual.

### UI Drag Bridge
A integração entre o canvas do Phaser e as interfaces overlay React ocorre ouvindo intenções do `EventBus`.
Ao receber eventos como `ui-drag-start`, a cena gera uma representação visual (ghost) a partir do DTO guardado no bench (sem itens) e ativa o modo de drop no grid. Um novo início descarta o ghost anterior, e falha ao montar o ghost o destrói sem deixar sprite parcial. `ui-drag-end` traz `cancelled` quando o gesto não foi uma soltura voluntária (`pointercancel`, `touchcancel`, perda de foco); `PlayerTeam.settleBenchGhost` trata o cancelamento antes de avaliar qualquer destino e só descarta o ghost, sem vender, entrar ou trocar. Numa soltura voluntária, vende a entrada do bench quando o drop é no Shopkeeper; fora de `idle`, se o DTO saiu do bench ou se `Grid.planCharacterDrop` recusar o drop (célula proibida, board cheio considerando a composição resultante), o ghost é descartado sem mudar o board. Caso contrário a entrada passa por `PlayerTeam.enterFromBench`, que troca com o ocupante como uma operação só e só então remove o DTO do bench. `Grid.snapCharacter` atende apenas arrastes dentro do board.

Ao mudar para `fighting`, `changeState` chama `cancelPendingDrags` antes de trocar o estado: nenhum gesto iniciado na preparação pode ser concluído em combate. A gaveta decide entre `bench-drop` e `bench-cancel` por `benchBridgeEvent`: só uma soltura real dentro da gaveta guarda; um gesto cancelado sempre vira `bench-cancel`. O `bench-drop` da gaveta do bench usa a unidade viva e o caminho único `onBenchDrop` → `PlayerTeam.benchCharacter`; o DTO enviado pelo React é ignorado. Se o benching for recusado, a unidade volta a ficar visível e com corpo, como num cancelamento.

A bolsa nao usa bridge de DOM: `InventoryBag` vive dentro da cena, nasce em um canto aleatorio do mapa, pode ser arrastada e abre um painel Phaser com divisores e slots. Arrastar um item do painel reaproveita o drag nativo do `Item` para equipar na criatura sob o ponteiro, e o painel tem prioridade sobre o board enquanto o ponteiro esta sobre ele.

### Persistence
O estado global da run (ouro, andar, vidas, augments ativos, itens disponíveis) é mantido sincronizado com `localStorage` através das funções `saveProgress` e `loadProgress`. O histórico de runs é registrado em `saveRecord`. Toda escrita das chaves da run passa pelo `RunPersistence` (ver `game-run-flow.md`): `saveProgress` e `savePlayerCharacters` são pedidos, gravados na hora fora de um lote e uma vez por chave no fim de um lote. Vitória, derrota, fim de partida, escolhas, compra, venda, troca e fusão rodam em lote; se o lote falha, nada é gravado.

`create` carrega a run em `loadRun`, um lote com janela de hidratação: bench, loja e progresso (nessa ordem), depois o board. Durante a hidratação só os reparos dos dados carregados são gravados, uma vez, no fim; um save sem nada para reparar não é regravado. `loadProgress` passa o conteúdo por `sanitizeProgress`: campos inválidos voltam ao valor de run nova e só o item ou augment que não existe mais sai. Uma chave ilegível não apaga as outras.

Itens temporarios ou efeitos de hidratacao nao fazem parte da persistencia permanente da run.

Ao hidratar personagens, `loadPlayerCharacters` sanitiza os DTOs salvos (`items` ausente vira lista vazia e só o item que não existe mais sai, sem descartar a unidade), descarta unidades que falharem ao carregar (sem sprite parcial), troca o id de unidades repetidas mantendo as duas, normaliza posicoes salvas invalidas ou repetidas (inclusive as posições em pixels de saves antigos), remove do bench ids que ja estao no board e grava o board uma vez quando houve reparo. Um board vazio recebe a primeira unidade aleatória fora da hidratação, para ela ser posicionada e gravada.

Os itens guardados pertencem a bolsa (`ItemInventory`) e sao persistidos por `progress.availableItems` como a lista de chaves na ordem exibida. O icone da bolsa e fixo no canto superior direito do mapa, sem posicao persistida; chaves de posicao de saves antigos sao ignoradas.

### Performance Monitor And Soak Session
The scene installs the physics timing dispatcher at the start of `create` and owns the debug `PerformanceMonitor` and `SoakRunner` (see `game-performance-monitor.md`). Round resolution emits the scene event `round-resolved` with the outcome as soon as it is decided, before rewards or penalties change the floor. While `soakSession` or the debug `crowdSession` is set (`isDebugSessionActive`), loot, milestone prompts, enemy augments and run records are skipped and Space does not start rounds; the soak helpers rebuild the base floor, refill lives and force a round outcome through the normal death path. Run saves go through the suspendable run storage writer. The scene also owns `CrowdScenario` and `movementStrategy` (`indexed` outside the crowd scenario, reset with the runtime run state).

### Movement
The scene owns `combatProximity` (see `game-movement.md`), created at the start of `create` and cleared on every `changeState`, on `clearFloor` and in `disposeSceneBindings`. `forEachCombatant` visits both teams and their minions without building arrays. `configurePhysics` registers no team-vs-team overlaps and puts both teams and both minion groups against the arena walls.

### Frame Pacing And Per-Change UI
Rendering follows the display (requestAnimationFrame) with no frame limiter; the loop settings come only from `FramePacing` (see `game-performance-monitor.md`). Right after the physics timing dispatcher, `create` installs a `PhysicsRateController` that matches the Arcade fixed step to the measured display rate. It listens on the game emitter, so it is removed on the scene's SHUTDOWN/DESTROY; the refresh rate estimator is a scene instance field, so a restarted scene starts at the rate already measured. `create` also installs `TweenClockResync`, so a menu pause or a hidden tab does not fast-forward tweens on return.

The board counter refresh is a `CharacterCountRefresh` (starts stale; `flush` applies once per change); `resetRuntimeRunState` replaces it so a restarted scene shows the reloaded board on its first frame.

The board counter is not rebuilt every frame. Every change that can alter it calls `invalidateCharacterCount` (units entering or leaving the player team through `add`/`remove`/`clear`/`reset`, benching, the bench ghost entering, level ups, `changeState`, hiding the drop overlay, the first character and `create`), and `update` refreshes it once through `flushCharacterCount`. `Grid.updateCharacterCount` derives the view with the pure `characterCountView` and `CharacterCountLabel` only touches the Phaser text when the text, colour or visibility changed (`Text.setColor` re-uploads the texture). Creature bars and badges (`UiElement`) keep the last applied position and only move their children when the target moved or after `invalidatePosition`/`setOffset`/`reset`.

Because a scene restart reuses the same instance, `create` first resets runtime run state (state, floor, gold, lives, inventory, claimed item floors and offered choices through `RunProgression.startNewRun`, a pending round resolution through `RoundFlow.abandonPending`, the hydration flag) to the defaults and re-enables run writes before loading the run, and publishes the loaded progress at the end so overlay components that stayed mounted show the rehydrated values.

### Graphics Quality
`create` builds the `GraphicsQualityController` and the shared `ParticleBurstPool` right after the camera, before any visual object, and connects `ArenaRig`, the tavern/shopkeeper glows and the particle pool once they exist; it then emits the preset state to the overlay. A preset switch re-applies the profile in place to those consumers and to every creature of both teams (see `game-graphics-quality.md`). The scene never disables its lights manager. `disposeSceneBindings` disposes the rig (atmosphere and generated background), the particle pool and the controller.

### Cleanup
Para suportar restart da cena ou recarregamentos limpos, a cena desregistra seus listeners de teclado e `EventBus` respondendo ao evento `Phaser.Scenes.Events.SHUTDOWN`.

Listeners globais do `EventBus` registrados pela cena devem passar por `disposeSceneBindings`, um cleanup explícito e idempotente. O menu in-game chama esse cleanup antes de voltar ao menu principal, e a própria cena também o executa em `SHUTDOWN`/`DESTROY`, o que vier primeiro: as duas inscrições ficam num mesmo `Lifetime` e saem juntas, para que um reinício da cena não deixe a inscrição não usada para trás nem empilhe outra a cada `create`. Bridges de drag/drop e sistemas auxiliares como Shopkeeper/Tavern não devem depender apenas da destruição implícita de objetos Phaser para remover listeners globais.

## Fixes
