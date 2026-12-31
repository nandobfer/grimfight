# Game Items

A [Aventura](game-adventure-items.md) usa as mesmas receitas e classes em modo de dados. O campo `expedition` identifica a cópia do andar ou uma previsão sem efeitos.

## Features

### Item
Uma fonte de amplificação final registra sua parcela fixa e percentual em `FinalStatMultiplier` pela `scopeKey` da cópia e vincula a retirada ao `modifierScope`. Com amplificação de AP equipada, `CreatureEquipment` posterga apenas os bônus relativos de AP até que as parcelas fixas dos itens estejam disponíveis. Fontes que registram o próprio ganho para uma transformação pelo callback de `addPowerPercent`, como o Talismã, são calculadas antes dos percentuais comuns, independentemente da ordem de equipamento.

`Item` é a base de componentes, itens completos e artifacts. Ele controla sprite, borda visual, drag and drop, tooltip, merge preview, snap em criaturas, armazenamento na bolsa e sincronização de posição com o usuário equipado.

Itens guardados usam `store`, que esconde o sprite e o mantém fora do board até serem equipados.

Chave, nome e descrição de cada item ficam numa definição estática da classe (`static override readonly metadata: ItemMetadata`); o construtor de `Item` copia essa definição para a instância, então a mesma definição serve ao item real e às consultas de metadados.

A `key` é a identidade estável do item: saves, receitas, textura `item-*`, histórico e rede usam a chave, que nunca muda. O `name` é só o nome exibido (tooltip, bolsa, Recount) e pode mudar sem migração; por isso nada compara pelo `name`. O histórico grava a chave e mostra o nome atual via `ItemRegistry.describe`.

Toda subclasse de item recebe `(scene, _texture?, dataOnly = false)` e repassa `dataOnly` ao `super`. Um item só de dados guarda a cena que recebeu (para o tooltip), mas não cria sprite, borda nem listeners. As opções da bigorna usam esse modo.

`ItemIconLayout` define o caminho e tamanho comum do PNG usado pelo Preloader e pelo React. Apenas a fileira equipada usa meia escala. Arrastar restaura o tamanho nativo; cancelar restaura a apresentação da origem. O encaixe usa o plano da transferência e procura espaço livre perto do alvo, evitando unidades e o contador. Se houver recusa ou faltar espaço, o ícone acompanha o ponteiro. A autoria e a normalização offline são descritas em `docs/item-rig.md`.

A aparência do item é alterada só por métodos do próprio `Item`: `setDragFeedback` (solto ou encaixado numa criatura, idempotente e com um único tween de borda por vez), `moveToWorldLayer` (volta à camada de item equipado, sem máscara da bolsa), `store` e `showInSlot`.

O sprite do item é destruído no fim da run (`gameover` da cena). Essa inscrição é removida assim que o sprite é destruído por qualquer outro motivo (andar reconstruído, item consumido), via `bindItemSpriteLifecycle`, para que itens criados e descartados ao longo da run não acumulem listeners na cena. `Game.gameOver` emite esse `gameover` da cena depois de limpar o andar e antes de construir o próximo, então só objetos da run encerrada reagem a ele; o `gameover` do `EventBus` para a UI continua no fim.

Itens possuem hooks de regra como `applyModifier`, `afterApplying` e `cleanup`. Listeners (na criatura, no time ou em `scene.events`) e timers de um item são registrados pelo escopo devolvido por `modifierScope(creature)`, chamado uma vez no início de `applyModifier`; nunca diretamente com `creature.on`/`scene.events.on`. A criatura reaplica com `item.reapply` (`removeFrom` seguido de `applyModifier`) e desequipa com `item.removeFrom` (`cleanup` + liberação do escopo `item:<id>`), de modo que duas cópias do mesmo item têm escopos independentes. `cleanup` reverte apenas estado fora do escopo (acúmulos, valores guardados, itens temporários).

O escopo inscreve cada listener por um invólucro exclusivo, então `creature.off(evento, handler)` não remove um listener registrado por ele. Um efeito de disparo único descarta um `Lifetime` filho do escopo, nunca chama `off` cru no portador. Para "na primeira vez que a vida cair até um limiar" use `armHealthThresholdTrigger` (`src/game/systems/Items/HealthThresholdTrigger.ts`) com a carga `this.battleCharge(creature)`, que mantém o efeito gasto até a próxima batalha mesmo que os atributos sejam recalculados no meio do combate. O contrato em `ModifierResourceContracts.test.ts` recusa `creature.off(`/`character.off(` em itens, traits e auras.

Os listeners de input do sprite do item (hover e arraste) ficam em `Lifetime`s próprios: a destruição do sprite e `removeDragHandlers` removem só esses handlers, nunca listeners de terceiros no mesmo evento.

### Inventory
`ItemInventory` é o dono único dos itens que o jogador possui. Ele substitui a antiga coleção de itens soltos no board, preserva a ordem de exibição e expõe `add`, `delete`, `clear`, `values`, iteração e `reorder`. `add` guarda o item na bolsa escondendo o sprite. `serialize` usa `saveItem` na ordem atual: itens comuns mantêm a chave em texto e Sinergizer guarda também o trait. `ItemRegistry.create` reconstrói a cópia a partir de `SavedItem`.

`ItemInventoryLayout` concentra as regras puras de layout: categorização em artefato, completo e componente, agrupamento e reordenação dentro da própria categoria. `ItemRegistry.categoryOf` define a categoria de cada item.

A bolsa propriamente dita é desenhada em Phaser por `InventoryBag` (ver `aicontext/game-inventory.md`): um ícone fixo no canto superior direito da arena abre um painel com os três divisores e um slot por item. O painel tem prioridade sobre o board enquanto o ponteiro está sobre ele, mostra a receita ao arrastar um componente sobre outro, reordena quando o item é solto em um slot da mesma categoria e fecha ao entrar em combate.

### ItemRegistry
`ItemRegistry` centraliza registros de componentes, itens completos, artifacts e receitas. O registry cria itens por chave, lista categorias, sorteia itens respeitando exclusões, resolve receitas e expõe receitas relacionadas a componentes.

Receitas ficam exclusivamente no registry. O merge consulta os componentes equipados ou arrastados e cria o item resultante pelo registry, mantendo sprites antigos e tooltip limpos pelo fluxo de item e criatura.

`ItemRegistry.describe(key)` devolve os metadados de um item (`ItemMetadata`: chave, nome e descrição) como objeto simples e congelado, guardado em cache por chave. A leitura vem da definição estática da classe, sem construir nenhum item: o cache nunca guarda cena, sprite ou item. `combinationResultFor` resolve uma receita a partir das duas chaves, em qualquer ordem.

`Item.getMergeResult` devolve esses metadados para o par de itens, e é a mesma consulta usada pela prévia sobre personagens (`Creature.getMergeResult`) e sobre slots da bolsa; a fusão real (`Creature.equipItem`, executada por `CreatureEquipment` com `planItemTransfer` e `applyItemTransfer`) cria o item completo pela chave do resultado.

### Components
Componentes são itens simples registrados por `registerComponent`. Cada componente estende `Item`, define chave, nome, descrição e aplica um modificador direto em stats da criatura.

Componentes documentados: Belt, Bow, Cloak, Gloves, Rod, Sword, Tear, Vest.

### Completed Items
Itens completos são registrados por `registerCompleted` junto de sua receita. Eles podem aplicar stats diretos, listeners de combate, status effects, timers, efeitos defensivos, efeitos ofensivos ou restrições de equipamento.

Consulte `aicontext/game-items-completed.md` para o detalhamento individual de cada item completo e a obrigatoriedade de suas remoções de eventos em `cleanup`.

### Artifacts
Artifacts são registrados por `registerArtifact` e usam a mesma base `Item`. Eles podem ser entregues por regras especiais, anvils ou encounters e devem seguir o mesmo contrato de modifier e cleanup dos demais itens.

Consulte `aicontext/game-items-artifacts.md` para o detalhamento aprofundado das mecânicas únicas exclusivas destes itens raros.

### Drag Tooltip And Snap
O drag de item só deve alterar regra de jogo por intenção explícita do usuário. Durante drag, o item mostra tooltip próprio ou tooltip de resultado de merge, detecta criaturas em células do grid e reposiciona o sprite para preview de equipamento.

Todo o feedback do arraste passa por `Item.refreshDragFeedback`. A bolsa aberta é resolvida primeiro: com o ponteiro sobre o painel, o item sai do encaixe de criatura e a prévia vem do slot visível sob o ponteiro; criaturas atrás do painel não são consideradas. Fora do painel vale a criatura da célula. O estado da prévia sobre a bolsa fica em `ItemMergePreview` (sem Phaser, com a combinação injetada), que informa quando o alvo ou o resultado mudam. A prévia e o destaque do slot são limpos no fim do arraste, ao destruir o sprite e sempre que o ponteiro deixa de estar sobre um par compatível.

O item arrastado é o dono do tooltip: ele se registra na bolsa (`beginItemDrag`/`endItemDrag`, qualquer que seja a origem, bolsa ou criatura) e, enquanto o arraste dura, o hover comum dos itens (inclusive o do próprio item e o do item sob o ponteiro, que o Phaser entrega depois do `drag`) não troca nem limpa o tooltip. A borda de hover de outro item continua sendo escondida quando o ponteiro sai dele durante o arraste; só o item arrastado mantém a sua. `dropMergePreview` descarta a receita e o tooltip sem esperar outro movimento.

Um arraste cancelado pelo sistema (`pointer.wasCanceled`, como o `touchcancel`) não é um drop: nada é equipado, reordenado, guardado ou gravado; a prévia é descartada e o item volta à criatura que o segura ou ao seu slot.

Ao equipar, a criatura assume o item e registra sync no evento de movimento. Ao desequipar, `removeFrom` é executado (cleanup e liberação do escopo do item), o usuário é removido e o listener de movimento é desligado.

Itens nunca ficam soltos no board: ao soltar um item fora de uma criatura válida, ele volta para a bolsa.

### Item Transfer
`ItemTransfer` concentra, sem Phaser, a regra de levar um item até uma criatura. `planItemTransfer` decide antes de consumir qualquer coisa: soltar no próprio dono não faz nada; luvas no destino recusam; uma receita válida com um componente do destino combina, salvo quando o resultado seria Thiefsgloves ao lado de outros itens que ficariam no destino, caso em que recusa; luvas sendo levadas a um destino com itens recusam; destino sem slot livre recusa; senão o item é equipado. `applyItemTransfer` executa o plano retirando o item da origem uma única vez (outra criatura ou a bolsa), consumindo o componente do destino, destruindo os dois componentes, criando um único resultado no destino e recalculando os bônus da origem e do destino.

`Creature.equipItem` usa esse fluxo, e `Creature.getMergeResult`, que alimenta o tooltip de combinação durante o arraste, consulta o mesmo plano: a prévia só anuncia combinações que a soltura vai realizar, e passar para um destino que não combinaria apaga a prévia anterior; `attachItem` e `detachItem` movem o item entre donos sem passar pela bolsa. Um item recusado continua com quem o tinha: volta ao personagem de origem ou permanece na bolsa. Só um item sem dono, como um item salvo que não cabe mais, cai na bolsa.

As intenções do jogador passam por `requestEquip` e `requestUnequip`, que só agem na preparação (`canPlayerRearrangeItems`). Monstros recusam as duas. Caminhos internos, como luvas, encontros, hidratação, venda e fusão de personagens, continuam usando `equipItem` e `unequipItem`.

O arraste de item usa `ItemDragSession`: o gesto só vale se começou na preparação e é conferido de novo ao soltar. Um toque cancelado pelo sistema também encerra o arraste e restaura o item em vez de soltá-lo. Ao entrar em combate, a cena chama `cancelDrag` em todos os itens da bolsa e do time do jogador, devolvendo cada um ao dono ou à bolsa e ignorando a soltura do ponteiro. Na preparação seguinte o arraste volta a funcionar.

Pendente de conferência visual na prévia: item recusado voltando ao personagem de origem, snap ao cancelar o gesto e início da luta no meio do arraste pela barra de espaço e pelo botão.

### Thiefsgloves
Thiefsgloves possui restrição especial de equipamento e gera itens temporários por rodada. Ele escuta mudança de estado da cena para equipar e limpar esses itens, removendo listeners e sprites temporários em cleanup.

Na Torre, as Luvas de Silvano fazem o sorteio em `before-fighting`. Assim as réplicas das feras já estão equipadas e escutando `gamestate` quando os itens de abertura disparam. A limpeza continua na volta a `idle`.

Itens gerados por Thiefsgloves sao marcados como temporarios. Eles nao entram no DTO de personagem nem na lista persistida da bolsa, e saves antigos com itens extras junto da luva carregam apenas a propria luva.

## Fixes

- Combinar um componente arrastado de um personagem para outro deixava o componente na origem, com bônus e save duplicados. A transferência agora é planejada antes de consumir, retira cada componente uma única vez e grava apenas o resultado. Mover entre personagens também recalcula a origem, e arrastar, combinar ou desequipar ficou bloqueado durante o combate, inclusive quando a luta começa no meio do gesto.

Toda chave de item requer uma definição em `itemRigs` com categoria idêntica à do registry.

## Silvano (GRI-264)

`WildBeast.inherit` conserva uma réplica funcional por mestre, posição e item, sem sprite ou transferência. As luvas espelham os itens temporários sorteados pelo mestre. A mochila, receitas e venda operam sobre os originais.
