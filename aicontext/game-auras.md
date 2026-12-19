# Game Auras

## Features

### Aura
`Aura` é a base de efeitos compartilhados aplicados por criaturas ou times. Ela mantém nome, stats opcionais e id único.

`tryApply` sempre chama `removeFrom` (cleanup e liberação do escopo) antes de aplicar novamente, evitando listeners duplicados e bônus acumulados indevidamente.

### PaladinAura
`PaladinAura` é a base das auras de Lalatina. Ela guarda caster, classe de FX e a fileira (`placement`) que a originou.

Os três anúncios de `PaladinAnnouncementFx` usam atlas próprios de `paladinVisuals`: escudo frontal para Protection, espadas cruzadas para Smite e cruz para Guardian. Cada anúncio ocupa uma posição fixa, admite uma luz estática do orçamento da cena e integra `perRoundFx` para descarte direto. A destruição também remove a referência em `activeFx`. O juramento continua em `Lalatina.castAbility`, separado da reprodução do símbolo.

`applyModifier` aplica apenas bônus e listeners, pois roda a cada recálculo de atributos e não pode empilhar efeitos visuais. O feedback visual fica em `announce`, chamado somente quando a aura é ativada ou troca de fileira: cria um FX por aliado ativo, ancorado na casa confirmada do tabuleiro (`announcementAnchor`), com vida máxima garantida (`FxSprite.setMaxLifetime`), e guarda os FX vivos. `dismissFx` encerra esses FX quando a aura é substituída ou removida.

Listeners por criatura usam o escopo de recursos da aura na criatura (`modifierScope`, chave `aura:<id>` em `Creature.resourceScopes`): reaplicar renova o escopo e descarta os registros anteriores, `removeFrom` (usado por `tryApply`, `Creature.removeAura` e `CreatureGroup.removeAura`) executa `cleanup` e libera o escopo, e a destruição da criatura libera tudo uma única vez. `cleanup` fica só para estado fora do escopo.

A decisão de sincronizar a aura com a fileira é pura e fica em `PaladinAuraSync.ts`: `confirmedPlacement` lê apenas a casa confirmada do tabuleiro (`boardX`/`boardY`) e `resolvePaladinAuraSync` decide manter, ativar ou remover. A decisão é idempotente (mesma fileira com aura registrada mantém tudo) e não troca a aura durante o combate.

`PaladinAuraController.ts` executa essa decisão sem depender de Phaser, recebendo da Lalatina uma visão do time e do mundo: na ativação remove a aura anterior, registra a nova, recalcula o time e agenda o anúncio para depois do fluxo síncrono atual, quando o time já está montado e posicionado (inclusive na hidratação do save); o anúncio é cancelado se a aura for trocada ou removida antes. `release` cancela o anúncio pendente, encerra os FX, remove a aura do time e, quando a Lalatina é destruída com a cena rodando e fora da hidratação, recalcula os aliados para que percam os bônus.

### ProtectionAura
`ProtectionAura` aplica efeito defensivo direto em criaturas e usa FX de proteção. Ela não registra listeners persistentes.

### GuardianAura
`GuardianAura` escuta eventos de cura em cada criatura aplicada para conceder shield conforme o fluxo atual. Ela registra o handler pelo escopo da aura, que substitui o handler anterior ao reaplicar e o remove ao retirar a aura ou destruir a criatura.

### SmiteAura
`SmiteAura` escuta críticos de criaturas aplicadas para causar dano holy adicional pelo caster. Ela registra o handler pelo escopo da aura, que substitui o handler anterior ao reaplicar e o remove ao retirar a aura ou destruir a criatura.

## Fixes

- O FX das auras de Lalatina deixou de ser criado a cada recálculo de atributos e passou a ter vida máxima, evitando efeitos que se repetiam indefinidamente.
