# Game Items

## Features

### Item
`Item` é a base de componentes, itens completos e artifacts. Ele controla sprite, borda visual, drag and drop, tooltip, merge preview, snap em criaturas, armazenamento na bolsa e sincronização de posição com o usuário equipado.

Itens guardados usam `store`, que esconde o sprite e o mantém fora do board até serem equipados.

Itens possuem hooks de regra como `applyModifier`, `afterApplying` e `cleanup`. Qualquer item que registre listeners, timers ou efeitos persistentes deve remover esses recursos no cleanup ou quando o sprite for destruído.

### Inventory
`ItemInventory` é o dono único dos itens que o jogador possui. Ele substitui a antiga coleção de itens soltos no board, preserva a ordem de exibição e expõe `add`, `delete`, `clear`, `values`, iteração e `reorder`. `add` guarda o item na bolsa escondendo o sprite, e `serialize` persiste apenas as chaves na ordem atual.

`ItemInventoryLayout` concentra as regras puras de layout: categorização em artefato, completo e componente, agrupamento e reordenação dentro da própria categoria. `ItemRegistry.categoryOf` define a categoria de cada item.

A bolsa propriamente dita e desenhada em Phaser por `InventoryBag`: um sprite de bolsa que nasce em um canto aleatorio do mapa, pode ser arrastado e abre um painel com os tres divisores e um slot por item. O painel tem prioridade sobre o board enquanto o ponteiro esta sobre ele, reordena quando o item e solto em um slot da mesma categoria e fecha ao entrar em combate.

### ItemRegistry
`ItemRegistry` centraliza registros de componentes, itens completos, artifacts e receitas. O registry cria itens por chave, lista categorias, sorteia itens respeitando exclusões, resolve receitas e expõe receitas relacionadas a componentes.

Receitas ficam exclusivamente no registry. O merge consulta os componentes equipados ou arrastados e cria o item resultante pelo registry, mantendo sprites antigos e tooltip limpos pelo fluxo de item e criatura.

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

Ao equipar, a criatura assume o item e registra sync no evento de movimento. Ao desequipar, cleanup é executado, o usuário é removido e o listener de movimento é desligado.

Itens nunca ficam soltos no board: ao soltar um item fora de uma criatura válida, ele volta para a bolsa.

### Item Transfer
`ItemTransfer` concentra, sem Phaser, a regra de levar um item até uma criatura. `planItemTransfer` decide antes de consumir qualquer coisa: soltar no próprio dono não faz nada; luvas no destino recusam; uma receita válida com um componente do destino combina, salvo quando o resultado seria Thiefsgloves ao lado de outros itens que ficariam no destino, caso em que recusa; luvas sendo levadas a um destino com itens recusam; destino sem slot livre recusa; senão o item é equipado. `applyItemTransfer` executa o plano retirando o item da origem uma única vez (outra criatura ou a bolsa), consumindo o componente do destino, destruindo os dois componentes, criando um único resultado no destino e recalculando os bônus da origem e do destino.

`Creature.equipItem` usa esse fluxo, e `Creature.getMergeResult`, que alimenta o tooltip de combinação durante o arraste, consulta o mesmo plano: a prévia só anuncia combinações que a soltura vai realizar, e passar para um destino que não combinaria apaga a prévia anterior; `attachItem` e `detachItem` movem o item entre donos sem passar pela bolsa. Um item recusado continua com quem o tinha: volta ao personagem de origem ou permanece na bolsa. Só um item sem dono, como um item salvo que não cabe mais, cai na bolsa.

As intenções do jogador passam por `requestEquip` e `requestUnequip`, que só agem na preparação (`canPlayerRearrangeItems`). Monstros recusam as duas. Caminhos internos, como luvas, encontros, hidratação, venda e fusão de personagens, continuam usando `equipItem` e `unequipItem`.

O arraste de item usa `ItemDragSession`: o gesto só vale se começou na preparação e é conferido de novo ao soltar. Um toque cancelado pelo sistema também encerra o arraste e restaura o item em vez de soltá-lo. Ao entrar em combate, a cena chama `cancelDrag` em todos os itens da bolsa e do time do jogador, devolvendo cada um ao dono ou à bolsa e ignorando a soltura do ponteiro. Na preparação seguinte o arraste volta a funcionar.

Pendente de conferência visual na prévia: item recusado voltando ao personagem de origem, snap ao cancelar o gesto e início da luta no meio do arraste pela barra de espaço e pelo botão.

### Thiefsgloves
Thiefsgloves possui restrição especial de equipamento e gera itens temporários por rodada. Ele escuta mudança de estado da cena para equipar e limpar esses itens, removendo listeners e sprites temporários em cleanup.

Itens gerados por Thiefsgloves sao marcados como temporarios. Eles nao entram no DTO de personagem nem na lista persistida da bolsa, e saves antigos com itens extras junto da luva carregam apenas a propria luva.

## Fixes

- Combinar um componente arrastado de um personagem para outro deixava o componente na origem, com bônus e save duplicados. A transferência agora é planejada antes de consumir, retira cada componente uma única vez e grava apenas o resultado. Mover entre personagens também recalcula a origem, e arrastar, combinar ou desequipar ficou bloqueado durante o combate, inclusive quando a luta começa no meio do gesto.
