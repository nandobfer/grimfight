# Game Shopkeeper

## Features

### Shopkeeper

O piso comercial aberto e estável e a fachada compartilham o destino de venda para campo e reserva. O arraste do campo emite `sell-character-shopkeeper` uma vez; `CharacterStore.sell` valida a remoção e devolve os equipamentos. Se a operação for recusada, a unidade retorna à casa confirmada. Com a loja recolhida ou em transição, só a fachada recebe vendas.
`ArenaEstablishment` mantém o alvo fixo durante os gestos do mercador e verifica a origem do toque antes de chamar os recrutas. A fachada vem da composição da arena. O preço com moeda acompanha o arraste e usa `CharacterStore.getCost`.

`Shopkeeper` é o objeto Phaser que representa venda e acesso à loja. Ele se conecta ao `CharacterStore`, mostra feedback visual de hover e drag, renderiza label de venda e emite intenção para abrir a loja.

O shopkeeper escuta `sell-character-shopkeeper` via `EventBus` para vender personagens arrastados até sua área. No destroy, remove a subscription do EventBus e todos os listeners próprios.

### Store Integration
O mercador alterna os recrutas por `toggle-store`. Arrastar uma cópia da reserva para os recrutas ou a fachada chama `Bench.sell(id)`. Uma oferta devolvida à loja não gera crédito. O sino revalida a abertura e o saldo na soltura e delega a cobrança a `shuffle(false)`.

Venda de personagem é delegada para `CharacterStore`. O shopkeeper só reflete custo visual e intenção de interação; regra de economia permanece no sistema de loja e na cena.

### Sorteio da loja
`CharacterStore` mantém ofertas uniformes e ofertas influenciadas pela composição. A política pura vive em `StoreOfferPolicy` e os parâmetros em `StoreReroll`. As ofertas continuam sendo definições leves, sem construir combatentes.

A afinidade lê somente os personagens do campo, por nomes distintos, com traits naturais e traits concedidos por equipamentos. Cópias na taverna não acrescentam traits à composição, mas contam para a posse e para a elegibilidade de fusão compartilhada com `Bench.wouldLevelUp`. Os estágios são lidos do registro real de traits; traits completos não recebem crescimento por integrantes.

Durante a animação de fusão, as unidades em campo continuam contando para traits e posse. As cópias travadas ficam fora da projeção de evolução e de nova fusão. Na carga, o reparo de uma loja ausente ou inutilizável sorteia todas as vagas uniformemente, mesmo com a taverna já restaurada.

O peso relativo aumenta com traits compartilhados, com a influência dos integrantes de cada trait ainda incompleto, com a conclusão do próximo estágio de um trait compartilhado e com a posse do personagem. A primeira ativação de um trait lateral recebe peso, mas não conta como oferta relevante. Uma oferta é relevante quando faz progredir um trait já ativo e incompleto, quando duplica nome e nível de uma unidade em campo ou quando completa uma fusão imediata.

A proteção contra sequências de azar (PRD) acompanha as atualizações consecutivas sem oferta relevante. A chance de direcionar uma das ofertas influenciadas cresce com as falhas até a garantia, quando há candidato elegível no nível sorteado. O direcionamento nunca altera os níveis, nunca substitui uma oferta uniforme e nunca atua sobre a outra vaga além do sorteio ponderado normal. O contador zera quando qualquer oferta da loja é relevante, independentemente da compra, e não muda em tentativas recusadas, abertura da loja, compra, venda ou troca de composição. A loja vazia não acumula falha. O contador fica no progresso da partida e é restaurado sem novo sorteio; uma loja ausente recuperada durante a carga também não move o contador.

## Fixes
