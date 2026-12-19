# Preparação da rodada

Cada nova abertura pela figura da taverna consulta a primeira cópia de maior nível. O arraste direto continua usando a destacada, inclusive após fechar a ficha. No toque, o texto da linha seleciona em `pointerup` e permite rolagem vertical; a alça inicia o arraste pelo ID da linha. O clique de compatibilidade do navegador não repete a seleção. Pressão longa parada não aciona controles; o movimento ainda pode iniciar arraste.

O recolhedor tem uma coluna própria. Enquanto o balcão desliza, sua área bloqueia consulta e soltura. A atualização paga é desabilitada ao iniciar o recolhimento e só é confirmada com a loja aberta. Reserva e Lutar continuam disponíveis durante a animação. Antes de reenquadrar a câmera, o HUD cancela gestos pendentes para que uma soltura tardia não use outra projeção.

`Game` cria e descarta `PreparationHud` junto com a cena. Uma câmera sem entrada desenha o contêiner do HUD; a principal usa a altura útil de `preparationLayout`. As duas usam a origem do canvas. O controlador converte o ponteiro do cliente para o canvas e consulta o mundo com `camera.getWorldPoint`. A resolução usa a posição real do dedo mesmo quando o sprite é deslocado.

`select-char` recebe `null`, `board` com a instância, `store` com `offerId` ou `bench` com `characterId`. A ficha lê a unidade viva ou a definição no nível da oferta/cópia. A seleção do grupo sobrevive a saídas de outras cópias. Quando o ID sai, a primeira das cópias de maior nível assume; sem cópias, a ficha fecha.

`PreparationDragController` captura um ponteiro no canvas ou na linha da ficha. Um gesto pressionado pode terminar em consulta, virar rolagem pelo fundo ou iniciar arraste. Cancelamento, perda de foco ou captura, pausa, reenquadramento, mudança de fase, troca de oferta e descarte encerram o gesto sem consulta econômica. A soltura voluntária é consumida uma vez. A ficha fica montada durante a captura. O controlador libera ouvintes globais via `AbortController`; a cena remove assinaturas, animações e câmera no encerramento.

| Origem | Casa livre | Ocupada | Taverna ou reserva | Mercador | Balcão |
|---|---|---|---|---|---|
| Loja | Compra | Recusa | Compra para reserva | Recusa | Recusa |
| Reserva ou ficha | Invoca | Troca válida | Recusa | Vende | Vende |
| Campo | Move | Troca | Guarda | Vende | Recusa |

Inventário e controles bloqueiam o mundo. A prévia consulta o mesmo plano da soltura. A criação da unidade da reserva acontece após validar a soltura e o ID. `PlayerTeam.enterFromBench` mantém o ocupante equipado até confirmar a troca. A compra planeja capacidade e posição, agrupa as gravações e restaura o banco em falha. `Bench.add` devolve a identidade após evolução na reserva, inclusive em cadeia. Havendo sobrevivente em campo, sua posição prevalece. `Lutar` e Espaço passam por `requestStartRound`; `shuffle(false)` valida ouro e fase antes de sortear.
