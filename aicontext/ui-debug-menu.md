# UI Debug Menu

`DebugMenuPanel` compartilha o botão de código, o painel e a versão. `DebugItems` recebe a ação de criação e, na Aventura, a lista de chaves permitidas. A Torre mantém `game.spawnItem` e as ferramentas de desempenho. `AdventureDebugMenu` usa o painel confirmado pela economia e a mochila pessoal. O reinício segue as permissões e a confirmação da expedição. Veja [combate e debug da Aventura](game-adventure-combat.md).

### Rodolfo — Fate Sorcery

Durante a preparação, escolha **Alvo único** ou **Grupo** e uma ação. `Game.previewFate` abre uma sessão temporária de `ArenaDebugSession`. `RodolfoFxScenario` posiciona combatentes reais e controla apenas a rolagem da instância de demonstração. No básico a mana fica bloqueada. Nas demais ações a regeneração e o consumo acionam a conjuração; a sequência repete os resultados na ordem de `RODOLFO_OUTCOMES`. É possível mudar a velocidade e repetir a cena pelo menu. **Encerrar demonstração** reinicia a cena com a partida, as escolhas pendentes, a velocidade e o estado do gerador anteriores.

`DebugArena` envia tamanho, tema e seed para `Game.applyArena` e mostra limites, ocupação, zonas e erros da transição. Mantendo o tamanho, a cena delega a `applyArenaTheme` sem reiniciar a partida. O confronto de demonstração sempre reconstrói a preparação. [Roteiro de experimentação](../docs/arenas.md).

## Features

### Version Display
The debug menu surfaces the application version so a running build can be identified during playtesting. The value comes from the version field declared in the package manifest and is embedded into the bundle for both development and production builds.

The label shown in the interface is derived from that manifest field through a small pure helper shared with the menu component, so the displayed number always tracks the current package version instead of a copy kept inside the interface code. This version identifies the shipped front end and is unrelated to the saved-run version field persisted with local progress.

The version line is informational only. It adds no state, events, or persistence to the menu and stays inside the existing debug panel with the other development controls.

### Performance Monitor
The menu has a switch that enables or disables the scene's performance monitor. It is off by default and is not persisted; it is disabled while a soak script runs. When a soak report exists in memory, the menu also offers to download it. While a soak runs, the run commands (reset game and round, speed, floor, gold, characters, items) are locked in a disabled group, because they would invalidate the soak's rounds; the soak is cancelled from its panel. The menu popper sits above the floating panel so the switch stays reachable when they overlap.

The readout lives in `PerformancePanel`, mounted by `Ui` outside the menu popper so it stays visible with the menu closed. It renders nothing while the monitor is off. Only the panel receives pointer events, so the canvas around it keeps drag and drop. It shows frame, phase, scene and memory groups, labels unavailable values as such and estimated ones with a marker, and holds the soak controls (rounds, start, cancel and reload, export report).

React reads the monitor, the soak runner and the last report through `useSyncExternalStore`. Because a scene restart creates new stores on the same Game instance, the subscription follows `game-ready` to move to the current stores, and removes both subscriptions on cleanup. Formatting is a pure helper (`performanceFormat`); all measurement and soak rules stay in `src/game`.

### Debug Controls
The menu keeps its existing development controls for resetting the run, resetting the round, and adjusting speed, floor, gold, characters, and items. Opening and closing the panel through the icon button and click-away behavior is unchanged.
