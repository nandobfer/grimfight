# Game Augments

`Game.chooseAugment` sinaliza Bonus Health após o aumento de vidas e Item e Anvil pelo conjunto concedido ou ofertado. Colossus sinaliza a entrada efetiva no crescimento durante a preparação, inclusive ao posicionar uma unidade depois da escolha. O próprio aprimoramento acompanha as unidades que já cresceram e agrupa a aplicação simultânea à formação. O resgate segue pela progressão. Hidratação, reaplicação, reroll, ofertas recusadas e alterações puramente estatísticas ficam silenciosas.

## Features

### Augment
`Augment` é a base de modificadores escolhidos durante a run. Ele mantém nome, descrição, floor escolhido, valores tokenizados para UI e cor de raridade.

Augments podem aplicar modificadores em criaturas por `applyModifier` ou executar efeitos imediatos no time por `onPick`. Efeitos que alteram progresso devem passar pela cena e sistemas existentes de persistência local.

### AugmentsRegistry
`AugmentsRegistry` centraliza augments disponíveis. Ele registra classes, cria instâncias por chave, restaura dados serializados, lista entradas e sorteia augments respeitando exclusões.

O `AugmentModal` pede o reroll à cena com a posição e a instância exibida. `Game.rerollAugment` verifica a preparação e fornece o sorteio de `AugmentsRegistry.random()` ao `RunProgression`. O card apresenta e envia para seleção a própria instância devolvida pela cena. Fechar e reabrir o diálogo mantém o resultado e o botão de reroll desabilitado naquela posição.

### Stat Augments
Augments de stats modificam atributos de criaturas quando o time reaplica augments. Eles devem manter a lógica em `src/game`, usar valores tokenizados para descrição e não criar estado persistente sem cleanup.

Augments documentados: AttackerAugment, BattlemageAugment, BonusHealthAugment, CasterAugment, ColossusAugment, CriticalAugment, DevastatorAugment, DexterousAugment, LifedrinkerAugment, PowerfulAugment, SniperAugment.

### Economy And Item Augments
Augments de economia e itemização executam efeitos quando escolhidos. Eles podem alterar gold, vidas, spawnar itens, abrir escolhas de anvil ou entregar artifacts e itens completos.
BonusHealthAugment concede vidas imediatamente pela cena para manter persistencia e UI sincronizadas pelo fluxo normal de progresso.

Augments documentados: AnvilAugment, ArtifactAndCompletedAnvilAugment, BonusGoldAugment, ItemAugment.

### Anvil Flow
`AnvilAugment` e `ArtifactAndCompletedAnvilAugment` sorteiam opções apenas para exibição e chamam `Game.offerAugmentItems`. A cena registra a oferta antes de emitir `choose-item-anvil` com os itens, a origem e o identificador. `ItemAnvilModal` devolve origem, identificador e chave para `Game.claimItemChoice`. A bigorna do augment tem prioridade sobre a do andar; ao resgatar uma, a cena apresenta a outra se ainda estiver pendente. Fechar o modal conserva o botão e a oferta.

`ItemAugment` entrega diretamente por `spawnItem` ou `spawnItems`. Restaurar um augment salvo nunca executa `onPick` novamente. Saves antigos sem oferta registrada não concedem itens retroativos.

## Fixes
