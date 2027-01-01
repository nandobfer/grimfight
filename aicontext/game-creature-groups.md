# Game Creature Groups

`PlayerTeam.maxBoardWith` considera a composição resultante e a política da [arena](game-arena.md). `EnemyTeam` aplica um plano completo de células exclusivas antes de sincronizar itens.

Na Torre Infinita todos os tamanhos usam a política por nível do Clássico. Apenas personagens posicionados participam. Os limites fixos das arenas maiores pertencem aos testes temporários de debug.

## Features

### CreatureGroup
`CreatureGroup` é a base de grupos de combatentes. Ele gerencia criaturas principais, minions opcionais, augments e auras compartilhadas.

`getChildren` pode incluir minions e filtrar apenas criaturas ativas. `add` vincula a criatura ao grupo como seu time e, em seguida, chama `onPlacementChange` para que sistemas dependentes de posição (como a aura de Lalatina) sincronizem assim que a unidade entra no time. `removeAura` limpa a aura em todos os filhos, inclusive inativos, antes de removê-la. `reset` reseta criaturas, recalcula stats do grupo e limpa minions para evitar sobras entre rounds.

`clear` destrói UI de criaturas e sprites de itens antes de limpar o grupo. O grupo também oferece busca por posição, busca por célula, verificação de wipe e seleção do aliado com menor fração de vida.

Ao receber augment, o grupo registra o floor atual, adiciona o augment, aplica feedback visual nas criaturas, reseta o time e salva progresso. Auras são removidas com cleanup aplicado em criaturas ativas antes de sair do set do grupo.

### PlayerTeam
`PlayerTeam` é o grupo do jogador. Ele estende `CreatureGroup` e mantém `DamageChart`, `Bench`, `CharacterStore` e traits ativas. Construir o time não lê o save: a cena carrega bench e loja em `Game.loadRun`.

Ao adicionar personagem, o time mantém a célula confirmada (`boardX`/`boardY`) apenas quando ela está numa linha permitida do jogador e livre; senão usa a próxima célula livre na ordem de `playerCellOrder` (linha de trás primeiro, colunas a partir do centro). Sem célula livre, `add` lança erro para que quem chamou desfaça a operação. Depois tenta merge, reseta estado, salva personagens e emite o array atualizado para a UI. Durante a hidratação do save, `add` só guarda as coordenadas salvas; a correção acontece de uma vez em `normalizeBoardPlacements`.

Toda regra de célula vive no helper puro `BoardPlacement` (sem Phaser): geometria, célula permitida, célula confirmada, ordem de células livres, `normalizePlacements` e `planDrop`. `placeAt` é o único ponto que atualiza juntos coordenadas confirmadas, sprite e corpo. `normalizeBoardPlacements` roda em todo `reset`: mantém a primeira unidade válida de cada célula e realoca quem está fora do grid, em linha inimiga ou dividindo célula, devolvendo se alguma posição confirmada mudou.

`benchCharacter(character)` é o único caminho de guardar uma unidade do board (Tavern, reserva Phaser e drop vindo do bench sobre célula ocupada). Só funciona em `idle`, para unidades do time fora de merge e com bench disponível: devolve à bolsa cada item permanente uma única vez, grava um DTO sem itens e sem posição, destrói a unidade, recalcula traits, salva o board e o progresso (a bolsa com os itens devolvidos) e só então adiciona o DTO ao bench. `discardCharacter` desfaz unidades parciais (falha de carga, de invocação ou fantasma de drag) via `Character.discard`, destruindo sprite, corpo, UI e sprites de itens criados, e restaura o time se a unidade chegou a entrar. Quem cria a instância é dono da limpeza: `hydrateOrDiscard` (`CharacterHydration`) envolve `loadFromDto` e descarta a unidade antes de repassar o erro, e é usado por `CharacterRegistry.load`, pelo fantasma do bench e pela hidratação do save.

`enterFromBench(character, ponto, ocupante?)` confirma uma unidade vinda do bench como uma operação só. O ocupante é apenas desligado do grupo, com os itens ainda equipados, até a nova unidade entrar; se a entrada falhar, o vínculo original do ocupante é restaurado diretamente no grupo (sem repetir o fluxo de adição, merge e persistência que falhou), a nova unidade é descartada, o board restaurado é salvo e o bench não muda. Só no sucesso o DTO da nova unidade sai do bench e o ocupante passa pelo mesmo corpo de `benchCharacter`. Guardar e trocar rodam num lote de persistência: board, bench, loja e progresso são gravados uma vez cada, com o estado final. `maxBoardWith` calcula o limite do board da composição resultante (somando e/ou retirando uma unidade), usado para recusar trocas que reduziriam o limite abaixo da quantidade em campo.

Merges só acontecem fora de `fighting`. O fluxo escolhe um keeper, consome donors com animação, move itens dos donors para o board, sobe o nível do keeper, recalcula traits, refresca stats, salva e emite estado. Os tweens são só visuais: a devolução dos itens dos donors, a destruição deles e a evolução do keeper acontecem juntas, num único lote no fim da animação. Até lá os donors ficam no time (esmaecidos e em `merging`) e o save guarda as três cópias; a cena não inicia luta enquanto uma fusão anima. Enquanto a animação corre, keeper e donors ficam marcados com `merging`: não entram em outra busca de merge, não podem ser arrastados, guardados nem vendidos.

O time salva personagens por DTO, remove personagens inválidos do board, controla benching, calcula se o board está cheio, emite augments e recalcula traits a partir de personagens únicos via `TraitsRegistry`.

O limite de personagens no board e derivado do maior nivel entre os personagens atualmente posicionados, respeitando limites absolutos definidos em helper puro para permitir cobertura de teste sem carregar Phaser.

Recompensas de vitória e consolação delegam ganho de gold à cena e renovam a loja, sem fixar fórmulas no contexto. A recompensa de vitória considera se a batalha terminou dentro do tempo limite, concedendo um bônus de gold calculado em helper puro (`floorReward`); as vidas extras de andar de chefe e o gold de consolação também saem desse helper. A progressão (`RunProgression`) chama essas recompensas uma vez por transição.

As guardas de preparação do time, do bench e da loja usam `isPreparing` (ver `game-run-flow.md`): além de `fighting`, recusam a ação enquanto o fim da última luta espera a resolução.

`addAugment` é recusado fora da preparação, porque aplicar um augment reseta o time; a escolha do jogador passa por `Game.chooseAugment`, que valida a oferta do andar.

### EnemyTeam
`EnemyTeam` é o grupo de monstros do encounter atual. Ele especializa `CreatureGroup` para retornar filhos como monstros.

Ao resetar, executa o reset base, reposiciona monstros no tabuleiro conforme `preferredPosition` e reposiciona itens equipados. O posicionamento separa front, middle e back e evita mover monstros para linhas do jogador.

Ao receber augment, aplica o fluxo base, chama `onPick` no time inimigo e emite eventos específicos para a UI de augments inimigos.

### Character
`Character` é a base de personagens jogáveis. Ele estende `Creature`, adiciona badge de nível, DTO de persistência, drag and drop, integração com `EventBus`, bench, shopkeeper, tavern e persistência local.

`refreshStats` protege contra reentrada, reseta a criatura e reaplica itens, traits, augments e auras na ordem própria dos personagens. `loadFromDto` restaura nível, posição, crit multiplier e itens pelo registry de itens, depois reaplica comportamento dependente de posicionamento.

Drag and drop só deve operar no estado `idle`. O personagem mostra overlays e feedback de shopkeeper/tavern, emite eventos para o overlay React, usa `AbortController` para listeners globais de pointer e limpa esses listeners no fim do drag e no destroy.

`getDto` centraliza o formato salvo do personagem e grava a posição confirmada (`boardX`/`boardY`), nunca a posição viva do sprite (ponteiro durante o drag ou posição de combate). Equipar e desequipar itens atualiza itens disponíveis na cena e só persiste personagens e progresso quando a unidade já pertence ao time (`isTeamMember`): unidades em construção (invocação, fantasma do bench) não salvam nada. `onBenchDrop` delega para `PlayerTeam.benchCharacter`.

O estado do drag fica em `DragSession` (sem Phaser): só existe drag iniciado em `idle`; depois de cancelado ou encerrado, eventos tardios de movimento ou `dragend` não fazem nada. Um cancelamento sempre limpa o feedback do drag, mas só devolve a unidade à célula durante a preparação; em combate a posição pertence ao round. Ao entrar em `fighting`, a cena chama um único ponto, `Game.cancelPendingDrags`, que cancela os drags de todas as unidades do board (`PlayerTeam.cancelDrags`), descarta o fantasma do bench e limpa o feedback, antes de mudar o estado. O fim do drag distingue soltura de cancelamento (`DragEnd`): `pointercancel`, `touchcancel`, perda de foco da janela e aba oculta são cancelamentos, enviados ao overlay no payload de `ph-drag-end`, e nunca guardam, encaixam ou movem itens; a unidade volta à célula confirmada. No fim do drag, o personagem sempre restaura o visual (itens visíveis, overlays, brilhos, listeners globais e profundidade). Fora de `idle` não confirma nada. Venda ou envio à Tavern recusados devolvem a unidade à célula confirmada; enquanto o ponteiro está sobre a reserva Phaser a unidade não encaixa no grid. Drop inválido volta para a célula confirmada. `clearMouseEvents` também remove `dragstart`/`dragend`, e o brilho e o cleanup de destroy são registrados uma única vez, então `resetMouseEvents` não duplica handlers.

### Bench
`Bench` mantém DTOs de personagens fora do board e persiste esse estado em `localStorage`.

DTOs do bench nunca carregam equipamento (`BenchDto.toBenchDto`). `save`, `load`, `clear` e `emit` mantêm armazenamento local e UI sincronizados; `save` passa pelo escritor único da run (`RunPersistence`, ver `game-run-flow.md`), então dentro de uma transição o bench é gravado uma vez, já no estado final. O construtor não carrega nada: a cena chama `load` junto com o resto da run, dentro da janela de hidratação. `load` passa o conteúdo salvo por `sanitizeBenchDtos`: descarta entradas malformadas, ids repetidos e unidades que não existem mais no registry, e remove a lista de itens de saves antigos, gravando a limpeza uma vez como reparo. Um bench ilegível fica como está no armazenamento. Esses itens já tinham voltado à bolsa quando a unidade foi guardada, então removê-los não perde equipamento legítimo e evita recriar cópias. `reconcileWithBoard` remove do bench ids que já estão no board, depois da hidratação.

`add` salva o DTO sem itens, verifica possibilidade de level up combinando bench e board, e resolve o fluxo com summon ou criação de DTO evoluído conforme a composição atual. A elegibilidade de fusão de `wouldLevelUp` é compartilhada com a projeção da loja. Quando o level up depende de unidades do board e a cena não está em `idle`, as cópias ficam no bench e o merge acontece quando uma delas for invocada em `idle`.

`summon` é uma transação: exige `idle`, DTO existente, id fora do board e vaga (a menos que forçado), recria a unidade pelo `CharacterRegistry` com o mesmo id, adiciona ao `PlayerTeam` e só então remove o DTO do bench e emite seleção. Qualquer falha descarta a unidade parcial via `discardCharacter` e mantém o DTO intacto. `sell` só funciona em `idle` (a loja inteira fecha durante o combate), calcula reembolso via loja, atualiza gold na cena e remove o DTO numa única gravação.

### CharacterStore
`CharacterStore` mantém a loja local de personagens. A cena chama `load` ao carregar a run: as ofertas salvas passam por `sanitizeStoreItems` (só a oferta inválida sai), e uma loja ausente, ilegível ou vazia recebe ofertas novas gratuitas, gravadas como reparo. A loja gera novos DTOs por `CharacterRegistry.randomDefinition`, `CharacterRegistry.definition` e `CharacterDefinition.offerDto` (sem construir personagens; a descrição sai da mesma regra da unidade real), usa o nível mais alto entre board e bench como entrada de progressão e salva/emite a loja. As ofertas novas também passam pela política pura `StoreOfferPolicy`, que combina a composição do campo, as cópias da taverna e a proteção contra sequências de azar; o contador dessa proteção vive em `RunProgression` e é salvo com o progresso. O estado inicial de uma run nova e a recuperação de uma loja ausente não avançam o contador.

A loja inteira fica fechada em `fighting`: `buy`, o reroll pago (`shuffle(false)`) e `sell` são recusados e retornam `false`; o refresh gratuito das recompensas acontece depois que a cena volta a `idle`. [A compra](game-preparation-ui.md) impede compra de item já vendido, valida saldo e destino explícito, confirma a entrada na casa escolhida ou na reserva e só então cobra e marca a oferta vendida, tudo numa única gravação por chave. Uma oferta cujo id já pertence a uma unidade do board ou do bench (por exemplo, reexibida após recarregar um save antigo) é marcada como vendida sem cobrar.

`CharacterStore.buyAutomatic` valida o ID e o índice e pede a primeira casa livre ou a reserva conforme a [ordem de preparação](game-preparation-ui.md). A transação é compartilhada com `buy`: `CharacterStore.plan` usa `purchasePlacement` para decidir o destino antes da cobrança. No arraste para o campo, só uma casa aliada livre permite redirecionar para a reserva. Vale a capacidade anterior à compra, mesmo que o nível do recruta aumentasse o limite. A reserva recebe a compra sem coordenadas de invocação; `Bench.receivePurchase` informa a identidade final ou o sobrevivente em campo para a apresentação.

Durante a preparação, `DragSession` suspende o corpo Arcade da unidade arrastada. Sprite, barras e selo atravessam as paredes sobre o pátio, mantendo as coordenadas confirmadas até a soltura. Pausa, cancelamento, reenquadramento e início do combate encerram o gesto e restauram a física. Eventos tardios não confirmam operações.

`sell` só aceita unidades que estão no time e fora de merge; numa única gravação, reembolsa pela regra atual da loja, devolve itens permanentes à bolsa, destrói o personagem vendido, reseta o time, remove do bench e salva o board. `getMatchingCharacter` procura ofertas equivalentes ignorando itens vendidos e o próprio item.

## Fixes

### Unidades presas no canto ao guardar, trocar ou invocar
Guardar uma unidade gravava no bench um DTO com a lista de itens que já tinham voltado à bolsa. Ao invocar, `loadFromDto` recriava esses itens e `equipItem` tentava salvar o time antes de a unidade ter time, lançando erro no meio da invocação. O sprite parcial nascia fora da tela e a física o empurrava para o canto superior esquerdo, fora do grupo; como o DTO não saía do bench, cada nova tentativa (inclusive o level up automático ao comprar cópia igual) criava outro fantasma. A correção unifica o caminho de guardar em `benchCharacter`, grava DTOs de bench sem itens, torna a invocação transacional, valida célula antes de qualquer efeito (`planDrop`), normaliza posições de saves antigos e só persiste o board a partir de unidades do time.

### Evidência automatizada
Os testes de Vitest atravessam os fluxos reais de `PlayerTeam`, `Bench` e `CharacterStore` com Phaser substituído por um grupo mínimo: guardar devolve cada item permanente à bolsa uma vez e grava DTO sem itens; nada muda fora de `idle`; troca vinda do bench confirma como uma operação só e, com falha na entrada, devolve o ocupante à célula com os itens e mantém o bench; o limite do board da composição resultante cai ao trocar a unidade de maior nível; compra persistida não é cobrada de novo após recarregar e oferta já consumida não cobra; invocação com falha mantém o DTO e descarta a unidade parcial; hidratação com falha descarta a unidade criada; cancelamento nunca guarda no bench e encerra o drag no próprio evento global; iniciar o round no meio do drag encerra o drag e um cancelamento tardio (perda de foco) não teleporta a unidade em combate; cancelar um drag vindo do bench sobre o mercador ou sobre célula ocupada não muda gold, bench nem board persistidos; saves antigos com itens no bench são limpos. A troca vinda do bench também é conferida pelo estado persistido (board, bench e bolsa) como se a página fosse recarregada, com cada item aparecendo uma única vez, inclusive quando toda chamada de adição falha. A sequência vender, recomprar com invocação automática e fundir é percorrida até o fim das animações: resta uma unidade com nível maior em célula permitida, os doadores saem do grupo e da cena, o board salvo tem só o resultado e o item da unidade vendida aparece uma vez.

### Conferência manual pendente
Resultado da conferência de interface: não realizada. No ambiente desta entrega não havia navegador nem ferramenta de automação de tela para rodar a prévia, então nenhum cenário abaixo foi visto na tela renderizada; as regras correspondentes estão cobertas pela evidência automatizada acima, mas a interação real com ponteiro (incluindo perda de foco da janela no meio do arraste) continua pendente de conferência na prévia:
- guardar com e sem itens pela Tavern e pela reserva Phaser, conferindo que cada item permanente volta à bolsa uma vez;
- trocar unidades em célula ocupada no board;
- vender e recomprar cópia igual, incluindo o level up automático;
- invocar sem vaga e invocar durante o combate (nada deve acontecer);
- cancelar o arraste e soltar fora do grid;
- recarregar a página e conferir posições confirmadas e itens;
- save antigo com itens em DTOs do bench preparado manualmente no `localStorage`.

## Silvano (GRI-264)

Feras de Silvano ocupam casas e participam da derrota por eliminação, inclusive em voo. O limite do tabuleiro e a composição consultam o grupo principal. Após o reset do grupo, `normalizeBoardPlacements` reconstrói os vínculos nas casas confirmadas.
