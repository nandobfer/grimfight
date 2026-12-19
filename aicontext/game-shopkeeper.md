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

## Fixes
