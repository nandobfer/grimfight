# Game Inventory

`ItemSoundMaterial` associa cada chave ao contato de pegar e soltar. `CreatureEquipment` emite o desfecho das solicitações manuais conforme o item retornado. Reaplicações e devoluções automáticas permanecem silenciosas. A bolsa informa se a posição mudou, independentemente da receita exibida.

`InventoryPanel` compartilha molduras, slots, animação da tampa e trajetória de depósito entre `InventoryBag` e o HUD da Aventura. A Aventura desenha apenas as linhas visíveis em ordem de carteira e usa a geometria de rolagem de `InventoryBagLayout`. A organização por categorias permanece específica da Torre.

## Features

### ItemInventory
`ItemInventory` é o dono único dos itens que o jogador possui durante a run. Ele substitui a antiga coleção de itens soltos no board, então todo item recebido por loot, bigorna, venda, banco ou merge passa a ser guardado aqui em vez de aparecer aleatoriamente na arena.

A classe preserva a ordem de exibição dos itens e expõe uma superfície parecida com a de um `Set`: `add`, `delete`, `clear`, `has`, `values`, `forEach` e iteração. `add` é idempotente, guarda o item na bolsa escondendo o sprite (`Item.store`) e nunca duplica uma instância já presente.

`findById` localiza um item pelo seu identificador, `snapshot` devolve os itens agrupados por categoria para a bolsa, `reorder` move um item dentro da própria categoria e `serialize` devolve os itens permanentes na ordem atual. Toda mudança emite `inventory-change`, que a bolsa Phaser escuta para se redesenhar.

### ItemInventoryLayout
`ItemInventoryLayout` concentra as regras puras de agrupamento e reordenação da bolsa, sem dependência de Phaser ou da classe `Item`, para serem testáveis isoladamente. Ele define as categorias `artifact`, `completed` e `component`, a ordem canônica dos divisores, o agrupamento por categoria e a reordenação dentro de uma categoria.

A reordenação mantém a posição relativa dos itens de outras categorias e limita o destino a uma posição válida da categoria do item movido.

### InventoryBagLayout
`InventoryBagLayout` concentra a geometria pura da bolsa, também livre de Phaser, cobrindo quatro responsabilidades: ancorar o ícone da bolsa no canto superior direito do mapa; posicionar o painel à esquerda do ícone, com o topo alinhado ao topo do ícone e limitado à área visível; calcular o grid a partir da quantidade de itens por categoria, respeitando os limites de colunas e de linhas visíveis e informando quanto do conteúdo precisa ser rolado; e derivar a geometria da scrollbar e o destino de um arraste.

O grid começa tão estreito quanto o conteúdo precisa e cresce até o limite de colunas. Um único valor de espaçamento separa colunas, linhas e categorias, então a distância entre linhas é exatamente a distância entre colunas em qualquer ponto do grid. Cada categoria ocupa um bloco contíguo de linhas, então um separador nunca corta uma linha no meio; o excedente de altura fica acessível por rolagem. As funções também mapeiam um ponto do conteúdo para a célula e para o índice dentro da categoria, usados pela reordenação.

### InventoryBag
`InventoryBag` usa objetos Phaser para a tampa do baú, contador e painel com legenda de categorias, slots e scrollbar. `chestLayout` deriva tamanho, destino dos voos e posição do contador do contrato do tema. A base estática ocupa o canto superior direito. O painel abre à esquerda do baú.

`ChestAnimation` acompanha a abertura do painel e os voos pendentes. A última chegada mantém a tampa aberta por um instante. A troca de tema conserva a fase, a rolagem e os voos. `deliveryPoint` continua sendo a origem central de recompensas e bigorna.

As categorias são identificadas por uma legenda compacta no cabeçalho, uma cor por categoria, e no grid por uma linha fina desenhada dentro do espaçamento normal entre linhas. Assim a separação entre categorias não aumenta a distância entre linhas, que continua idêntica à distância entre colunas.

O grid visível cresce com o conteúdo até o limite de colunas e de linhas; quando o conteúdo passa desse limite, a bolsa passa a ter rolagem vertical, acionada pela roda do mouse sobre a área do painel, pela scrollbar ou por arrastar o fundo do painel (toque). A área de conteúdo é recortada por máscara, e itens fora da janela ficam escondidos, sem hover e sem servirem de destino de drop.

Com a bolsa aberta, o PNG nativo fica centrado no slot. A área de interação ocupa o slot e é limitada à janela visível. O voo de depósito também usa tamanho nativo. O painel tem prioridade sobre o board: enquanto o ponteiro está sobre a área do painel, criaturas e itens atrás dele não são considerados. Soltar um item sobre um slot da mesma categoria reordena; soltar sobre qualquer outro lugar devolve o item para a bolsa. Itens nunca ficam soltos no mapa.

`slotAt` resolve o item do slot visível sob um ponto do mundo: só com o painel aberto, só dentro da janela de rolagem (linhas roladas para fora nunca respondem, nem sob o cabeçalho), só em células ocupadas e nunca o item em arraste ou em voo para a bolsa. A reordenação usa a mesma leitura da janela.

### Prévia de receita nos slots
Arrastar um componente sobre outro na bolsa mostra no tooltip o mesmo resultado de combinação mostrado sobre um personagem, vindo da mesma consulta de receitas do registry (como metadados, sem criar item). A prévia acompanha o alvo: passar para outro slot compatível troca o resultado na hora, inclusive entre itens do mesmo tipo e em slots que só ficaram visíveis depois da rolagem; rolar a bolsa durante o arraste faz o item reavaliar o slot sob o ponteiro.

A bolsa guarda o arraste de item ativo (item e ponteiro, vindo da bolsa ou de uma criatura). Rolar a bolsa reavalia a prévia desse item; fechar o painel (inclusive ao entrar em combate) e o ponteiro sair do canvas (`gameout`, ouvido pela bolsa e removido no `dispose`) descartam a receita e o tooltip na hora, sem depender de outro movimento. Um arraste cancelado pelo sistema não reordena nem grava.

O contêiner de conteúdo é filho do painel e usa posição local ao painel; a posição mundial do conteúdo (painel + conteúdo) é usada para posicionar os sprites dos slots e para o hit test, então slots, contorno e sprites ficam alinhados antes e depois da rolagem.

Enquanto há receita, o slot alvo recebe um contorno desenhado por um único `Graphics` persistente dentro do conteúdo mascarado; ele é redesenhado só quando o alvo muda, limpo ao fechar o painel e destruído no `dispose`. Repetir o hover não cria sprites, bordas, tweens acumulados nem listeners. No próprio slot, em slot incompatível, em célula vazia, fora do painel e no fim do arraste não sobra receita nem contorno.

Soltar na bolsa nunca combina: apenas reordena, sem consumir componentes. A nova ordem é gravada no progresso na hora (só quando a ordem muda), então recarregar a página logo depois mantém a ordem.

A bolsa e os itens que ela mostra desenham acima das barras de vida das criaturas; um item arrastado sobe para a camada mais alta e volta para a camada correta ao terminar o gesto. Um arraste de item limpa o recorte enquanto dura, para poder alcançar personagens fora do painel.

Durante o combate apenas a consulta é permitida: o painel fecha ao entrar em `fighting`, impedindo reordenar ou equipar.

Todo objeto, listener global, máscara e estado transitório da bolsa é liberado em `dispose`, chamado pelo cleanup da cena.

### InventoryDepths
`InventoryDepths` centraliza a ordem de desenho compartilhada entre a bolsa e os itens (item equipado, ícone, contador, painel, slots e item em arraste), garantindo que o painel fique acima da UI das criaturas e que os itens apareçam acima do fundo do painel.

### Depósito de itens (animação de entrada na bolsa)
`ItemDeposit` é o contexto visual de toda transferência de item para a bolsa: `from` é o ponto do mundo de onde o item sai e `animate: false` força o armazenamento imediato. `depositOrigin` traduz esse contexto no ponto de origem (ou `undefined` quando o item deve ser guardado em silêncio) e `ItemInventory.add` recebe esse contexto.

Quando existe origem, `ItemInventory.add` emite `inventory-deposit` **antes** de atualizar os grupos, e a bolsa responde criando uma cópia transitória não interativa do item, que voa da origem até o ícone e some ao pousar. O sprite real do item permanece escondido durante o voo, então o item nunca aparece duas vezes e um segundo depósito do mesmo item é ignorado enquanto ele ainda voa.

As origens por fluxo:

- item arrastado e solto no mapa: ponto onde foi solto;
- desequipar pela ficha, venda, banco, fusão e equipamento recusado: posição do personagem;
- loot de Sorita: posição da criatura que gerou o item;
- recompensa de andar, bigorna e itens sem origem física: ponto visível de entrega na arena (com deslocamento quando vários itens chegam juntos).

São guardados sem animação: a reidratação do save (restaurar estado não é receber item), o componente consumido por uma fusão e o arraste solto diretamente sobre o ícone ou o painel da bolsa.

As duas origens de bigorna usam `Game.addItemToBag` após a validação da oferta. O consumo da pendência e o item real em `availableItems` entram no mesmo lote de progresso, independentemente da conclusão do voo. As opções exibidas no modal não entram na mochila.

A cópia em voo fica acima de todas as outras camadas (`ITEM_FLY_DEPTH`), não recebe input e é destruída ao pousar. `InventoryBag.animate` avança a tampa e os voos no mesmo relógio visual, com a velocidade da cena e destino na boca do tema ativo. A tampa chega à pose aberta antes do pouso. Reiniciar a run (`cancelFlights`) e o `dispose` da bolsa removem as cópias e seu progresso.

### Persistence
O DTO `progress` guarda `availableItems` como lista de `SavedItem`. Chaves antigas continuam válidas. Cada Sinergizer guarda `{ key: "sinergizer", trait }`, inclusive quando outras cópias têm o mesmo trait. `ItemInventory.reorder` informa se a ordem mudou e a bolsa grava o progresso em seguida.

### Pendências de conferência visual da prévia de receita
Os testes cobrem a resolução de slots, o destaque, a reordenação com gravação e a máquina de estados da prévia, mas o jogo não foi aberto no navegador nesta entrega. Falta conferir na prévia, em desktop largo e em retrato no celular:

- espada sobre espada e depois sobre arco, inclusive depois de rolar a bolsa: o tooltip troca na hora e coincide com o mostrado sobre um personagem com o componente equipado;
- passar pelo próprio slot, por um slot incompatível, por uma célula vazia, sair do painel, sair do canvas com o botão pressionado, fechar a bolsa com Espaço sem mover o mouse e soltar fora do canvas: nenhuma receita ou contorno fica na tela;
- contorno e fundo dos slots alinhados com os sprites dos itens, antes e depois de rolar;
- cancelamento de toque (celular) sobre um slot não muda a ordem;
- personagem atrás do painel não é destacado nem recebe o item;
- soltar no slot só reordena, sem consumir componentes, e recarregar a página logo depois mantém a ordem;
- repetir o hover várias vezes não altera a contagem de objetos da cena (`scene.children.length`).

Saves antigos são reidratados diretamente na bolsa, sem espalhar itens na arena; chaves de posição de versões anteriores são ignoradas, já que o ícone agora é fixo no canto superior direito. Itens temporários de Thiefsgloves continuam fora da persistência permanente.
