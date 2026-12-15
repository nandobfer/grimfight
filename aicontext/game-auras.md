# Game Auras

## Features

### Aura
`Aura` é a base de efeitos compartilhados aplicados por criaturas ou times. Ela mantém nome, stats opcionais e id único.

`tryApply` sempre chama cleanup antes de aplicar novamente, evitando listeners duplicados e bônus acumulados indevidamente.

### PaladinAura
`PaladinAura` é a base das auras de Lalatina. Ela guarda caster, classe de FX e a fileira (`placement`) que a originou.

`applyModifier` aplica apenas bônus e listeners, pois roda a cada recálculo de atributos e não pode empilhar efeitos visuais. O feedback visual fica em `announce`, chamado somente quando a aura é ativada ou troca de fileira: cria um FX por aliado ativo, ancorado na casa confirmada do tabuleiro (`announcementAnchor`), com vida máxima garantida (`FxSprite.setMaxLifetime`), e guarda os FX vivos. `dismissFx` encerra esses FX quando a aura é substituída ou removida.

Listeners por criatura usam `bindAuraListener`/`unbindAuraListener` (`auraListeners.ts`): reaplicar substitui o handler anterior e mantém um único gancho de `destroy`, sem acumular listeners entre recálculos.

A decisão de sincronizar a aura com a fileira é pura e fica em `PaladinAuraSync.ts`: `confirmedPlacement` lê apenas a casa confirmada do tabuleiro (`boardX`/`boardY`) e `resolvePaladinAuraSync` decide manter, ativar ou remover. A decisão é idempotente (mesma fileira com aura registrada mantém tudo) e não troca a aura durante o combate.

`PaladinAuraController.ts` executa essa decisão sem depender de Phaser, recebendo da Lalatina uma visão do time e do mundo: na ativação remove a aura anterior, registra a nova, recalcula o time e agenda o anúncio para depois do fluxo síncrono atual, quando o time já está montado e posicionado (inclusive na hidratação do save); o anúncio é cancelado se a aura for trocada ou removida antes. `release` cancela o anúncio pendente, encerra os FX, remove a aura do time e, quando a Lalatina é destruída com a cena rodando e fora da hidratação, recalcula os aliados para que percam os bônus.

### ProtectionAura
`ProtectionAura` aplica efeito defensivo direto em criaturas e usa FX de proteção. Ela não registra listeners persistentes.

### GuardianAura
`GuardianAura` escuta eventos de cura em cada criatura aplicada para conceder shield conforme o fluxo atual. Ela registra o handler via `bindAuraListener`, que remove o handler anterior antes de reaplicar e limpa o listener no cleanup ou destroy.

### SmiteAura
`SmiteAura` escuta críticos de criaturas aplicadas para causar dano holy adicional pelo caster. Ela registra o handler via `bindAuraListener`, que remove o handler anterior antes de reaplicar e limpa o listener no cleanup ou destroy.

## Fixes

- O FX das auras de Lalatina deixou de ser criado a cada recálculo de atributos e passou a ter vida máxima, evitando efeitos que se repetiam indefinidamente.
