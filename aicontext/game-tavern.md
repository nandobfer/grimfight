# Game Tavern

## Features

### Tavern

O piso da reserva aberta recebe unidades do campo e compras mesmo nos intervalos entre figuras. A região permanece separada das placas de navegação. Uma cópia arrastada até o piso comercial disponível ou a fachada do mercador é vendida pelo ID selecionado.
`ArenaEstablishment` mantém o alvo fixo sobre a entrada enquanto a placa oscila e realça o destino durante o arraste. A reserva aparece por padrão. Toque na porta para recolher o grupo e use as placas, a roda do mouse ou o arraste do piso livre para navegar entre grupos.

`Tavern` é o objeto Phaser que representa armazenamento de personagens no bench. Ele se conecta ao `Bench`, mostra feedback visual de hover e drag, renderiza label de drop e emite intenção para abrir o bench.

A tavern escuta `bench-character-tavern` via `EventBus` e entrega o personagem a `PlayerTeam.benchCharacter`, o caminho único de guardar: os itens permanentes voltam à bolsa uma vez e o bench recebe um DTO sem itens. Se o time recusar (fora de `idle`, unidade em merge ou fora do time), nada muda e o personagem volta à célula confirmada. No destroy, remove a subscription do EventBus e todos os listeners próprios.

### Bench Integration
`toggle-bench` alterna a reserva Phaser. `groupsOf` preserva a ordem entre cópias do mesmo nível e destaca a selecionada por ID ou a de maior nível. A ficha já abre com a lista de cópias. A figura do grupo e a alça na ficha usam o mesmo controlador de arraste.

O fluxo da tavern move personagens do board para o bench apenas em resposta a intenção de drag/drop. Persistência e merge de bench permanecem no sistema `Bench`.

## Fixes
