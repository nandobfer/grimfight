# Preparação da rodada

`CharacterStore` confirma a compra após cobrar, com o destino da entrega. A compra com fusão na reserva produz uma evolução consolidada. A fusão no campo soa quando o sobrevivente evolui. Animação de compra, prévia de posição e restauração de oferta são silenciosas. O som dos painéis acompanha a alternância manual.

`PointerGesture` compartilha projeção, limiar por dispositivo, interrupções e liberação de captura com a mochila da Aventura. Os destinos da preparação e a validação de compra permanecem nos respectivos controladores da Torre.

Canvas e HUD usam a área útil definida em `public/style.css`. `PreparationDragController` lê o retângulo atual do canvas em cada evento e usa `clientToCanvas` de `ArenaProjection`; aplique a projeção da câmera apenas após essa conversão.

O toque curto no recruta solicita a compra automática pelo ID e índice da oferta. `CharacterStore` usa as posições confirmadas e a ordem de `findOpenCell`: da última linha aliada para a frente, começando pelo centro de cada linha e alternando direita e esquerda em distâncias crescentes. Sem casa ou ao atingir a capacidade anterior à compra, o destino é a reserva, respeitando as regras de fusão. Arrastar mantém a escolha explícita da casa ou taverna.

`ArenaPreparationLayout` reserva uma faixa para **Detalhes** acima de cada figura. `Guest` exibe a placa apenas na loja, junto das legendas de ofertas disponíveis. A zona `tapOnly` consulta `select-char` com o ID da oferta. O controlador exige soltura curta na mesma ação e oferta, sem cobertura do canvas. A placa integra o piso de venda para quem arrasta uma unidade do time. A figura da reserva continua consultando as cópias.

`StorePurchaseAnimation` apresenta a entrega já confirmada, com caminhada até a casa em campo ou a entrada da taverna. Na fusão em campo o próprio doador parte da loja no tween de `PlayerTeam`, preservando sua casa confirmada. Na reserva, o pátio mantém os grupos anteriores até a chegada ou interrupção e então exibe a composição atual. Clique e arraste recusados compartilham o recuo avermelhado na oferta; a figura arrastada também retorna à origem. Nenhum término de animação cobra ou entrega unidades.

Na loja, `PreparationHud` resolve `offerHighlight` ao sincronizar as ofertas. A posse considera o nome no time ou em toda a reserva, inclusive recolhida. A fusão tem precedência e vem de `Bench.wouldLevelUp`; o mesmo estado comanda a seta no preço e o desenho. O saldo só afeta preço e moeda. `StoreOfferHighlightVisual` desenha o círculo e o halo atrás da figura, com pulsação exclusiva da fusão. `highlightGeometry` usa o `PlaceRect` projetado. A caminhada oculta as camadas e encerra o tween; a chegada sincroniza pelo estado atual. Vendidos e taverna ficam sem o componente.

O pátio compacto separa a escala da figura da área de toque. `PlaceRect` ancora a sombra e a figura pelos pés e reserva espaço para a identificação dentro do alvo. `market` e `reserve` incluem os intervalos entre as figuras. A venda abrange também os lugares vendidos. O piso da loja só aceita vendas com o grupo aberto e sem transição. `PreparationHud.targetAt` consulta a interface, inventário, controles, fachadas e pisos antes de liberar a grade. O mesmo destino orienta o realce e a soltura.

Em paisagem baixa, o pátio usa a largura lateral e reserva espaço próprio para a silhueta acima das legendas. Quando só cabe uma fileira, o sino fica acima da loja e o estandarte permanece entre as fachadas. Ao retomar a partida, `CharacterStore.load` limita as ofertas válidas à capacidade do sorteio, preservando ordem e lugares vendidos, e persiste o reparo antes da apresentação.

Uma notificação de escala com o mesmo tamanho lógico arredondado mantém piso, gestos, figuras e animações. Mudanças reais cancelam o gesto antes do reenquadramento. O grupo reposiciona os ocupantes por identidade, encerra caminhadas interrompidas e preserva o repouso. Abrir a loja ou receber novas ofertas inicia a caminhada pela fachada.

Cada nova abertura pela figura da taverna consulta a primeira cópia de maior nível. O arraste direto continua usando a destacada, inclusive após fechar a ficha. No toque, o texto da linha seleciona em `pointerup` somente se a soltura ocorrer na mesma linha ou em um dos seus filhos. O texto permite rolagem vertical; a alça inicia o arraste pelo ID da linha. O clique de compatibilidade do navegador não repete a seleção. Pressão longa parada não aciona controles; o movimento ainda pode iniciar arraste.

Cada fachada chama ou recolhe seu grupo. `CourtyardGroup` mantém os sprites por oferta ou tipo de reserva, ordenados pela altura dos pés. Só registra gestos após a chegada. O sino é desabilitado no recolhimento e na substituição das ofertas. Reserva e estandarte continuam disponíveis. Os lugares do pátio são transitórios e não entram no save.

`Game` cria e descarta `PreparationHud` junto com a cena. O contêiner de mundo aplica a transformação inversa do enquadramento calculado em `ArenaPreparationLayout`. As áreas de gesto usam os mesmos limites projetados das figuras e comandos. O controlador converte o ponteiro para o canvas e consulta o mundo com `camera.getWorldPoint`. A resolução usa a posição real do dedo mesmo quando o sprite é deslocado.

`select-char` recebe `null`, `board` com a instância, `store` com `offerId` ou `bench` com `characterId`. A ficha lê a unidade viva ou a definição no nível da oferta/cópia. A seleção do grupo sobrevive a saídas de outras cópias. Quando o ID sai, a primeira das cópias de maior nível assume; sem cópias, a ficha fecha.

`PreparationDragController` captura um ponteiro no canvas ou na linha da ficha. Um gesto pressionado pode terminar em consulta, virar rolagem pelo fundo ou iniciar arraste. Cancelamento, perda de foco ou captura, pausa, reenquadramento, mudança de fase, troca de oferta e descarte encerram o gesto sem consulta econômica. A soltura voluntária é consumida uma vez. A ficha fica montada durante a captura. O controlador libera ouvintes globais via `AbortController`; a cena remove assinaturas, animações e câmera no encerramento.

| Origem | Casa livre | Ocupada | Taverna ou reserva | Mercador | Recrutas |
|---|---|---|---|---|---|
| Loja | Compra para a casa; com campo cheio, para a reserva | Recusa | Compra para reserva | Recusa | Recusa |
| Reserva ou ficha | Invoca | Troca válida | Recusa | Vende | Vende |
| Campo | Move | Troca | Guarda | Vende | Vende |

Inventário e controles bloqueiam o mundo. A prévia consulta o mesmo plano da soltura. A criação da unidade da reserva acontece após validar a soltura e o ID. `PlayerTeam.enterFromBench` mantém o ocupante equipado até confirmar a troca. A compra planeja capacidade e posição, agrupa as gravações e restaura o banco em falha. `Bench.add` devolve a identidade após evolução na reserva, inclusive em cadeia. Havendo sobrevivente em campo, sua posição prevalece. `Lutar` e Espaço passam por `requestStartRound`; `shuffle(false)` valida ouro e fase antes de sortear.

Na compra redirecionada, as casas livres continuam elegíveis. A prévia destaca a reserva e exibe **Vai para a taverna** junto à oferta, inclusive com a reserva recolhida. A casa não recebe o destaque de posicionamento. Ao sair do destino, soltar ou cancelar, o aviso desaparece.

`goldCoin` fornece sprites com animação global aos preços, ao sino, à venda e às recompensas. A folha é compartilhada com o contador React. Ver `docs/ui-rig.md`.

## Silvano (GRI-264)

A entrada de Silvano requer espaço físico para o trio. A compra automática pode ir para a reserva; o arraste sem espaço exibe o motivo. Feras trocam casas no tabuleiro, mas retornam ao serem soltas nos painéis de comércio. Apenas a faixa do mestre determina a espécie.
