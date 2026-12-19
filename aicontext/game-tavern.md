# Game Tavern

## Features

### Tavern
`ArenaEstablishment` mantém o alvo fixo sobre a entrada enquanto a placa oscila e realça o destino durante o arraste. Apenas um toque iniciado na taverna pode alternar o painel.

`Tavern` é o objeto Phaser que representa armazenamento de personagens no bench. Ele se conecta ao `Bench`, mostra feedback visual de hover e drag, renderiza label de drop e emite intenção para abrir o bench.

A tavern escuta `bench-character-tavern` via `EventBus` e entrega o personagem a `PlayerTeam.benchCharacter`, o caminho único de guardar: os itens permanentes voltam à bolsa uma vez e o bench recebe um DTO sem itens. Se o time recusar (fora de `idle`, unidade em merge ou fora do time), nada muda e o personagem volta à célula confirmada. No destroy, remove a subscription do EventBus e todos os listeners próprios.

### Bench Integration
O fluxo da tavern move personagens do board para o bench apenas em resposta a intenção de drag/drop. Persistência e merge de bench permanecem no sistema `Bench`.

## Fixes
